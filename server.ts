import "dotenv/config";
import express from "express";
import path from "path";
import { spawn, type ChildProcess } from "child_process";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FLASK_PORT = Number(process.env.FLASK_PORT || 5001);
const FLASK_URL = `http://127.0.0.1:${FLASK_PORT}`;
const GEMINI_MODEL = "gemini-4-hydrogen";

let flaskProc: ChildProcess | null = null;

async function isFlaskUp(): Promise<boolean> {
  try {
    const res = await fetch(`${FLASK_URL}/api/ml/health`, {
      signal: AbortSignal.timeout(1000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureFlaskRunning(): Promise<void> {
  if (await isFlaskUp()) {
    return;
  }
  const backendApp = path.resolve(__dirname, "backend", "app.py");
  flaskProc = spawn("python3", [backendApp], {
    env: { ...process.env, FLASK_PORT: String(FLASK_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  flaskProc.stdout?.on("data", (chunk) => {
    const line = String(chunk).trim();
    if (line) console.log(`[flask] ${line}`);
  });
  flaskProc.stderr?.on("data", (chunk) => {
    const line = String(chunk).trim();
    if (line && !line.includes("WARNING: This is a development server")) {
      console.error(`[flask] ${line}`);
    }
  });

  for (let i = 0; i < 30; i++) {
    if (await isFlaskUp()) {
      console.log(`Python Flask ML server ready at ${FLASK_URL}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  console.warn("Python Flask ML server did not respond within startup timeout.");
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatFriendlyGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("high demand")) {
    return "Gemini AI is temporarily experiencing high demand. Displaying deterministic model-grounded analysis instead.";
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return "Gemini API rate limit reached. Displaying deterministic model-grounded analysis instead.";
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return "Gemini API key could not be verified. Check Settings > Secrets. Displaying deterministic model-grounded analysis instead.";
  }
  return "Gemini AI is temporarily unavailable. Displaying deterministic model-grounded analysis instead.";
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]
) {
  try {
    return await ai.models.generateContent(params);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429")) {
      await new Promise((r) => setTimeout(r, 700));
      return await ai.models.generateContent(params);
    }
    throw err;
  }
}

async function startServer() {
  await ensureFlaskRunning();

  const app = express();

  // Raw body handler for multipart CSV uploads proxied directly to Flask
  app.use(
    "/api/ml/upload",
    express.raw({ type: "*/*", limit: "25mb" }),
    async (req, res) => {
      try {
        await ensureFlaskRunning();
        const headers: Record<string, string> = {};
        if (req.headers["content-type"]) {
          headers["content-type"] = String(req.headers["content-type"]);
        }
        const upstream = await fetch(`${FLASK_URL}/api/ml/upload`, {
          method: "POST",
          headers,
          body: req.body,
        });
        const text = await upstream.text();
        res.status(upstream.status).type("application/json").send(text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        res.status(502).json({
          error: `ML backend unavailable while uploading CSV: ${msg}`,
        });
      }
    }
  );

  app.use(express.json({ limit: "2mb" }));

  // Proxy all other /api/ml/* routes to Python Flask
  app.use("/api/ml", async (req, res) => {
    try {
      await ensureFlaskRunning();
      const targetUrl = `${FLASK_URL}/api/ml${req.url}`;
      const init: RequestInit = {
        method: req.method,
        headers: { "Content-Type": "application/json" },
      };
      if (req.method !== "GET" && req.method !== "HEAD") {
        init.body = JSON.stringify(req.body ?? {});
      }
      const upstream = await fetch(targetUrl, init);
      const text = await upstream.text();
      res.status(upstream.status).type("application/json").send(text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({
        error: `Python Flask ML service is unreachable (${msg}). Ensure backend/app.py is running.`,
      });
    }
  });

  // 1. Gemini Business Insights grounded in active dataset metrics
  app.post("/api/ai/insights", async (req, res) => {
    const { datasetName, summary, analytics } = req.body ?? {};
    if (!summary) {
      res.status(400).json({ error: "Dataset summary is required to generate insights." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        aiAvailable: false,
        fallbackMessage:
          "Gemini API key is not configured in server secrets. Showing deterministic summary derived directly from the trained dataset metrics below.",
        insights: [
          {
            title: "High-Risk Cohort Exposure",
            detail: `${summary.atRiskCount} customers (${((summary.atRiskCount / Math.max(1, summary.totalRows)) * 100).toFixed(1)}%) fall into the High Risk tier (>=65% predicted probability), representing $${Number(summary.monthlyRevenueAtRisk || 0).toLocaleString()} in monthly recurring revenue.`,
            action: "Prioritize proactive contract migration and support outreach for High Risk accounts.",
          },
          {
            title: "Contract Structure Sensitivity",
            detail: `Dataset churn rate stands at ${summary.actualChurnRate}% overall, with month-to-month contracts consistently showing the sharpest attrition concentration in analytics.`,
            action: "Offer 1-year and 2-year upgrade incentives with bundled Online Security or Tech Support.",
          },
        ],
      });
      return;
    }

    try {
      const prompt = `You are a Telecom Revenue & Retention Strategist analyzing the trained churn model results for "${datasetName || "IBM Telco Dataset"}".
Use ONLY these real dataset statistics—do not invent numbers:
- Total Customers: ${summary.totalRows}
- Actual Churned Customers: ${summary.actualChurnedCount} (${summary.actualChurnRate}%)
- Customers Retained: ${summary.retainedCount}
- Model-Predicted High Risk (>=65% prob): ${summary.atRiskCount}
- Monthly Revenue at High Risk: $${summary.monthlyRevenueAtRisk}
- Contract Breakdown: ${JSON.stringify(analytics?.byContract ?? [])}
- Payment Method Breakdown: ${JSON.stringify(analytics?.byPaymentMethod ?? [])}
- Internet Service Breakdown: ${JSON.stringify(analytics?.byInternetService ?? [])}

Return 4 concise, high-impact executive business insights with concrete retention actions.`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Provide concise, data-grounded telecom retention insights in clean JSON. Never invent statistics outside the provided payload.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              insights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    action: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({
        aiAvailable: true,
        insights: Array.isArray(parsed.insights) ? parsed.insights : [],
      });
    } catch (err) {
      res.status(200).json({
        aiAvailable: false,
        fallbackMessage: formatFriendlyGeminiError(err),
        insights: [
          {
            title: "Revenue Concentration in High-Risk Cohort",
            detail: `${summary.atRiskCount} accounts in the active dataset carry >=65% churn probability, exposing $${Number(summary.monthlyRevenueAtRisk || 0).toLocaleString()}/month.`,
            action: "Target top-prob accounts in Customer Management with retention offers.",
          },
          {
            title: "Early-Tenure & Contract Sensitivity",
            detail: `Overall dataset churn is ${summary.actualChurnRate}%, heavily concentrated in short-tenure month-to-month subscribers.`,
            action: "Deploy 12-month contract incentives paired with Online Security and Tech Support.",
          },
        ],
      });
    }
  });

  // 2. Gemini Explain My Churn (grounded in exact model probability + local feature contributions)
  app.post("/api/ai/explain", async (req, res) => {
    const { customer, prediction } = req.body ?? {};
    if (!prediction) {
      res.status(400).json({ error: "Prediction output is required for explanation." });
      return;
    }

    const ai = getGeminiClient();
    const driversSummary = (prediction.topDrivers || [])
      .map(
        (d: { label: string; value: string; contribution: number }) =>
          `${d.label} (${d.value}): ${d.contribution >= 0 ? "+" : ""}${d.contribution} pp`
      )
      .join("; ");

    if (!ai) {
      res.json({
        aiAvailable: false,
        fallbackMessage:
          "Gemini API is currently unavailable. Showing grounded explanation computed directly from the Scikit-learn feature attributions.",
        explanation: `The ${prediction.modelName} assigned a ${prediction.predictedProbability}% churn probability (${prediction.riskTier}), compared to a baseline rate of ${prediction.baseProbability}%. Primary model attributions: ${driversSummary}.`,
        recommendations: [
          "Transition month-to-month billing to an annual contract with loyalty pricing.",
          "Bundle Online Security and Tech Support to reduce early-tenure friction.",
        ],
      });
      return;
    }

    try {
      const prompt = `Explain why this telecom customer received a ${prediction.predictedProbability}% churn probability (${prediction.riskTier}) from our ${prediction.modelName}.
Baseline probability: ${prediction.baseProbability}%
Customer Profile: ${JSON.stringify(customer ?? {})}
Exact Model Feature Attributions (percentage-point shifts): ${JSON.stringify(prediction.topDrivers ?? [])}

Write a clear, factual explanation referencing ONLY the actual attributes and model contributions above, plus 3 concrete retention actions tailored to those drivers.`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "You are a senior retention ML analyst. Ground every sentence strictly in the provided Scikit-learn model attributions.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanation: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({
        aiAvailable: true,
        explanation: parsed.explanation || "",
        recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
      });
    } catch (err) {
      res.json({
        aiAvailable: false,
        fallbackMessage: formatFriendlyGeminiError(err),
        explanation: `Predicted probability is ${prediction.predictedProbability}% (${prediction.riskTier}). Top model drivers: ${driversSummary}.`,
        recommendations: [
          "Review contract structure and offer a discounted 1-year commitment.",
          "Enable automatic payment and proactive tech-support onboarding.",
        ],
      });
    }
  });

  // 3. Gemini AI Retention Assistant (multi-turn chat grounded in selected customer's real prediction)
  app.post("/api/ai/chat", async (req, res) => {
    const { message, history, customerContext, predictionContext } = req.body ?? {};
    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "Message text is required." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        aiAvailable: false,
        fallbackMessage: "Gemini API is not configured or unreachable.",
        reply:
          "Gemini AI is currently unavailable because GEMINI_API_KEY is not configured in server secrets. Based on the trained Scikit-learn model context, focus on migrating month-to-month high-charge accounts onto 1-year contracts, bundling Online Security/Tech Support, and encouraging autopay enrollment.",
      });
      return;
    }

    try {
      const contextBlock = predictionContext
        ? `ACTIVE CUSTOMER PREDICTION CONTEXT:
- Customer ID: ${customerContext?.customerID || "Custom Simulation"}
- Profile: Tenure ${customerContext?.tenure}m, Contract ${customerContext?.Contract}, Internet ${customerContext?.InternetService}, MonthlyCharges $${customerContext?.MonthlyCharges}, Payment ${customerContext?.PaymentMethod}, OnlineSecurity ${customerContext?.OnlineSecurity}, TechSupport ${customerContext?.TechSupport}
- Model Used: ${predictionContext.modelName}
- Predicted Churn Probability: ${predictionContext.predictedProbability}% (${predictionContext.riskTier})
- Top Model Risk Drivers: ${JSON.stringify(predictionContext.topDrivers ?? [])}`
        : "No individual customer is currently selected; advise using telecom retention best practices grounded in IBM Telco churn patterns (contract term, tenure, fiber charges, security/support add-ons, electronic check friction).";

      const conversationHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .map((m: { role: string; text: string }) => `${m.role === "user" ? "Analyst" : "Assistant"}: ${m.text}`)
            .join("\n")
        : "";

      const fullPrompt = `${contextBlock}

${conversationHistory ? `Conversation so far:\n${conversationHistory}\n` : ""}Analyst Question: ${message.trim()}`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: fullPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "You are ChurnGuard AI Retention Assistant. Analyze the customer's actual Scikit-learn churn prediction and contributing factors to recommend specific, practical telecom retention strategies: suitable subscription plans, long-term contract incentives, targeted discounts, proactive tech support, and service bundles. Keep answers crisp, structured, and actionable.",
        },
      });

      res.json({
        aiAvailable: true,
        reply: (response.text ?? "").trim() || "Unable to formulate a retention recommendation for that query.",
      });
    } catch (err) {
      res.json({
        aiAvailable: false,
        fallbackMessage: formatFriendlyGeminiError(err),
        reply:
          "The Gemini API could not be reached right now. As a model-backed fallback: address the highest positive risk drivers first—if the customer is on Month-to-month Fiber Optic with Electronic check, propose a 12-month loyalty rate freeze with complimentary Online Security & Tech Support.",
      });
    }
  });

  // 4. Gemini Smart Campaign Generator
  app.post("/api/ai/campaign", async (req, res) => {
    const { segment, goal } = req.body ?? {};
    if (!segment) {
      res.status(400).json({ error: "A target high-risk customer segment is required." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        aiAvailable: false,
        fallbackMessage:
          "Gemini API is unavailable. Providing deterministic retention campaign blueprint derived from segment metrics.",
        campaign: {
          campaignTitle: `Retention Shield: ${segment.name}`,
          personalizedOffer: `15% monthly loyalty credit for 6 months + complimentary Online Security & Tech Support upon upgrading to a 1-Year Agreement.`,
          customerMessage: `Hi there — as a valued subscriber, we've unlocked an exclusive Loyalty Shield upgrade for your account: save 15% on your monthly bill (${segment.avgMonthlyCharge ? `from ~$${segment.avgMonthlyCharge}/mo` : ""}) and receive priority Tech Support at zero extra cost when you lock in a 12-month plan.`,
          retentionStrategy: `Target all ${segment.customerCount} accounts in "${segment.name}" (avg churn probability ${segment.avgChurnProb}%) with automated SMS + billing-portal outreach 7 days before cycle renewal.`,
          expectedBusinessBenefit: `Retaining even 25% of this ${segment.customerCount}-customer segment protects ~$${Math.round(segment.monthlyRevenueAtRisk * 0.25).toLocaleString()}/month ($${Math.round(segment.annualRevenueAtRisk * 0.25).toLocaleString()}/year) in recurring revenue.`,
        },
      });
      return;
    }

    try {
      const prompt = `Design a targeted telecom retention campaign for this real high-risk segment from our dataset:
- Segment Name: ${segment.name}
- Description: ${segment.description}
- Segment Customer Count: ${segment.customerCount}
- Average Monthly Charge: $${segment.avgMonthlyCharge}
- Average Predicted Churn Probability: ${segment.avgChurnProb}%
- Monthly Revenue at Risk: $${segment.monthlyRevenueAtRisk}
- Annual Revenue at Risk: $${segment.annualRevenueAtRisk}
- Campaign Goal / Tone: ${goal || "Maximize 12-month contract conversion while preserving ARPU"}

Return structured JSON with campaignTitle, personalizedOffer, customerMessage, retentionStrategy, and expectedBusinessBenefit grounded in the numbers above.`;

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "You are a Telecom Lifecycle Marketing Director. Create realistic, persuasive retention campaigns grounded strictly in the provided segment metrics.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              campaignTitle: { type: Type.STRING },
              personalizedOffer: { type: Type.STRING },
              customerMessage: { type: Type.STRING },
              retentionStrategy: { type: Type.STRING },
              expectedBusinessBenefit: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json({
        aiAvailable: true,
        campaign: parsed,
      });
    } catch (err) {
      res.json({
        aiAvailable: false,
        fallbackMessage: formatFriendlyGeminiError(err),
        campaign: {
          campaignTitle: `Priority Retention Playbook: ${segment.name}`,
          personalizedOffer: "12-month price lock + 15% loyalty credit for 3 billing cycles + complimentary Tech Support.",
          customerMessage: "Thank you for being with us. Lock in your rate today with 15% off your next 3 bills plus free priority support.",
          retentionStrategy: `Multi-channel email & SMS outreach to ${segment.customerCount} high-risk accounts (${segment.avgChurnProb}% avg churn risk).`,
          expectedBusinessBenefit: `Protects up to $${Math.round(segment.monthlyRevenueAtRisk * 0.3).toLocaleString()}/month at 30% save rate.`,
        },
      });
    }
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`ChurnGuard AI running at http://localhost:${PORT}`);
  });

  const cleanup = () => {
    if (flaskProc && !flaskProc.killed) {
      flaskProc.kill("SIGTERM");
    }
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

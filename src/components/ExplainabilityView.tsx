import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Bot, Loader2, Sparkles } from "lucide-react";
import { api } from "../services/api";
import type {
  AppPage,
  MlStatusResponse,
  PredictionInput,
  PredictionResult,
} from "../types/churn";
import { getRiskStyles } from "../utils/churnLogic";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface ExplainabilityViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  activeCustomerInput: PredictionInput;
  activePrediction: PredictionResult | null;
  onPredictionComplete: (result: PredictionResult, input: PredictionInput) => void;
  onNavigate: (page: AppPage) => void;
}

export const ExplainabilityView: React.FC<ExplainabilityViewProps> = ({
  mlStatus,
  onRefreshStatus,
  activeCustomerInput,
  activePrediction,
  onPredictionComplete,
  onNavigate,
}) => {
  const [loadingPred, setLoadingPred] = useState(false);
  const [aiNarrative, setAiNarrative] = useState("");
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [aiFallback, setAiFallback] = useState("");
  const [loadingAi, setLoadingAi] = useState(false);

  const ensurePrediction = async () => {
    if (activePrediction) return activePrediction;
    setLoadingPred(true);
    try {
      const res = await api.predictChurn(activeCustomerInput);
      onPredictionComplete(res, activeCustomerInput);
      return res;
    } finally {
      setLoadingPred(false);
    }
  };

  useEffect(() => {
    if (!mlStatus?.modelTrained) return;
    let cancelled = false;
    (async () => {
      try {
        const pred = await ensurePrediction();
        if (!pred || cancelled) return;
        setLoadingAi(true);
        const aiRes = await api.explainWithAi({
          customer: activeCustomerInput,
          prediction: pred,
        });
        if (!cancelled) {
          setAiNarrative(aiRes.explanation);
          setRecommendations(aiRes.recommendations || []);
          setAiFallback(aiRes.fallbackMessage || "");
        }
      } catch {
        // handled cleanly
      } finally {
        if (!cancelled) setLoadingAi(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mlStatus?.modelTrained, activePrediction?.predictedProbability, activeCustomerInput.customerID]);

  if (!mlStatus?.modelTrained) {
    return (
      <div className="space-y-6">
        <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />
      </div>
    );
  }

  if (loadingPred || !activePrediction) {
    return (
      <div className="glass-surface rounded-2xl p-10 flex items-center justify-center gap-3 text-[#344638] text-sm">
        <Loader2 className="w-5 h-5 text-[#788B65] animate-spin" />
        <span>Computing model feature attributions...</span>
      </div>
    );
  }

  const riskStyle = getRiskStyles(activePrediction.riskTier);
  const chartData = activePrediction.topDrivers.map((d) => ({
    name: d.label,
    value: d.value,
    contribution: d.contribution,
  }));

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="glass-surface rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#77766D] mb-1">
            {activeCustomerInput.customerID || "Selected Customer Profile"} · {activePrediction.modelName}
          </p>
          <div className="flex flex-wrap items-baseline gap-4">
            <h2 className="font-display text-2xl font-bold text-[#243227]">
              Explain My Churn
            </h2>
            <span className={`font-mono tabular-nums text-xl font-bold ${riskStyle.textClass}`}>
              {activePrediction.predictedProbability.toFixed(1)}% ({activePrediction.riskTier})
            </span>
          </div>
          <p className="text-xs text-[#77766D] mt-1">
            Base model prior: <span className="font-mono tabular-nums text-[#344638] font-medium">{activePrediction.baseProbability.toFixed(1)}%</span> ·
            Contributions below represent exact additive tree-path / log-odds probability shifts in percentage points (pp).
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("predict")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#788B65]/30 bg-[#F3E8D5]/60 hover:bg-[#F3E8D5] text-xs font-medium text-[#344638] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Modify Customer / What-If</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="botanical-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Discuss in AI Assistant</span>
          </button>
        </div>
      </div>

      {/* Diverging Contribution Chart + Gemini Explanation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6">
          <h3 className="font-display text-base font-semibold text-[#243227] mb-1">
            Local Feature Attribution (Percentage-Point Impact)
          </h3>
          <p className="text-xs text-[#77766D] mb-4">
            Positive values (+pp) push churn risk upward; negative values (-pp) protect retention.
          </p>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 30, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" horizontal={false} />
                <XAxis type="number" stroke="#77766D" fontSize={12} unit=" pp" />
                <YAxis type="category" dataKey="name" stroke="#344638" fontSize={11} width={140} />
                <ReferenceLine x={0} stroke="#788B65" />
                <Tooltip
                  formatter={(value) => {
                    const num = Number(value ?? 0);
                    return [`${num >= 0 ? "+" : ""}${num.toFixed(2)} pp`, "Attribution"];
                  }}
                  contentStyle={{
                    backgroundColor: "#FFFCF5",
                    borderColor: "rgba(120, 139, 101, 0.35)",
                    borderRadius: "10px",
                    color: "#344638",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="contribution" radius={[4, 4, 4, 4]}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.contribution >= 0 ? "#C26B51" : "#6B8E6E"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 sage-gradient-surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#9C762B]" />
            <h3 className="font-display text-base font-semibold text-[#243227]">
              Natural-Language Diagnosis
            </h3>
          </div>

          {loadingAi ? (
            <div className="space-y-3">
              <div className="h-4 bg-[#F3E8D5] rounded animate-pulse w-5/6" />
              <div className="h-4 bg-[#F3E8D5] rounded animate-pulse w-full" />
              <div className="h-4 bg-[#F3E8D5] rounded animate-pulse w-4/5" />
            </div>
          ) : (
            <>
              {aiFallback && (
                <p className="text-xs text-[#9C762B]">{aiFallback}</p>
              )}
              <p className="text-sm text-[#344638] leading-relaxed">
                {aiNarrative}
              </p>
              {recommendations.length > 0 && (
                <div className="pt-4 border-t border-[#788B65]/20 space-y-2">
                  <p className="text-xs font-semibold text-[#4D7755]">
                    Model-Grounded Retention Actions
                  </p>
                  <ul className="space-y-2">
                    {recommendations.map((rec, i) => (
                      <li key={i} className="text-xs text-[#344638] flex items-start gap-2">
                        <span className="font-mono font-semibold text-[#9C762B]">{i + 1}.</span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Detailed Feature Attribution Table */}
      <div className="glass-surface rounded-2xl p-6">
        <h3 className="font-display text-base font-semibold text-[#243227] mb-4">
          Complete Attribute Breakdown
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#788B65]/20 text-xs text-[#77766D]">
                <th className="py-2.5 pr-4 font-medium">Feature</th>
                <th className="py-2.5 pr-4 font-medium">Customer Value</th>
                <th className="py-2.5 pr-4 font-medium">Direction</th>
                <th className="py-2.5 font-medium text-right">Impact (pp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#788B65]/12">
              {activePrediction.allFactors.map((f) => (
                <tr key={f.feature} className="hover:bg-[#F3E8D5]/45 transition-colors">
                  <td className="py-2.5 pr-4 font-medium text-[#243227]">{f.label}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-[#5A6459]">{f.value}</td>
                  <td className="py-2.5 pr-4 text-xs font-medium">
                    <span className={f.direction === "increases_risk" ? "text-[#B4533C]" : "text-[#4D7755]"}>
                      {f.direction === "increases_risk" ? "Increases Churn Risk" : "Supports Retention"}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                      f.contribution >= 0 ? "text-[#B4533C]" : "text-[#4D7755]"
                    }`}
                  >
                    {f.contribution >= 0 ? "+" : ""}
                    {f.contribution.toFixed(2)} pp
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

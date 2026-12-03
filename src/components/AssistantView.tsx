import React, { useState } from "react";
import { Bot, Loader2, Send, User } from "lucide-react";
import { api } from "../services/api";
import type {
  AppPage,
  ChatMessage,
  MlStatusResponse,
  PredictionInput,
  PredictionResult,
} from "../types/churn";
import { getRiskStyles } from "../utils/churnLogic";

interface AssistantViewProps {
  mlStatus: MlStatusResponse | null;
  activeCustomerInput: PredictionInput;
  activePrediction: PredictionResult | null;
  onNavigate: (page: AppPage) => void;
}

const QUICK_PROMPTS = [
  "Recommend a suitable subscription plan and long-term contract incentive for this customer.",
  "What targeted discount and service bundle would reduce this customer's churn risk?",
  "How should our customer support team intervene based on their top risk factors?",
  "Summarize the ROI of retaining this subscriber over the next 12 months.",
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  mlStatus,
  activeCustomerInput,
  activePrediction,
  onNavigate,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: activePrediction
        ? `I have loaded the prediction profile for ${activeCustomerInput.customerID || "the active customer"} (${activePrediction.predictedProbability.toFixed(1)}% churn probability · ${activePrediction.riskTier}). Ask me for contract migration offers, targeted discounts, support playbooks, or service bundles tailored to their risk drivers.`
        : "I am ready to help formulate retention strategies grounded in your trained churn model. Select a customer or run a prediction for personalized guidance, or ask a general retention question below.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState("");

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText("");
    setSending(true);
    setFallbackNotice("");

    try {
      const res = await api.chatRetention({
        message: clean,
        history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        customerContext: activePrediction ? activeCustomerInput : null,
        predictionContext: activePrediction,
      });

      if (res.fallbackMessage) {
        setFallbackNotice(res.fallbackMessage);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          aiAvailable: res.aiAvailable,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: err instanceof Error ? err.message : "Failed to reach AI Retention Assistant.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const riskStyle = activePrediction ? getRiskStyles(activePrediction.riskTier) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Context Sidebar */}
      <div className="lg:col-span-4 glass-surface rounded-2xl p-6 space-y-5">
        <div className="pb-4 border-b border-[#788B65]/20">
          <h2 className="font-display text-base font-semibold text-[#243227]">
            Active Customer Context
          </h2>
          <p className="text-xs text-[#77766D] mt-1">
            Gemini grounds recommendations in this customer&apos;s actual model output.
          </p>
        </div>

        {activePrediction ? (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-xs font-semibold text-[#788B65]">
                {activeCustomerInput.customerID || "Custom Profile"}
              </span>
              <span className={`font-mono tabular-nums text-lg font-bold ${riskStyle?.textClass}`}>
                {activePrediction.predictedProbability.toFixed(1)}% · {activePrediction.riskTier}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs pt-3 border-t border-[#788B65]/15">
              <div>
                <p className="text-[#77766D]">Contract</p>
                <p className="text-[#243227] font-medium">{activeCustomerInput.Contract}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Tenure</p>
                <p className="font-mono tabular-nums text-[#243227] font-medium">
                  {activeCustomerInput.tenure} months
                </p>
              </div>
              <div>
                <p className="text-[#77766D]">Monthly Charges</p>
                <p className="font-mono tabular-nums text-[#243227] font-medium">
                  ${activeCustomerInput.MonthlyCharges.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-[#77766D]">Tech Support</p>
                <p className="text-[#243227] font-medium">{activeCustomerInput.TechSupport}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#788B65]/15">
              <p className="text-xs font-medium text-[#77766D] mb-2">Top Drivers</p>
              <div className="space-y-1.5">
                {activePrediction.topDrivers.slice(0, 4).map((d) => (
                  <div key={d.feature} className="flex justify-between text-xs">
                    <span className="text-[#344638] truncate pr-2">{d.label}</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        d.contribution >= 0 ? "text-[#B4533C]" : "text-[#4D7755]"
                      }`}
                    >
                      {d.contribution >= 0 ? "+" : ""}
                      {d.contribution.toFixed(1)} pp
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-[#5A6459]">
            <p>
              No customer prediction has been run yet in this session.
            </p>
            {mlStatus?.modelTrained && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("predict")}
                  className="botanical-btn px-3.5 py-2 rounded-lg font-medium cursor-pointer"
                >
                  Predict a Customer
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("customers")}
                  className="px-3.5 py-2 rounded-lg bg-[#F3E8D5] hover:bg-[#EADBC0] border border-[#788B65]/25 text-[#344638] font-medium cursor-pointer transition-colors"
                >
                  Pick from Table
                </button>
              </div>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[#788B65]/20 space-y-2.5">
          <p className="text-xs font-medium text-[#77766D]">Quick Strategy Prompts</p>
          <div className="space-y-2">
            {QUICK_PROMPTS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(q)}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#F3E8D5]/65 hover:bg-[#F3E8D5] border border-[#788B65]/20 hover:border-[#9CAF88] text-xs text-[#344638] transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chat Thread */}
      <div className="lg:col-span-8 glass-surface rounded-2xl flex flex-col h-[640px] overflow-hidden">
        <div className="p-5 border-b border-[#788B65]/20 flex items-center justify-between bg-[#FFFCF5]/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#788B65] to-[#9CAF88] flex items-center justify-center shadow-sm">
              <Bot className="w-4 h-4 text-[#FFFCF5]" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#243227]">
                Retention Strategy Advisor
              </h2>
              <p className="text-xs text-[#77766D]">
                Powered by Gemini AI · Context-aware retention planning
              </p>
            </div>
          </div>
        </div>

        {fallbackNotice && (
          <div className="px-5 py-2.5 bg-[#FAF2DF] border-b border-[#C6A66B]/35 text-xs text-[#8A6721]">
            {fallbackNotice}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-lg bg-[#E8F0E5] border border-[#788B65]/25 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5 text-[#788B65]" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === "user"
                    ? "bg-[#F3E8D5] border border-[#C6A66B]/35 text-[#243227]"
                    : "bg-[#E8F0E5]/70 border border-[#788B65]/20 text-[#344638]"
                }`}
              >
                <p>{msg.text}</p>
                <p className="text-[10px] text-[#77766D] mt-1.5 font-mono">{msg.timestamp}</p>
              </div>
              {msg.role === "user" && (
                <div className="w-7 h-7 rounded-lg bg-[#F3E8D5] border border-[#C6A66B]/40 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-[#788B65]" />
                </div>
              )}
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#5A6459]">
              <Loader2 className="w-4 h-4 text-[#788B65] animate-spin" />
              <span>Drafting retention recommendation...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(inputText);
          }}
          className="p-4 border-t border-[#788B65]/20 bg-[#FFFCF5]/60 flex items-center gap-3"
        >
          <label htmlFor="assistant-chat-input" className="sr-only">
            Ask AI Retention Assistant
          </label>
          <input
            id="assistant-chat-input"
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about contract incentives, bundle options, or discount thresholds..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#F3E8D5]/45 border border-[#788B65]/25 text-sm text-[#243227] placeholder-[#77766D] focus:outline-none focus:border-[#788B65]"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="botanical-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl disabled:opacity-50 text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};

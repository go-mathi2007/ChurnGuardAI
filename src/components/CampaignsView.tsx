import React, { useEffect, useState } from "react";
import { Check, Copy, Loader2, Megaphone, Sparkles } from "lucide-react";
import { api } from "../services/api";
import type { CampaignResult, MlStatusResponse, SegmentSummary } from "../types/churn";
import { formatCurrency } from "../utils/churnLogic";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface CampaignsViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  mlStatus,
  onRefreshStatus,
}) => {
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [goal, setGoal] = useState("Convert month-to-month subscribers into 12-month loyalty contracts");
  const [loadingSegments, setLoadingSegments] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [campaign, setCampaign] = useState<CampaignResult | null>(null);
  const [fallbackMsg, setFallbackMsg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!mlStatus?.modelTrained) return;
    setLoadingSegments(true);
    api
      .getSegments()
      .then((res) => {
        setSegments(res.segments || []);
        if (res.segments?.length) {
          setSelectedId(res.segments[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingSegments(false));
  }, [mlStatus?.modelTrained, mlStatus?.trainedAt]);

  if (!mlStatus?.modelTrained) {
    return (
      <div className="space-y-6">
        <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />
      </div>
    );
  }

  const activeSegment = segments.find((s) => s.id === selectedId) || segments[0];

  const handleGenerate = async () => {
    if (!activeSegment) return;
    setGenerating(true);
    setFallbackMsg("");
    try {
      const res = await api.generateCampaign({ segment: activeSegment, goal });
      setCampaign(res.campaign);
      setFallbackMsg(res.fallbackMessage || "");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!campaign?.customerMessage) return;
    await navigator.clipboard.writeText(campaign.customerMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Segment Selection */}
      <div className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-5">
        <div className="pb-4 border-b border-[#788B65]/20">
          <h2 className="font-display text-lg font-semibold text-[#243227]">
            Select High-Risk Segment
          </h2>
          <p className="text-xs text-[#77766D] mt-1">
            Segment sizes and revenue exposure computed directly from your active dataset.
          </p>
        </div>

        {loadingSegments ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-[#F3E8D5]/70 border border-[#788B65]/15 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {segments.map((seg) => {
              const selected = seg.id === activeSegment?.id;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSelectedId(seg.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? "bg-[#F3E8D5] border-[#C6A66B]/70 shadow-sm"
                      : "bg-[#FFFCF5]/70 border-[#788B65]/20 hover:bg-[#F3E8D5]/45 hover:border-[#788B65]/35"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#243227]">{seg.name}</p>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#B4533C] whitespace-nowrap">
                      {seg.avgChurnProb.toFixed(1)}% risk
                    </span>
                  </div>
                  <p className="text-xs text-[#5A6459] mt-1 leading-relaxed">{seg.description}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs font-mono tabular-nums text-[#344638]">
                    <span>{seg.customerCount.toLocaleString()} customers</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#9C762B] font-medium">
                      {formatCurrency(seg.monthlyRevenueAtRisk)}/mo at risk
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div>
          <label htmlFor="campaign-goal" className="block text-xs font-medium text-[#5A6459] mb-1.5">
            Campaign Objective
          </label>
          <input
            id="campaign-goal"
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3E8D5]/45 border border-[#788B65]/25 text-sm text-[#243227] focus:outline-none focus:border-[#788B65]"
          />
        </div>

        <button
          type="button"
          disabled={generating || !activeSegment}
          onClick={handleGenerate}
          className="botanical-btn w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{generating ? "Generating Campaign..." : "Generate Retention Campaign"}</span>
        </button>
      </div>

      {/* Generated Campaign Output */}
      <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-6">
        {!campaign ? (
          <div className="py-16 text-center space-y-3">
            <Megaphone className="w-8 h-8 text-[#9CAF88] mx-auto" />
            <h3 className="font-display text-lg font-semibold text-[#243227]">
              Ready to Build Retention Playbook
            </h3>
            <p className="text-xs text-[#77766D] max-w-md mx-auto leading-relaxed">
              Choose a high-risk cohort on the left and click Generate Retention Campaign to craft
              a tailored offer, outreach message, strategy, and projected revenue impact.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {fallbackMsg && (
              <p className="text-xs text-[#9C762B]">{fallbackMsg}</p>
            )}

            <div className="pb-4 border-b border-[#788B65]/20">
              <p className="text-xs font-semibold text-[#9C762B] mb-1">
                Target Segment: {activeSegment?.name}
              </p>
              <h3 className="font-display text-2xl font-bold text-[#243227]">
                {campaign.campaignTitle}
              </h3>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F3E8D5]/50 border border-[#788B65]/20">
                <p className="text-xs font-semibold text-[#77766D] mb-1">Personalized Offer</p>
                <p className="text-sm text-[#243227] leading-relaxed font-medium">
                  {campaign.personalizedOffer}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FFFCF5] border border-[#788B65]/20">
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-[#77766D]">Customer Outreach Message</p>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#788B65] hover:text-[#344638] cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <p className="text-sm text-[#344638] leading-relaxed whitespace-pre-wrap">
                  {campaign.customerMessage}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F3E8D5]/45 border border-[#788B65]/20">
                  <p className="text-xs font-semibold text-[#77766D] mb-1">Retention Strategy</p>
                  <p className="text-xs text-[#344638] leading-relaxed">
                    {campaign.retentionStrategy}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#E6EFE4] border border-[#788B65]/30">
                  <p className="text-xs font-semibold text-[#4D7755] mb-1">
                    Expected Business Benefit
                  </p>
                  <p className="text-xs text-[#243227] leading-relaxed">
                    {campaign.expectedBusinessBenefit}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

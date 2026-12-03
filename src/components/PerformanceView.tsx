import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2 } from "lucide-react";
import { api } from "../services/api";
import type { MlStatusResponse, PerformanceData } from "../types/churn";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface PerformanceViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
}

const tooltipStyle = {
  backgroundColor: "#FFFCF5",
  borderColor: "rgba(120, 139, 101, 0.35)",
  borderRadius: "10px",
  color: "#344638",
  fontSize: "12px",
  boxShadow: "0 8px 20px rgba(52, 70, 56, 0.1)",
};

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  mlStatus,
  onRefreshStatus,
}) => {
  const [perf, setPerf] = useState<PerformanceData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!mlStatus?.modelTrained) return;
    setLoading(true);
    api
      .getPerformance()
      .then(setPerf)
      .finally(() => setLoading(false));
  }, [mlStatus?.modelTrained, mlStatus?.trainedAt]);

  if (!mlStatus?.modelTrained) {
    return <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />;
  }

  if (loading || !perf) {
    return <div className="glass-surface rounded-2xl p-8 h-64 animate-pulse" />;
  }

  const rf = perf.models.randomForest;
  const lr = perf.models.logisticRegression;

  const comparisonData = [
    { metric: "Accuracy", RandomForest: +(rf.accuracy * 100).toFixed(1), LogisticRegression: +(lr.accuracy * 100).toFixed(1) },
    { metric: "Precision", RandomForest: +(rf.precision * 100).toFixed(1), LogisticRegression: +(lr.precision * 100).toFixed(1) },
    { metric: "Recall", RandomForest: +(rf.recall * 100).toFixed(1), LogisticRegression: +(lr.recall * 100).toFixed(1) },
    { metric: "F1-Score", RandomForest: +(rf.f1Score * 100).toFixed(1), LogisticRegression: +(lr.f1Score * 100).toFixed(1) },
    { metric: "ROC-AUC", RandomForest: +(rf.rocAuc * 100).toFixed(1), LogisticRegression: +(lr.rocAuc * 100).toFixed(1) },
  ];

  const cm = perf.selectedModel.metrics.confusionMatrix;

  return (
    <div className="space-y-6">
      {/* Selection Rationale Banner */}
      <div className="sage-gradient-surface rounded-2xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#4D7755]">
          <CheckCircle2 className="w-4 h-4" />
          <span>Selected Active Production Model: {perf.selectedModel.name}</span>
        </div>
        <p className="text-sm text-[#243227] leading-relaxed">
          {perf.selectedModel.selectionReason}
        </p>
        <p className="text-xs text-[#5A6459] pt-1">
          Dataset: {perf.datasetName} · Train Split: {perf.datasetSummary.trainRows.toLocaleString()} rows ·
          Held-out Test Split: {perf.datasetSummary.testRows.toLocaleString()} rows ·
          Blank TotalCharges coerced &amp; median-imputed inside train-only ColumnTransformer: {perf.datasetSummary.missingTotalChargesCoerced} rows
        </p>
      </div>

      {/* Model Comparison Chart & Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Random Forest vs. Logistic Regression (Held-Out Test Split)
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Comparison across all 5 classification metrics (%)
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="metric" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} domain={[0, 100]} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#344638" }} />
                <Bar dataKey="RandomForest" name="Random Forest" fill="#788B65" radius={[4, 4, 0, 0]} />
                <Bar dataKey="LogisticRegression" name="Logistic Regression" fill="#C6A66B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Confusion Matrix */}
        <div className="lg:col-span-5 glass-surface rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
              Confusion Matrix ({perf.selectedModel.name})
            </h2>
            <p className="text-xs text-[#77766D] mb-5">
              Evaluated on {perf.datasetSummary.testRows.toLocaleString()} unseen test customers
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-4 rounded-xl bg-[#E6EFE4] border border-[#788B65]/30">
              <p className="text-[11px] font-semibold text-[#4D7755]">True Negative (TN)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#243227] mt-1">{cm.tn}</p>
              <p className="text-[11px] text-[#5A6459] mt-1">Correctly predicted Retain</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF2DF] border border-[#C6A66B]/35">
              <p className="text-[11px] font-semibold text-[#9C762B]">False Positive (FP)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#243227] mt-1">{cm.fp}</p>
              <p className="text-[11px] text-[#5A6459] mt-1">Flagged Churn, actually Retained</p>
            </div>
            <div className="p-4 rounded-xl bg-[#F8EAE4] border border-[#C26B51]/35">
              <p className="text-[11px] font-semibold text-[#B4533C]">False Negative (FN)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#243227] mt-1">{cm.fn}</p>
              <p className="text-[11px] text-[#5A6459] mt-1">Missed Churner</p>
            </div>
            <div className="p-4 rounded-xl bg-[#F3E8D5] border border-[#788B65]/25">
              <p className="text-[11px] font-semibold text-[#344638]">True Positive (TP)</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#243227] mt-1">{cm.tp}</p>
              <p className="text-[11px] text-[#5A6459] mt-1">Correctly caught Churner</p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#788B65]/20 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[#77766D]">Test Accuracy: </span>
              <span className="font-mono tabular-nums font-semibold text-[#243227]">
                {(perf.selectedModel.metrics.accuracy * 100).toFixed(2)}%
              </span>
            </div>
            <div>
              <span className="text-[#77766D]">Test F1-Score: </span>
              <span className="font-mono tabular-nums font-semibold text-[#9C762B]">
                {perf.selectedModel.metrics.f1Score.toFixed(4)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Global Feature Importance */}
      <div className="glass-surface rounded-2xl p-6">
        <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
          Global Feature Importance ({perf.selectedModel.name})
        </h2>
        <p className="text-xs text-[#77766D] mb-4">
          Normalized contribution across all 19 customer features in the trained model
        </p>

        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={perf.globalFeatureImportance.slice(0, 10)}
              layout="vertical"
              margin={{ left: 30, right: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" horizontal={false} />
              <XAxis type="number" stroke="#77766D" fontSize={12} unit="%" />
              <YAxis type="category" dataKey="label" stroke="#5A6459" fontSize={11} width={155} />
              <Tooltip
                formatter={(v) => [`${v ?? 0}%`, "Importance"]}
                contentStyle={tooltipStyle}
              />
              <Bar dataKey="importance" fill="#9CAF88" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

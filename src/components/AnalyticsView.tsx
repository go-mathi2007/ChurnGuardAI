import React, { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle } from "lucide-react";
import { api } from "../services/api";
import type { AnalyticsBundle, MlStatusResponse } from "../types/churn";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface AnalyticsViewProps {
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

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  mlStatus,
  onRefreshStatus,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsBundle | null>(null);
  const [datasetName, setDatasetName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!mlStatus?.modelTrained) return;
    setLoading(true);
    api
      .getAnalytics()
      .then((res) => {
        setAnalytics(res.analytics);
        setDatasetName(res.datasetName);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load analytics."))
      .finally(() => setLoading(false));
  }, [mlStatus?.modelTrained, mlStatus?.trainedAt]);

  if (!mlStatus?.modelTrained) {
    return <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />;
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-surface rounded-2xl p-6 h-80 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="glass-surface rounded-xl p-6 border border-[#C26B51]/40 text-[#9A432F] flex items-center gap-2"
      >
        <AlertCircle className="w-5 h-5 text-[#B4533C] shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!analytics) return null;

  const riskColors: Record<string, string> = {
    "High Risk": "#C26B51",
    "Medium Risk": "#C6A66B",
    "Low Risk": "#6B8E6E",
  };

  return (
    <div className="space-y-6">
      <p className="text-xs text-[#77766D]">
        Interactive exploratory distributions computed from{" "}
        <span className="text-[#243227] font-semibold">{datasetName}</span>
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Churn by Contract Type */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Churn by Contract Type
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Month-to-month plans exhibit the highest churn concentration
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byContract}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="name" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#344638" }} />
                <Bar dataKey="retained" name="Retained" fill="#788B65" radius={[4, 4, 0, 0]} />
                <Bar dataKey="churned" name="Churned" fill="#C26B51" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Churn by Payment Method */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Churn Rate by Payment Method
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Percentage of customers churning across payment rails
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byPaymentMethod} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" horizontal={false} />
                <XAxis type="number" stroke="#77766D" fontSize={12} unit="%" />
                <YAxis type="category" dataKey="name" stroke="#5A6459" fontSize={11} width={135} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v ?? 0}%`, "Churn Rate"]} />
                <Bar dataKey="churnRate" name="Churn Rate %" fill="#9CAF88" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Churn by Internet Service */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Churn by Internet Service
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Subscriber retention split across Fiber optic, DSL, and No internet
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byInternetService}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="name" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: "12px", color: "#344638" }} />
                <Bar dataKey="retained" name="Retained" fill="#788B65" radius={[4, 4, 0, 0]} />
                <Bar dataKey="churned" name="Churned" fill="#C26B51" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Churn by Tenure */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Churn Rate by Tenure Cohort
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Early-lifecycle attrition drops sharply after 24 months
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.byTenure}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="cohort" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="actualChurnRate"
                  name="Actual Churn %"
                  stroke="#788B65"
                  fill="rgba(156, 175, 136, 0.35)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Monthly Charges vs Churn */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Monthly Charges vs. Churn Rate
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Churn propensity across monthly billing brackets
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byMonthlyCharges}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="bracket" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} unit="%" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v ?? 0}%`, "Churn Rate"]} />
                <Bar dataKey="churnRate" name="Churn Rate %" fill="#C6A66B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Customer Risk Distribution */}
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Model-Predicted Risk Distribution
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Portfolio segmentation across High (&ge;65%), Medium (35-65%), and Low (&lt;35%) risk
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.riskDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="tier" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Customer Count" radius={[4, 4, 0, 0]}>
                  {analytics.riskDistribution.map((entry) => (
                    <Cell key={entry.tier} fill={riskColors[entry.tier] || "#788B65"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

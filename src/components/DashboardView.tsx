import React, { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import type {
  AppPage,
  BusinessInsight,
  CustomerRecord,
  DashboardData,
  MlStatusResponse,
} from "../types/churn";
import { formatCurrency, getRiskStyles } from "../utils/churnLogic";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface DashboardViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  onSelectCustomerForAction: (customer: CustomerRecord, targetPage: AppPage) => void;
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#FFFCF5",
  borderColor: "rgba(120, 139, 101, 0.35)",
  borderRadius: "10px",
  color: "#344638",
  fontSize: "12px",
  boxShadow: "0 8px 20px rgba(52, 70, 56, 0.1)",
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  mlStatus,
  onRefreshStatus,
  onSelectCustomerForAction,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [insights, setInsights] = useState<BusinessInsight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsNotice, setInsightsNotice] = useState("");

  const fetchDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const dash = await api.getDashboard();
      setData(dash);
      setInsightsLoading(true);
      try {
        const analyticsResp = await api.getAnalytics();
        const aiRes = await api.generateInsights({
          datasetName: dash.datasetName,
          summary: dash.summary,
          analytics: {
            byContract: analyticsResp.analytics.byContract,
            byPaymentMethod: analyticsResp.analytics.byPaymentMethod,
            byInternetService: analyticsResp.analytics.byInternetService,
          },
        });
        setInsights(aiRes.insights || []);
        setInsightsNotice(aiRes.fallbackMessage || "");
      } catch {
        setInsightsNotice("AI insights unavailable right now.");
      } finally {
        setInsightsLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mlStatus?.modelTrained) {
      fetchDashboard();
    } else {
      setData(null);
    }
  }, [mlStatus?.modelTrained, mlStatus?.trainedAt]);

  if (!mlStatus?.modelTrained) {
    return (
      <div className="space-y-6">
        <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-surface rounded-2xl p-6 h-28 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="glass-surface rounded-xl p-6 border border-[#C26B51]/40 text-[#9A432F] flex items-center gap-3">
        <AlertCircle className="w-5 h-5 text-[#B4533C] shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!data) return null;

  const { summary, selectedModel } = data;
  const themedDistribution = data.churnDistribution.map((item) => ({
    ...item,
    fill: item.name === "Retained" ? "#788B65" : "#C26B51",
  }));

  return (
    <div className="space-y-6">
      {/* Dataset & Model Metadata Line */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#77766D]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[#243227] font-semibold">{data.datasetName}</span>
          <span aria-hidden="true">·</span>
          <span>Active Model: {selectedModel.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#344638]">
            F1 {selectedModel.metrics.f1Score.toFixed(3)} / ROC-AUC {selectedModel.metrics.rocAuc.toFixed(3)}
          </span>
        </div>
        <span className="font-mono tabular-nums font-medium text-[#9C762B]">
          Monthly Revenue at High Risk: {formatCurrency(summary.monthlyRevenueAtRisk)}
        </span>
      </div>

      {/* 4-Column Cream White KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="glass-surface rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-[#77766D]">Total Customers</p>
            <Users className="w-4 h-4 text-[#9CAF88]" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#243227]">
            {summary.totalRows.toLocaleString()}
          </p>
          <p className="text-xs text-[#77766D] mt-2">
            Train {summary.trainRows.toLocaleString()} · Test {summary.testRows.toLocaleString()}
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-[#77766D]">Customers at High Risk</p>
            <AlertTriangle className="w-4 h-4 text-[#C26B51]" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#B4533C]">
            {summary.atRiskCount.toLocaleString()}
          </p>
          <p className="text-xs text-[#77766D] mt-2">
            Medium Risk: {summary.mediumRiskCount.toLocaleString()} accounts
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-[#77766D]">Predicted Churn Rate</p>
            <TrendingUp className="w-4 h-4 text-[#C6A66B]" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#9C762B]">
            {summary.predictedChurnRate.toFixed(1)}%
          </p>
          <p className="text-xs text-[#77766D] mt-2">
            Actual Dataset Churn: {summary.actualChurnRate.toFixed(1)}%
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-[#77766D]">Customers Retained</p>
            <ShieldCheck className="w-4 h-4 text-[#788B65]" />
          </div>
          <p className="font-mono tabular-nums text-3xl font-bold text-[#4D7755]">
            {summary.retainedCount.toLocaleString()}
          </p>
          <p className="text-xs text-[#77766D] mt-2">
            Low Risk Tier: {summary.lowRiskCount.toLocaleString()} accounts
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Churn Distribution */}
        <div className="lg:col-span-5 glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Churn Distribution
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Actual retained vs. churned customers in active dataset
          </p>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={themedDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                  stroke="none"
                >
                  {themedDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#788B65]/15 text-xs">
            {themedDistribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#5A6459]">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: item.fill }} />
                  {item.name}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#243227]">
                  {item.value.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly / Tenure Churn Trend */}
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[#243227] mb-1">
            Tenure Lifecycle Churn Trend
          </h2>
          <p className="text-xs text-[#77766D] mb-4">
            Actual vs. model-predicted churn rate across subscriber tenure cohorts
          </p>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#788B65" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#788B65" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C6A66B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#C6A66B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(52, 70, 56, 0.09)" />
                <XAxis dataKey="cohort" stroke="#77766D" fontSize={12} />
                <YAxis stroke="#77766D" fontSize={12} unit="%" />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="actualChurnRate"
                  name="Actual Churn %"
                  stroke="#788B65"
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="predictedChurnRate"
                  name="Predicted Risk %"
                  stroke="#C6A66B"
                  strokeWidth={2.5}
                  fill="url(#predGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Soft Sage Gradient AI-Generated Business Insights */}
      <div className="sage-gradient-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#9C762B]" />
            <h2 className="font-display text-base font-semibold text-[#243227]">
              AI-Generated Retention Insights
            </h2>
          </div>
          <button
            type="button"
            onClick={fetchDashboard}
            disabled={insightsLoading}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D7755] hover:text-[#344638] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${insightsLoading ? "animate-spin" : ""}`} />
            <span>{insightsLoading ? "Analyzing..." : "Refresh Insights"}</span>
          </button>
        </div>

        {insightsNotice && (
          <p className="text-xs text-[#9C762B] mb-4">{insightsNotice}</p>
        )}

        {insightsLoading && insights.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((k) => (
              <div key={k} className="h-24 rounded-xl bg-[#F3E8D5]/65 border border-[#788B65]/20 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-[#788B65]/20 pt-4">
            {insights.map((ins, idx) => (
              <div key={idx} className="space-y-1.5 pr-2">
                <h3 className="text-sm font-semibold text-[#243227]">{ins.title}</h3>
                <p className="text-xs text-[#5A6459] leading-relaxed">{ins.detail}</p>
                <p className="text-xs text-[#788B65] font-semibold">Recommended: {ins.action}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* High-Risk Customer Table */}
      <div className="glass-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#243227]">
              Top High-Risk Accounts
            </h2>
            <p className="text-xs text-[#77766D]">
              Ranked by Scikit-learn predicted churn probability and monthly revenue exposure
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#788B65]/20 text-xs text-[#77766D]">
                <th className="py-3 pr-4 font-medium">Customer ID</th>
                <th className="py-3 pr-4 font-medium">Contract</th>
                <th className="py-3 pr-4 font-medium">Internet</th>
                <th className="py-3 pr-4 font-medium text-right">Tenure</th>
                <th className="py-3 pr-4 font-medium text-right">Monthly</th>
                <th className="py-3 pr-4 font-medium text-right">Churn Prob</th>
                <th className="py-3 pr-4 font-medium">Risk Tier</th>
                <th className="py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#788B65]/12">
              {data.highRiskCustomers.map((c) => {
                const riskStyle = getRiskStyles(c.RiskTier);
                return (
                  <tr key={c.customerID} className="hover:bg-[#F3E8D5]/45 transition-colors">
                    <td className="py-3 pr-4 font-mono text-xs text-[#243227] whitespace-nowrap">
                      {c.customerID}
                    </td>
                    <td className="py-3 pr-4 text-[#344638] whitespace-nowrap">{c.Contract}</td>
                    <td className="py-3 pr-4 text-[#344638] whitespace-nowrap">{c.InternetService}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#344638]">
                      {c.tenure}m
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#344638]">
                      {formatCurrency(c.MonthlyCharges)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums font-semibold text-[#B4533C]">
                      {c.PredictedProb.toFixed(1)}%
                    </td>
                    <td className={`py-3 pr-4 text-xs font-semibold whitespace-nowrap ${riskStyle.textClass}`}>
                      {c.RiskTier}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectCustomerForAction(c, "explain")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#788B65] hover:text-[#344638] cursor-pointer"
                      >
                        <span>Explain</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

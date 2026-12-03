import type {
  AnalyticsBundle,
  BusinessInsight,
  CampaignResult,
  CustomerRecord,
  DashboardData,
  MlStatusResponse,
  PerformanceData,
  PredictionInput,
  PredictionResult,
  SegmentSummary,
} from "../types/churn";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (data && (data.error || data.message)) ||
      `Request failed with status ${res.status}`;
    const err = new Error(errMsg) as Error & { details?: unknown };
    err.details = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getMlStatus: () => apiJson<MlStatusResponse>("/api/ml/status"),

  loadSampleDataset: () =>
    apiJson<{ ok: boolean; status: string }>("/api/ml/load-sample", {
      method: "POST",
    }),

  uploadCsvDataset: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/ml/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.missingColumns?.length
        ? `${data.error} Missing columns: ${data.missingColumns.join(", ")}`
        : data.error || `CSV upload failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  },

  resetWorkspace: () =>
    apiJson<{ ok: boolean }>("/api/ml/reset", { method: "POST" }),

  getDashboard: () => apiJson<DashboardData>("/api/ml/dashboard"),

  getAnalytics: () =>
    apiJson<{ datasetName: string; summary: DashboardData["summary"]; analytics: AnalyticsBundle }>(
      "/api/ml/analytics"
    ),

  getPerformance: () => apiJson<PerformanceData>("/api/ml/performance"),

  getSegments: () =>
    apiJson<{ datasetName: string; segments: SegmentSummary[] }>("/api/ml/segments"),

  getCustomers: (params: {
    search?: string;
    churn?: string;
    risk?: string;
    contract?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.churn && params.churn !== "All") qs.set("churn", params.churn);
    if (params.risk && params.risk !== "All") qs.set("risk", params.risk);
    if (params.contract && params.contract !== "All") qs.set("contract", params.contract);
    qs.set("page", String(params.page ?? 1));
    qs.set("limit", String(params.limit ?? 15));
    return apiJson<{
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      customers: CustomerRecord[];
    }>(`/api/ml/customers?${qs.toString()}`);
  },

  predictChurn: (payload: PredictionInput) =>
    apiJson<PredictionResult>("/api/ml/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  generateInsights: (payload: {
    datasetName: string;
    summary: DashboardData["summary"];
    analytics?: Partial<AnalyticsBundle>;
  }) =>
    apiJson<{
      aiAvailable: boolean;
      fallbackMessage?: string;
      insights: BusinessInsight[];
    }>("/api/ai/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  explainWithAi: (payload: { customer: PredictionInput; prediction: PredictionResult }) =>
    apiJson<{
      aiAvailable: boolean;
      fallbackMessage?: string;
      explanation: string;
      recommendations: string[];
    }>("/api/ai/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  chatRetention: (payload: {
    message: string;
    history: Array<{ role: string; text: string }>;
    customerContext?: PredictionInput | null;
    predictionContext?: PredictionResult | null;
  }) =>
    apiJson<{
      aiAvailable: boolean;
      fallbackMessage?: string;
      reply: string;
    }>("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  generateCampaign: (payload: { segment: SegmentSummary; goal?: string }) =>
    apiJson<{
      aiAvailable: boolean;
      fallbackMessage?: string;
      campaign: CampaignResult;
    }>("/api/ai/campaign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};

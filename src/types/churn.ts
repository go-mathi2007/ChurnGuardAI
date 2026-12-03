export type AppPage =
  | "login"
  | "dashboard"
  | "predict"
  | "explain"
  | "assistant"
  | "campaigns"
  | "analytics"
  | "customers"
  | "performance";

export type RiskTier = "Low Risk" | "Medium Risk" | "High Risk";

export interface ModelMetrics {
  name: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number;
  confusionMatrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
}

export interface DatasetSummary {
  totalRows: number;
  missingTotalChargesCoerced: number;
  churnPositiveCount: number;
  churnNegativeCount: number;
  actualChurnRate: number;
  trainRows: number;
  testRows: number;
  atRiskCount: number;
  mediumRiskCount: number;
  lowRiskCount: number;
  predictedChurnRate: number;
  retainedCount: number;
  actualChurnedCount: number;
  monthlyRevenueAtRisk: number;
}

export interface MlStatusResponse {
  datasetLoaded: boolean;
  modelTrained: boolean;
  sampleAvailable: boolean;
  datasetName?: string;
  trainedAt?: string;
  engine: string;
  requiredColumns: string[];
  setupInstructions?: string[];
  datasetSummary?: DatasetSummary;
  selectedModel?: {
    key: string;
    name: string;
    selectionReason: string;
    metrics: ModelMetrics;
  };
}

export interface CustomerRecord {
  customerID: string;
  gender: string;
  SeniorCitizen: string;
  Partner: string;
  Dependents: string;
  tenure: number;
  PhoneService: string;
  MultipleLines: string;
  InternetService: string;
  OnlineSecurity: string;
  OnlineBackup: string;
  DeviceProtection: string;
  TechSupport: string;
  StreamingTV: string;
  StreamingMovies: string;
  Contract: string;
  PaperlessBilling: string;
  PaymentMethod: string;
  MonthlyCharges: number;
  TotalCharges: number;
  ActualChurn: string;
  PredictedProb: number;
  RiskTier: RiskTier;
}

export interface PredictionInput {
  customerID?: string;
  gender: string;
  SeniorCitizen: string | number;
  Partner: string;
  Dependents: string;
  tenure: number;
  PhoneService: string;
  MultipleLines: string;
  InternetService: string;
  OnlineSecurity: string;
  OnlineBackup: string;
  DeviceProtection: string;
  TechSupport: string;
  StreamingTV: string;
  StreamingMovies: string;
  Contract: string;
  PaperlessBilling: string;
  PaymentMethod: string;
  MonthlyCharges: number;
  TotalCharges: number;
  isHypothetical?: boolean;
}

export interface ExplainFactor {
  feature: string;
  label: string;
  value: string;
  contribution: number;
  direction: "increases_risk" | "reduces_risk";
}

export interface PredictionResult {
  modelName: string;
  modelKey: string;
  isHypothetical: boolean;
  predictedProbability: number;
  baseProbability: number;
  riskTier: RiskTier;
  predictedLabel: "Churn" | "Retain";
  modelComparison: {
    randomForest: number;
    logisticRegression: number;
  };
  topDrivers: ExplainFactor[];
  allFactors: ExplainFactor[];
  globalImportance: Array<{ feature: string; label: string; importance: number }>;
}

export interface AnalyticsBundle {
  byContract: Array<{
    name: string;
    churned: number;
    retained: number;
    total: number;
    churnRate: number;
    avgPredictedProb: number;
  }>;
  byPaymentMethod: Array<{
    name: string;
    fullName: string;
    churned: number;
    retained: number;
    total: number;
    churnRate: number;
  }>;
  byInternetService: Array<{
    name: string;
    churned: number;
    retained: number;
    total: number;
    churnRate: number;
  }>;
  byTenure: Array<{
    cohort: string;
    total: number;
    churned: number;
    retained: number;
    actualChurnRate: number;
    predictedChurnRate: number;
  }>;
  byMonthlyCharges: Array<{
    bracket: string;
    total: number;
    churned: number;
    retained: number;
    churnRate: number;
    avgCharges: number;
  }>;
  riskDistribution: Array<{
    tier: RiskTier;
    count: number;
    percentage: number;
    monthlyRevenueAtRisk: number;
  }>;
}

export interface DashboardData {
  datasetName: string;
  trainedAt: string;
  summary: DatasetSummary;
  selectedModel: {
    key: string;
    name: string;
    selectionReason: string;
    metrics: ModelMetrics;
  };
  churnDistribution: Array<{ name: string; value: number; fill: string }>;
  riskDistribution: AnalyticsBundle["riskDistribution"];
  monthlyTrend: AnalyticsBundle["byTenure"];
  highRiskCustomers: CustomerRecord[];
}

export interface PerformanceData {
  datasetName: string;
  trainedAt: string;
  engine: string;
  datasetSummary: DatasetSummary;
  selectedModel: {
    key: string;
    name: string;
    selectionReason: string;
    metrics: ModelMetrics;
  };
  models: {
    logisticRegression: ModelMetrics;
    randomForest: ModelMetrics;
  };
  globalFeatureImportance: Array<{ feature: string; label: string; importance: number }>;
}

export interface SegmentSummary {
  id: string;
  name: string;
  description: string;
  customerCount: number;
  avgMonthlyCharge: number;
  avgChurnProb: number;
  monthlyRevenueAtRisk: number;
  annualRevenueAtRisk: number;
}

export interface CampaignResult {
  campaignTitle: string;
  personalizedOffer: string;
  customerMessage: string;
  retentionStrategy: string;
  expectedBusinessBenefit: string;
}

export interface BusinessInsight {
  title: string;
  detail: string;
  action: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  aiAvailable?: boolean;
}

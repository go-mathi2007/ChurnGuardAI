import type { PredictionInput, RiskTier } from "../types/churn";

export const TELCO_REQUIRED_COLUMNS = [
  "customerID",
  "gender",
  "SeniorCitizen",
  "Partner",
  "Dependents",
  "tenure",
  "PhoneService",
  "MultipleLines",
  "InternetService",
  "OnlineSecurity",
  "OnlineBackup",
  "DeviceProtection",
  "TechSupport",
  "StreamingTV",
  "StreamingMovies",
  "Contract",
  "PaperlessBilling",
  "PaymentMethod",
  "MonthlyCharges",
  "TotalCharges",
  "Churn",
] as const;

export const DEFAULT_PREDICTION_INPUT: PredictionInput = {
  customerID: "NEW-CUSTOMER-001",
  gender: "Female",
  SeniorCitizen: "No",
  Partner: "No",
  Dependents: "No",
  tenure: 3,
  PhoneService: "Yes",
  MultipleLines: "No",
  InternetService: "Fiber optic",
  OnlineSecurity: "No",
  OnlineBackup: "No",
  DeviceProtection: "No",
  TechSupport: "No",
  StreamingTV: "Yes",
  StreamingMovies: "Yes",
  Contract: "Month-to-month",
  PaperlessBilling: "Yes",
  PaymentMethod: "Electronic check",
  MonthlyCharges: 89.5,
  TotalCharges: 268.5,
};

export interface FormValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateCustomerForm(input: PredictionInput): FormValidationResult {
  const errors: Record<string, string> = {};

  if (!Number.isFinite(input.tenure) || input.tenure < 0 || input.tenure > 120) {
    errors.tenure = "Tenure must be between 0 and 120 months.";
  }
  if (!Number.isFinite(input.MonthlyCharges) || input.MonthlyCharges <= 0 || input.MonthlyCharges > 1000) {
    errors.MonthlyCharges = "Monthly charges must be between $0.01 and $1,000.";
  }
  if (!Number.isFinite(input.TotalCharges) || input.TotalCharges < 0 || input.TotalCharges > 50000) {
    errors.TotalCharges = "Total charges must be $0 or greater.";
  }
  if (!input.Contract) {
    errors.Contract = "Contract type is required.";
  }
  if (!input.PaymentMethod) {
    errors.PaymentMethod = "Payment method is required.";
  }
  if (!input.InternetService) {
    errors.InternetService = "Internet service is required.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateCsvHeaderLine(filename: string, headerLine: string): {
  valid: boolean;
  error?: string;
  missingColumns: string[];
} {
  if (!filename.toLowerCase().endsWith(".csv")) {
    return {
      valid: false,
      error: "Please select a valid .csv file.",
      missingColumns: [],
    };
  }
  const cols = headerLine
    .split(",")
    .map((c) => c.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);

  const missing = TELCO_REQUIRED_COLUMNS.filter((req) => !cols.includes(req));
  if (missing.length > 0) {
    return {
      valid: false,
      error: `Missing ${missing.length} required Telco column(s): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "..." : ""}`,
      missingColumns: missing,
    };
  }
  return { valid: true, missingColumns: [] };
}

export function classifyRiskTier(probPct: number): RiskTier {
  if (probPct >= 65) return "High Risk";
  if (probPct >= 35) return "Medium Risk";
  return "Low Risk";
}

export function computeWhatIfDelta(baselineProbPct: number, simulatedProbPct: number) {
  const diff = Number((simulatedProbPct - baselineProbPct).toFixed(2));
  const baselineTier = classifyRiskTier(baselineProbPct);
  const simulatedTier = classifyRiskTier(simulatedProbPct);
  const direction = diff < -0.5 ? "improved" : diff > 0.5 ? "worsened" : "unchanged";
  return {
    diff,
    absDiff: Math.abs(diff),
    baselineTier,
    simulatedTier,
    tierChanged: baselineTier !== simulatedTier,
    direction,
  };
}

export function getRiskStyles(tier: RiskTier) {
  if (tier === "High Risk") {
    return {
      textClass: "text-[#B4533C]",
      borderClass: "border-[#C26B51]/40",
      bgClass: "bg-[#F8EAE4]",
      strokeColor: "#C26B51",
    };
  }
  if (tier === "Medium Risk") {
    return {
      textClass: "text-[#9C762B]",
      borderClass: "border-[#C6A66B]/45",
      bgClass: "bg-[#FAF2DF]",
      strokeColor: "#C6A66B",
    };
  }
  return {
    textClass: "text-[#4D7755]",
    borderClass: "border-[#788B65]/40",
    bgClass: "bg-[#E6EFE4]",
    strokeColor: "#6B8E6E",
  };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount >= 1000 ? 0 : 2,
  }).format(amount);
}

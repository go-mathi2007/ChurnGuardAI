import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  GitBranch,
  Loader2,
  Sliders,
} from "lucide-react";
import { api } from "../services/api";
import type {
  AppPage,
  MlStatusResponse,
  PredictionInput,
  PredictionResult,
} from "../types/churn";
import {
  computeWhatIfDelta,
  DEFAULT_PREDICTION_INPUT,
  getRiskStyles,
  validateCustomerForm,
} from "../utils/churnLogic";
import { DatasetSetupPanel } from "./DatasetSetupPanel";
import { RiskMeter } from "./RiskMeter";

interface PredictionViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  activeCustomerInput: PredictionInput;
  onUpdateCustomerInput: (input: PredictionInput) => void;
  activePrediction: PredictionResult | null;
  onPredictionComplete: (result: PredictionResult, input: PredictionInput) => void;
  onNavigate: (page: AppPage) => void;
}

const HIGH_RISK_PRESET: PredictionInput = {
  ...DEFAULT_PREDICTION_INPUT,
  customerID: "DEMO-HIGH-RISK",
  tenure: 2,
  Contract: "Month-to-month",
  InternetService: "Fiber optic",
  OnlineSecurity: "No",
  TechSupport: "No",
  PaymentMethod: "Electronic check",
  MonthlyCharges: 94.5,
  TotalCharges: 189.0,
};

const LOW_RISK_PRESET: PredictionInput = {
  ...DEFAULT_PREDICTION_INPUT,
  customerID: "DEMO-LOW-RISK",
  Partner: "Yes",
  Dependents: "Yes",
  tenure: 54,
  Contract: "Two year",
  InternetService: "DSL",
  OnlineSecurity: "Yes",
  TechSupport: "Yes",
  PaymentMethod: "Credit card (automatic)",
  MonthlyCharges: 58.0,
  TotalCharges: 3132.0,
};

const INPUT_CLASS =
  "w-full px-3 py-2 rounded-lg bg-[#F3E8D5]/45 border border-[#788B65]/30 text-sm text-[#344638] focus:outline-none focus:border-[#788B65] focus:ring-1 focus:ring-[#9CAF88]";

export const PredictionView: React.FC<PredictionViewProps> = ({
  mlStatus,
  onRefreshStatus,
  activeCustomerInput,
  onUpdateCustomerInput,
  activePrediction,
  onPredictionComplete,
  onNavigate,
}) => {
  const [mode, setMode] = useState<"predict" | "whatif">("predict");
  const [form, setForm] = useState<PredictionInput>(activeCustomerInput);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [predicting, setPredicting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [aiExplanation, setAiExplanation] = useState("");
  const [aiFallback, setAiFallback] = useState("");
  const [explaining, setExplaining] = useState(false);

  const [simInput, setSimInput] = useState<PredictionInput>(activeCustomerInput);
  const [simResult, setSimResult] = useState<PredictionResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    setForm(activeCustomerInput);
    setSimInput(activeCustomerInput);
  }, [activeCustomerInput]);

  if (!mlStatus?.modelTrained) {
    return (
      <div className="space-y-6">
        <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />
      </div>
    );
  }

  const updateField = <K extends keyof PredictionInput>(key: K, value: PredictionInput[K]) => {
    const next = { ...form, [key]: value };
    if (key === "InternetService" && value === "No") {
      next.OnlineSecurity = "No internet service";
      next.TechSupport = "No internet service";
      next.OnlineBackup = "No internet service";
      next.DeviceProtection = "No internet service";
      next.StreamingTV = "No internet service";
      next.StreamingMovies = "No internet service";
    } else if (key === "InternetService" && value !== "No" && next.OnlineSecurity === "No internet service") {
      next.OnlineSecurity = "No";
      next.TechSupport = "No";
      next.OnlineBackup = "No";
      next.DeviceProtection = "No";
      next.StreamingTV = "No";
      next.StreamingMovies = "No";
    }
    setForm(next);
  };

  const runPrediction = async (inputPayload: PredictionInput) => {
    const check = validateCustomerForm(inputPayload);
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setApiError("");
    setPredicting(true);
    try {
      const result = await api.predictChurn({ ...inputPayload, isHypothetical: false });
      onPredictionComplete(result, inputPayload);
      setSimInput(inputPayload);
      setSimResult(result);

      setExplaining(true);
      try {
        const exp = await api.explainWithAi({ customer: inputPayload, prediction: result });
        setAiExplanation(exp.explanation);
        setAiFallback(exp.fallbackMessage || "");
      } catch {
        setAiExplanation("");
      } finally {
        setExplaining(false);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Prediction failed.");
    } finally {
      setPredicting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCustomerInput(form);
    runPrediction(form);
  };

  const runSimulation = async (nextSim: PredictionInput) => {
    setSimInput(nextSim);
    setSimLoading(true);
    try {
      const res = await api.predictChurn({ ...nextSim, isHypothetical: true });
      setSimResult(res);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setSimLoading(false);
    }
  };

  const baselineProb = activePrediction?.predictedProbability ?? 0;
  const simulatedProb = simResult?.predictedProbability ?? baselineProb;
  const deltaInfo = computeWhatIfDelta(baselineProb, simulatedProb);

  return (
    <div className="space-y-6">
      {/* Mode Switch & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3E8D5] border border-[#788B65]/25">
          <button
            type="button"
            onClick={() => setMode("predict")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === "predict"
                ? "botanical-btn"
                : "text-[#344638] hover:bg-[#FFFCF5]/60"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Churn Prediction</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("whatif")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === "whatif"
                ? "botanical-btn"
                : "text-[#344638] hover:bg-[#FFFCF5]/60"
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>What-If Simulator</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setForm(HIGH_RISK_PRESET);
              onUpdateCustomerInput(HIGH_RISK_PRESET);
              runPrediction(HIGH_RISK_PRESET);
            }}
            className="px-3.5 py-2 rounded-lg border border-[#C26B51]/40 bg-[#FFFCF5] hover:bg-[#F8EAE4] text-xs font-medium text-[#B4533C] transition-colors cursor-pointer whitespace-nowrap"
          >
            Load High-Risk Sample
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(LOW_RISK_PRESET);
              onUpdateCustomerInput(LOW_RISK_PRESET);
              runPrediction(LOW_RISK_PRESET);
            }}
            className="px-3.5 py-2 rounded-lg border border-[#788B65]/40 bg-[#FFFCF5] hover:bg-[#E6EFE4] text-xs font-medium text-[#4D7755] transition-colors cursor-pointer whitespace-nowrap"
          >
            Load Low-Risk Sample
          </button>
        </div>
      </div>

      {apiError && (
        <div role="alert" className="glass-surface rounded-xl p-4 border border-[#C26B51]/40 bg-[#F8EAE4] text-sm text-[#9A432F] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B4533C] shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      {mode === "predict" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Customer Input Form */}
          <form onSubmit={handleSubmit} className="xl:col-span-7 glass-surface rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-[#788B65]/20">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#243227]">
                  Customer Attributes
                </h2>
                <p className="text-xs text-[#77766D]">
                  Scored using {mlStatus.selectedModel?.name} preprocessing pipeline
                </p>
              </div>
              {form.customerID && (
                <span className="font-mono text-xs font-medium text-[#9C762B]">{form.customerID}</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pred-gender" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Gender
                </label>
                <select
                  id="pred-gender"
                  value={form.gender}
                  onChange={(e) => updateField("gender", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-senior" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Senior Citizen
                </label>
                <select
                  id="pred-senior"
                  value={String(form.SeniorCitizen)}
                  onChange={(e) => updateField("SeniorCitizen", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="No">No (0)</option>
                  <option value="Yes">Yes (1)</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-partner" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Partner
                </label>
                <select
                  id="pred-partner"
                  value={form.Partner}
                  onChange={(e) => updateField("Partner", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-dependents" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Dependents
                </label>
                <select
                  id="pred-dependents"
                  value={form.Dependents}
                  onChange={(e) => updateField("Dependents", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-tenure" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Tenure (Months)
                </label>
                <input
                  id="pred-tenure"
                  type="number"
                  min={0}
                  max={120}
                  value={form.tenure}
                  onChange={(e) => updateField("tenure", Number(e.target.value))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
                {fieldErrors.tenure && (
                  <p className="text-[11px] text-[#B4533C] mt-1">{fieldErrors.tenure}</p>
                )}
              </div>

              <div>
                <label htmlFor="pred-phone" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Phone Service
                </label>
                <select
                  id="pred-phone"
                  value={form.PhoneService}
                  onChange={(e) => updateField("PhoneService", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-internet" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Internet Service
                </label>
                <select
                  id="pred-internet"
                  value={form.InternetService}
                  onChange={(e) => updateField("InternetService", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Fiber optic">Fiber optic</option>
                  <option value="DSL">DSL</option>
                  <option value="No">No</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-security" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Online Security
                </label>
                <select
                  id="pred-security"
                  value={form.OnlineSecurity}
                  onChange={(e) => updateField("OnlineSecurity", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="No internet service">No internet service</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-support" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Tech Support
                </label>
                <select
                  id="pred-support"
                  value={form.TechSupport}
                  onChange={(e) => updateField("TechSupport", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="No internet service">No internet service</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-contract" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Contract Type
                </label>
                <select
                  id="pred-contract"
                  value={form.Contract}
                  onChange={(e) => updateField("Contract", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Month-to-month">Month-to-month</option>
                  <option value="One year">One year</option>
                  <option value="Two year">Two year</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-payment" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Payment Method
                </label>
                <select
                  id="pred-payment"
                  value={form.PaymentMethod}
                  onChange={(e) => updateField("PaymentMethod", e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Electronic check">Electronic check</option>
                  <option value="Mailed check">Mailed check</option>
                  <option value="Bank transfer (automatic)">Bank transfer (automatic)</option>
                  <option value="Credit card (automatic)">Credit card (automatic)</option>
                </select>
              </div>

              <div>
                <label htmlFor="pred-monthly" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Monthly Charges ($)
                </label>
                <input
                  id="pred-monthly"
                  type="number"
                  step="0.05"
                  min={1}
                  value={form.MonthlyCharges}
                  onChange={(e) => updateField("MonthlyCharges", Number(e.target.value))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
                {fieldErrors.MonthlyCharges && (
                  <p className="text-[11px] text-[#B4533C] mt-1">{fieldErrors.MonthlyCharges}</p>
                )}
              </div>

              <div>
                <label htmlFor="pred-total" className="block text-xs font-medium text-[#344638] mb-1.5">
                  Total Charges ($)
                </label>
                <input
                  id="pred-total"
                  type="number"
                  step="0.5"
                  min={0}
                  value={form.TotalCharges}
                  onChange={(e) => updateField("TotalCharges", Number(e.target.value))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
                {fieldErrors.TotalCharges && (
                  <p className="text-[11px] text-[#B4533C] mt-1">{fieldErrors.TotalCharges}</p>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#788B65]/15">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#77766D] hover:text-[#344638] cursor-pointer"
              >
                {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>Additional Service Add-ons (MultipleLines, Streaming, Paperless Billing)</span>
              </button>

              {showAdvanced && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label htmlFor="pred-paperless" className="block text-xs text-[#77766D] mb-1">
                      Paperless Billing
                    </label>
                    <select
                      id="pred-paperless"
                      value={form.PaperlessBilling}
                      onChange={(e) => updateField("PaperlessBilling", e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pred-streaming-tv" className="block text-xs text-[#77766D] mb-1">
                      Streaming TV
                    </label>
                    <select
                      id="pred-streaming-tv"
                      value={form.StreamingTV}
                      onChange={(e) => updateField("StreamingTV", e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                      <option value="No internet service">No internet service</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pred-backup" className="block text-xs text-[#77766D] mb-1">
                      Online Backup
                    </label>
                    <select
                      id="pred-backup"
                      value={form.OnlineBackup}
                      onChange={(e) => updateField("OnlineBackup", e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                      <option value="No internet service">No internet service</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={predicting}
                className="botanical-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-60 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                {predicting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{predicting ? "Running Scikit-learn Pipeline..." : "Predict Churn"}</span>
              </button>
            </div>
          </form>

          {/* Prediction Result Panel */}
          <div className="xl:col-span-5 glass-surface rounded-2xl p-6 space-y-6">
            {!activePrediction ? (
              <div className="py-12 text-center space-y-3">
                <p className="font-display text-base font-semibold text-[#243227]">
                  Ready to Score Customer Risk
                </p>
                <p className="text-xs text-[#77766D] max-w-sm mx-auto leading-relaxed">
                  Adjust the customer attributes on the left and click Predict Churn to run the
                  trained {mlStatus.selectedModel?.name} model.
                </p>
              </div>
            ) : (
              <>
                <div className="pb-4 border-b border-[#788B65]/20 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#243227]">
                      Prediction Output
                    </h2>
                    <p className="text-xs text-[#77766D]">{activePrediction.modelName}</p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#344638]">
                    Class: {activePrediction.predictedLabel}
                  </span>
                </div>

                <RiskMeter
                  probability={activePrediction.predictedProbability}
                  riskTier={activePrediction.riskTier}
                />

                {/* Dual Model Comparison */}
                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#788B65]/15 text-xs">
                  <div className="p-3 rounded-xl bg-[#F3E8D5]/60">
                    <p className="text-[#77766D]">Random Forest</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-[#243227] mt-0.5">
                      {activePrediction.modelComparison.randomForest.toFixed(1)}%
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F3E8D5]/60">
                    <p className="text-[#77766D]">Logistic Regression</p>
                    <p className="font-mono tabular-nums text-base font-semibold text-[#243227] mt-0.5">
                      {activePrediction.modelComparison.logisticRegression.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Top Contributing Factors */}
                <div className="space-y-2.5 pt-2 border-t border-[#788B65]/15">
                  <h3 className="text-xs font-semibold text-[#344638]">
                    Top Model Drivers
                  </h3>
                  <div className="space-y-2">
                    {activePrediction.topDrivers.slice(0, 5).map((drv) => (
                      <div key={drv.feature} className="flex items-center justify-between text-xs">
                        <span className="text-[#5A6459] truncate pr-2">
                          {drv.label} ({drv.value})
                        </span>
                        <span
                          className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                            drv.contribution >= 0 ? "text-[#B4533C]" : "text-[#4D7755]"
                          }`}
                        >
                          {drv.contribution >= 0 ? "+" : ""}
                          {drv.contribution.toFixed(1)} pp
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Gemini Explanation */}
                <div className="pt-3 border-t border-[#788B65]/15 space-y-2">
                  <h3 className="text-xs font-semibold text-[#9C762B]">
                    Prediction Explanation
                  </h3>
                  {explaining ? (
                    <p className="text-xs text-[#77766D]">Generating AI explanation...</p>
                  ) : (
                    <>
                      {aiFallback && <p className="text-[11px] text-[#9C762B]">{aiFallback}</p>}
                      <p className="text-xs text-[#344638] leading-relaxed">
                        {aiExplanation ||
                          `Scored at ${activePrediction.predictedProbability}% (${activePrediction.riskTier}) relative to a ${activePrediction.baseProbability}% baseline.`}
                      </p>
                    </>
                  )}
                </div>

                {/* Next Step Buttons */}
                <div className="pt-2 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate("explain")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#788B65]/30 bg-[#F3E8D5]/55 hover:bg-[#F3E8D5] text-xs font-medium text-[#344638] cursor-pointer whitespace-nowrap"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-[#788B65]" />
                    <span>Deep Explainability</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("assistant")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#C6A66B]/45 bg-[#FAF2DF]/70 hover:bg-[#FAF2DF] text-xs font-medium text-[#344638] cursor-pointer whitespace-nowrap"
                  >
                    <Bot className="w-3.5 h-3.5 text-[#9C762B]" />
                    <span>Retention Assistant</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* WHAT-IF SIMULATOR MODE */
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-[#FAF2DF] border border-[#C6A66B]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#344638]">
            <div>
              <span className="font-semibold text-[#9C762B]">Hypothetical What-If Simulation Mode: </span>
              <span>
                Changes below compute hypothetical model projections and do NOT alter actual historical customer outcomes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => runSimulation(form)}
              className="text-xs font-semibold text-[#4D7755] hover:text-[#243227] cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Reset to Baseline
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Simulator Controls */}
            <div className="lg:col-span-6 glass-surface rounded-2xl p-6 space-y-5">
              <h2 className="font-display text-lg font-semibold text-[#243227] pb-3 border-b border-[#788B65]/20">
                Modify Hypothetical Levers
              </h2>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <label htmlFor="sim-tenure" className="font-medium text-[#344638]">
                      Simulated Tenure
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#788B65]">{simInput.tenure} months</span>
                  </div>
                  <input
                    id="sim-tenure"
                    type="range"
                    min={1}
                    max={72}
                    value={simInput.tenure}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      runSimulation({
                        ...simInput,
                        tenure: t,
                        TotalCharges: Number((t * simInput.MonthlyCharges).toFixed(2)),
                      });
                    }}
                    className="w-full accent-[#788B65] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <label htmlFor="sim-charges" className="font-medium text-[#344638]">
                      Simulated Monthly Charges
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#9C762B]">
                      ${simInput.MonthlyCharges.toFixed(2)}/mo
                    </span>
                  </div>
                  <input
                    id="sim-charges"
                    type="range"
                    min={20}
                    max={120}
                    step={1}
                    value={simInput.MonthlyCharges}
                    onChange={(e) => {
                      const mc = Number(e.target.value);
                      runSimulation({
                        ...simInput,
                        MonthlyCharges: mc,
                        TotalCharges: Number((simInput.tenure * mc).toFixed(2)),
                      });
                    }}
                    className="w-full accent-[#C6A66B] cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label htmlFor="sim-contract" className="block text-xs font-medium text-[#344638] mb-1.5">
                      Contract Type
                    </label>
                    <select
                      id="sim-contract"
                      value={simInput.Contract}
                      onChange={(e) => runSimulation({ ...simInput, Contract: e.target.value })}
                      className={INPUT_CLASS}
                    >
                      <option value="Month-to-month">Month-to-month</option>
                      <option value="One year">One year</option>
                      <option value="Two year">Two year</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sim-payment" className="block text-xs font-medium text-[#344638] mb-1.5">
                      Payment Method
                    </label>
                    <select
                      id="sim-payment"
                      value={simInput.PaymentMethod}
                      onChange={(e) => runSimulation({ ...simInput, PaymentMethod: e.target.value })}
                      className={INPUT_CLASS}
                    >
                      <option value="Electronic check">Electronic check</option>
                      <option value="Mailed check">Mailed check</option>
                      <option value="Bank transfer (automatic)">Bank transfer (automatic)</option>
                      <option value="Credit card (automatic)">Credit card (automatic)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sim-security" className="block text-xs font-medium text-[#344638] mb-1.5">
                      Online Security Add-on
                    </label>
                    <select
                      id="sim-security"
                      value={simInput.OnlineSecurity}
                      onChange={(e) => runSimulation({ ...simInput, OnlineSecurity: e.target.value })}
                      className={INPUT_CLASS}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                      <option value="No internet service">No internet service</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sim-support" className="block text-xs font-medium text-[#344638] mb-1.5">
                      Tech Support Add-on
                    </label>
                    <select
                      id="sim-support"
                      value={simInput.TechSupport}
                      onChange={(e) => runSimulation({ ...simInput, TechSupport: e.target.value })}
                      className={INPUT_CLASS}
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                      <option value="No internet service">No internet service</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Baseline vs Hypothetical Comparison */}
            <div className="lg:col-span-6 glass-surface rounded-2xl p-6 space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-[#788B65]/20">
                <h2 className="font-display text-lg font-semibold text-[#243227]">
                  Baseline vs. Hypothetical Impact
                </h2>
                {simLoading && <Loader2 className="w-4 h-4 text-[#788B65] animate-spin" />}
              </div>

              {!activePrediction ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-[#5A6459]">
                    Run a baseline prediction first to compare against hypothetical interventions.
                  </p>
                  <button
                    type="button"
                    onClick={() => runPrediction(form)}
                    className="botanical-btn inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <span>Run Baseline Prediction Now</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                    <div className="p-4 rounded-xl bg-[#F3E8D5]/50 border border-[#788B65]/20">
                      <RiskMeter
                        probability={baselineProb}
                        riskTier={activePrediction.riskTier}
                        label="Actual Baseline Prediction"
                      />
                    </div>
                    <div className="p-4 rounded-xl bg-[#E8F0E5]/70 border border-[#C6A66B]/45">
                      <RiskMeter
                        probability={simulatedProb}
                        riskTier={simResult?.riskTier || activePrediction.riskTier}
                        label="Hypothetical Simulation"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F3E8D5]/65 border border-[#788B65]/20 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#77766D]">Net Simulated Probability Shift</p>
                      <p className="text-sm text-[#243227] font-medium mt-0.5">
                        {deltaInfo.direction === "improved"
                          ? `Risk reduced by ${deltaInfo.absDiff.toFixed(1)} percentage points`
                          : deltaInfo.direction === "worsened"
                          ? `Risk increased by ${deltaInfo.absDiff.toFixed(1)} percentage points`
                          : "Minimal change from baseline"}
                      </p>
                    </div>
                    <div
                      className={`font-mono tabular-nums text-2xl font-bold ${
                        deltaInfo.diff < 0
                          ? "text-[#4D7755]"
                          : deltaInfo.diff > 0
                          ? "text-[#B4533C]"
                          : "text-[#344638]"
                      }`}
                    >
                      {deltaInfo.diff >= 0 ? "+" : ""}
                      {deltaInfo.diff.toFixed(1)}%
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

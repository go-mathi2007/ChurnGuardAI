import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Database, FileSpreadsheet, Loader2, RotateCcw, Upload } from "lucide-react";
import { api } from "../services/api";
import type { MlStatusResponse } from "../types/churn";
import { TELCO_REQUIRED_COLUMNS, validateCsvHeaderLine } from "../utils/churnLogic";

interface DatasetSetupPanelProps {
  mlStatus: MlStatusResponse | null;
  onTrained: () => Promise<void>;
  compact?: boolean;
}

export const DatasetSetupPanel: React.FC<DatasetSetupPanelProps> = ({
  mlStatus,
  onTrained,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleLoadSample = async () => {
    setError("");
    setSuccessMsg("");
    setLoadingSample(true);
    try {
      await api.loadSampleDataset();
      setSuccessMsg("IBM Telco Customer Churn dataset loaded and Scikit-learn pipeline trained successfully.");
      await onTrained();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample dataset.");
    } finally {
      setLoadingSample(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setSuccessMsg("");

    try {
      const firstChunk = await file.slice(0, 8192).text();
      const firstLine = firstChunk.split(/\r?\n/)[0] || "";
      const check = validateCsvHeaderLine(file.name, firstLine);
      if (!check.valid) {
        setError(check.error || "Invalid CSV format.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
    } catch {
      setError("Could not read the selected CSV file.");
      return;
    }

    setUploading(true);
    try {
      await api.uploadCsvDataset(file);
      setSuccessMsg(`Trained Scikit-learn models on "${file.name}".`);
      await onTrained();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV upload and training failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleReset = async () => {
    setError("");
    setSuccessMsg("");
    setResetting(true);
    try {
      await api.resetWorkspace();
      setSuccessMsg("Workspace cleared. Upload a CSV or load the IBM Telco dataset to train again.");
      await onTrained();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setResetting(false);
    }
  };

  const isBusy = loadingSample || uploading || resetting;

  return (
    <div className={`glass-surface rounded-2xl ${compact ? "p-6" : "p-8"} space-y-6`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#788B65]/20">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9C762B] mb-1.5">
            <Database className="w-3.5 h-3.5 text-[#788B65]" />
            <span>{mlStatus?.modelTrained ? "Active Dataset & Trained Pipeline" : "Setup Required"}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#243227]">
            {mlStatus?.modelTrained
              ? mlStatus.datasetName || "Trained Churn Dataset"
              : "Upload IBM Telco Dataset & Train ML Pipeline"}
          </h2>
          <p className="text-sm text-[#5A6459] mt-1">
            {mlStatus?.modelTrained
              ? `${mlStatus.selectedModel?.name} active · ${mlStatus.datasetSummary?.totalRows.toLocaleString()} records scored · F1 ${mlStatus.selectedModel?.metrics.f1Score}`
              : "No trained model is currently loaded. Upload a valid Telco Customer Churn CSV or initialize the bundled 7,043-record IBM Telco dataset."}
          </p>
        </div>

        {mlStatus?.modelTrained && (
          <button
            type="button"
            disabled={isBusy}
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#C26B51]/40 bg-[#F8EAE4]/60 hover:bg-[#F8EAE4] text-xs font-medium text-[#B4533C] transition-colors cursor-pointer whitespace-nowrap self-start"
          >
            {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            <span>Reset Dataset</span>
          </button>
        )}
      </div>

      {/* Actions Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl bg-[#F3E8D5]/60 border border-[#788B65]/20 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#243227] mb-1">
              <FileSpreadsheet className="w-4 h-4 text-[#788B65]" />
              <span>Bundled IBM Telco Dataset (7,043 Rows)</span>
            </div>
            <p className="text-xs text-[#5A6459] leading-relaxed">
              Automatically preprocesses TotalCharges, runs a stratified 80/20 split, trains Random Forest
              and Logistic Regression, and selects the winner by F1-Score &amp; ROC-AUC.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleLoadSample}
            className="w-full botanical-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg disabled:opacity-60 text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            {loadingSample && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {loadingSample
                ? "Training Scikit-learn Models..."
                : mlStatus?.modelTrained
                ? "Retrain on IBM Telco Dataset"
                : "Load IBM Telco Dataset & Train Pipeline"}
            </span>
          </button>
        </div>

        <div className="p-5 rounded-xl bg-[#E8F0E5]/75 border border-[#788B65]/20 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#243227] mb-1">
              <Upload className="w-4 h-4 text-[#9C762B]" />
              <span>Upload Custom Customer Churn CSV</span>
            </div>
            <p className="text-xs text-[#5A6459] leading-relaxed">
              Validates all 21 required IBM Telco schema columns before fitting a fresh leakage-free
              Scikit-learn pipeline on your uploaded file.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="sr-only"
              id="csv-upload-input"
            />
            <label
              htmlFor="csv-upload-input"
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#788B65]/35 hover:border-[#788B65] bg-[#FFFCF5] hover:bg-[#F3E8D5] text-[#344638] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isBusy ? "opacity-50 pointer-events-none" : ""
              }`}
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-[#788B65]" />}
              <span>{uploading ? "Validating & Training..." : "Select CSV File to Upload"}</span>
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 p-4 rounded-xl bg-[#F8EAE4] border border-[#C26B51]/40 text-sm text-[#9A432F]">
          <AlertCircle className="w-4 h-4 text-[#B4533C] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-[#E6EFE4] border border-[#788B65]/40 text-sm text-[#344638]">
          <CheckCircle2 className="w-4 h-4 text-[#4D7755] shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Required Schema Reference */}
      <div className="pt-2">
        <p className="text-xs font-medium text-[#77766D] mb-2">
          Required CSV Columns (21 IBM Telco Schema Fields)
        </p>
        <p className="font-mono text-[11px] text-[#5A6459] leading-relaxed bg-[#F3E8D5]/55 p-3.5 rounded-lg border border-[#788B65]/20">
          {TELCO_REQUIRED_COLUMNS.join(" · ")}
        </p>
      </div>
    </div>
  );
};

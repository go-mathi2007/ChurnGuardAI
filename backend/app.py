"""
ChurnGuard AI - Python Flask ML Backend API
Handles CSV dataset validation, Scikit-learn model training, predictions,
explainability attributions, analytics aggregations, and customer records.
"""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path
from typing import Any, Dict

import joblib
import pandas as pd
from flask import Flask, jsonify, request

from train_model import (
    ARTIFACTS_DIR,
    BUNDLE_PATH,
    METADATA_PATH,
    REQUIRED_COLUMNS,
    SAMPLE_CSV_PATH,
    SCORED_CSV_PATH,
    explain_single_prediction,
    normalize_input_record,
    train_and_save_pipeline,
    validate_csv_dataframe,
)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024  # 25 MB CSV limit

UPLOAD_DIR = ARTIFACTS_DIR / "uploads"

# In-memory cache cleared on reset or retrain
_cached_bundle: Dict[str, Any] | None = None
_cached_df: pd.DataFrame | None = None


def get_bundle():
    global _cached_bundle
    if _cached_bundle is None and BUNDLE_PATH.exists():
        _cached_bundle = joblib.load(BUNDLE_PATH)
    return _cached_bundle


def get_metadata() -> Dict[str, Any] | None:
    if not METADATA_PATH.exists():
        return None
    with open(METADATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def get_scored_df() -> pd.DataFrame | None:
    global _cached_df
    if _cached_df is None and SCORED_CSV_PATH.exists():
        _cached_df = pd.read_csv(SCORED_CSV_PATH)
    return _cached_df


def clear_cache():
    global _cached_bundle, _cached_df
    _cached_bundle = None
    _cached_df = None


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    return response


@app.route("/api/ml/health", methods=["GET"])
def health():
    return jsonify({"ok": True, "service": "churnguard-python-flask"})


@app.route("/api/ml/status", methods=["GET"])
def status():
    meta = get_metadata()
    sample_exists = SAMPLE_CSV_PATH.exists()
    if meta is None or not BUNDLE_PATH.exists():
        return jsonify({
            "datasetLoaded": False,
            "modelTrained": False,
            "sampleAvailable": sample_exists,
            "requiredColumns": REQUIRED_COLUMNS,
            "engine": "Python Scikit-learn (Flask ML Service)",
            "setupInstructions": [
                "Upload a valid IBM Telco Customer Churn CSV dataset containing all 21 required schema columns, or load the bundled 7,043-record IBM Telco dataset.",
                "The Flask ML pipeline validates columns, handles missing TotalCharges values, performs a stratified 80/20 split, and trains both Logistic Regression and Random Forest classifiers.",
                "Model selection is automated using held-out F1-Score and ROC-AUC before unlocking Dashboard KPIs, Predictions, Explainability, and Analytics.",
            ],
        })
    return jsonify({
        "datasetLoaded": True,
        "modelTrained": True,
        "sampleAvailable": sample_exists,
        "datasetName": meta["datasetName"],
        "trainedAt": meta["trainedAt"],
        "engine": meta["engine"],
        "datasetSummary": meta["datasetSummary"],
        "selectedModel": meta["selectedModel"],
        "requiredColumns": REQUIRED_COLUMNS,
    })


@app.route("/api/ml/load-sample", methods=["POST"])
def load_sample():
    if not SAMPLE_CSV_PATH.exists():
        return jsonify({"error": "Bundled IBM Telco dataset not found on server. Please upload a CSV file."}), 404
    try:
        clear_cache()
        meta = train_and_save_pipeline(SAMPLE_CSV_PATH, source_name="IBM Telco Customer Churn (7,043 records)")
        return jsonify({"ok": True, "status": "trained", "metadata": meta})
    except Exception as exc:
        return jsonify({"error": f"Failed to train pipeline on IBM Telco dataset: {exc}"}), 500


@app.route("/api/ml/upload", methods=["POST"])
def upload_csv():
    if "file" not in request.files:
        return jsonify({"error": "No CSV file uploaded under form field 'file'."}), 400
    file = request.files["file"]
    if not file.filename or not file.filename.lower().endswith(".csv"):
        return jsonify({"error": "Uploaded file must be a .csv file."}), 400

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename).name
    dest_path = UPLOAD_DIR / safe_name
    file.save(dest_path)

    try:
        preview_df = pd.read_csv(dest_path)
    except Exception as exc:
        dest_path.unlink(missing_ok=True)
        return jsonify({"error": f"Could not parse CSV file: {exc}"}), 400

    valid, missing, extra = validate_csv_dataframe(preview_df)
    if not valid:
        dest_path.unlink(missing_ok=True)
        return jsonify({
            "error": "CSV validation failed. Ensure all required IBM Telco columns are present.",
            "missingColumns": missing,
            "unexpectedColumns": extra,
            "requiredColumns": REQUIRED_COLUMNS,
        }), 400

    try:
        clear_cache()
        meta = train_and_save_pipeline(dest_path, source_name=safe_name)
        return jsonify({"ok": True, "status": "trained", "metadata": meta})
    except Exception as exc:
        return jsonify({"error": f"Model training failed on uploaded CSV: {exc}"}), 500


@app.route("/api/ml/reset", methods=["POST"])
def reset_workspace():
    clear_cache()
    if ARTIFACTS_DIR.exists():
        for item in ARTIFACTS_DIR.iterdir():
            if item.is_dir():
                shutil.rmtree(item, ignore_errors=True)
            else:
                item.unlink(missing_ok=True)
    return jsonify({"ok": True, "datasetLoaded": False, "modelTrained": False})


@app.route("/api/ml/dashboard", methods=["GET"])
def dashboard():
    meta = get_metadata()
    df = get_scored_df()
    if meta is None or df is None:
        return jsonify({"error": "Model not trained yet. Upload a CSV dataset or load the IBM Telco dataset first."}), 400

    top_risk = (
        df.sort_values(by=["PredictedProb", "MonthlyCharges"], ascending=[False, False])
        .head(10)
        .copy()
    )
    high_risk_customers = []
    for _, row in top_risk.iterrows():
        high_risk_customers.append({
            "customerID": str(row["customerID"]),
            "gender": str(row["gender"]),
            "SeniorCitizen": str(row["SeniorCitizen"]),
            "Partner": str(row["Partner"]),
            "Dependents": str(row["Dependents"]),
            "tenure": int(row["tenure"]),
            "PhoneService": str(row["PhoneService"]),
            "MultipleLines": str(row["MultipleLines"]),
            "InternetService": str(row["InternetService"]),
            "OnlineSecurity": str(row["OnlineSecurity"]),
            "OnlineBackup": str(row["OnlineBackup"]),
            "DeviceProtection": str(row["DeviceProtection"]),
            "TechSupport": str(row["TechSupport"]),
            "StreamingTV": str(row["StreamingTV"]),
            "StreamingMovies": str(row["StreamingMovies"]),
            "Contract": str(row["Contract"]),
            "PaperlessBilling": str(row["PaperlessBilling"]),
            "PaymentMethod": str(row["PaymentMethod"]),
            "MonthlyCharges": round(float(row["MonthlyCharges"]), 2),
            "TotalCharges": round(float(row["TotalChargesDisplay"]), 2),
            "ActualChurn": str(row["Churn"]),
            "PredictedProb": round(float(row["PredictedProb"]) * 100, 1),
            "RiskTier": str(row["RiskTier"]),
        })

    return jsonify({
        "datasetName": meta["datasetName"],
        "trainedAt": meta["trainedAt"],
        "summary": meta["datasetSummary"],
        "selectedModel": meta["selectedModel"],
        "churnDistribution": [
            {"name": "Retained", "value": meta["datasetSummary"]["retainedCount"], "fill": "#10B981"},
            {"name": "Churned", "value": meta["datasetSummary"]["actualChurnedCount"], "fill": "#F43F5E"},
        ],
        "riskDistribution": meta["analytics"]["riskDistribution"],
        "monthlyTrend": meta["analytics"]["byTenure"],
        "highRiskCustomers": high_risk_customers,
    })


@app.route("/api/ml/analytics", methods=["GET"])
def analytics():
    meta = get_metadata()
    if meta is None:
        return jsonify({"error": "Model not trained yet. Upload a CSV dataset first."}), 400
    return jsonify({
        "datasetName": meta["datasetName"],
        "summary": meta["datasetSummary"],
        "analytics": meta["analytics"],
    })


@app.route("/api/ml/performance", methods=["GET"])
def performance():
    meta = get_metadata()
    if meta is None:
        return jsonify({"error": "Model not trained yet. Upload a CSV dataset first."}), 400
    return jsonify({
        "datasetName": meta["datasetName"],
        "trainedAt": meta["trainedAt"],
        "engine": meta["engine"],
        "datasetSummary": meta["datasetSummary"],
        "selectedModel": meta["selectedModel"],
        "models": meta["models"],
        "globalFeatureImportance": meta["globalFeatureImportance"],
    })


@app.route("/api/ml/segments", methods=["GET"])
def segments():
    meta = get_metadata()
    if meta is None:
        return jsonify({"error": "Model not trained yet. Upload a CSV dataset first."}), 400
    return jsonify({
        "datasetName": meta["datasetName"],
        "segments": meta["segments"],
    })


@app.route("/api/ml/customers", methods=["GET"])
def list_customers():
    df = get_scored_df()
    if df is None:
        return jsonify({"error": "Dataset not loaded yet."}), 400

    search = request.args.get("search", "").strip().lower()
    churn_filter = request.args.get("churn", "All").strip()
    risk_filter = request.args.get("risk", "All").strip()
    contract_filter = request.args.get("contract", "All").strip()
    page = max(1, int(request.args.get("page", 1)))
    limit = min(100, max(5, int(request.args.get("limit", 15))))

    filtered = df.copy()
    if search:
        mask = (
            filtered["customerID"].astype(str).str.lower().str.contains(search, na=False)
            | filtered["Contract"].astype(str).str.lower().str.contains(search, na=False)
            | filtered["InternetService"].astype(str).str.lower().str.contains(search, na=False)
            | filtered["PaymentMethod"].astype(str).str.lower().str.contains(search, na=False)
        )
        filtered = filtered[mask]

    if churn_filter in ("Yes", "No"):
        filtered = filtered[filtered["Churn"] == churn_filter]
    if risk_filter in ("High Risk", "Medium Risk", "Low Risk"):
        filtered = filtered[filtered["RiskTier"] == risk_filter]
    if contract_filter != "All":
        filtered = filtered[filtered["Contract"] == contract_filter]

    filtered = filtered.sort_values(by="PredictedProb", ascending=False)
    total = int(len(filtered))
    total_pages = max(1, (total + limit - 1) // limit)
    page = min(page, total_pages)
    start = (page - 1) * limit
    slice_df = filtered.iloc[start : start + limit]

    records = []
    for _, row in slice_df.iterrows():
        records.append({
            "customerID": str(row["customerID"]),
            "gender": str(row["gender"]),
            "SeniorCitizen": str(row["SeniorCitizen"]),
            "Partner": str(row["Partner"]),
            "Dependents": str(row["Dependents"]),
            "tenure": int(row["tenure"]),
            "PhoneService": str(row["PhoneService"]),
            "MultipleLines": str(row["MultipleLines"]),
            "InternetService": str(row["InternetService"]),
            "OnlineSecurity": str(row["OnlineSecurity"]),
            "OnlineBackup": str(row["OnlineBackup"]),
            "DeviceProtection": str(row["DeviceProtection"]),
            "TechSupport": str(row["TechSupport"]),
            "StreamingTV": str(row["StreamingTV"]),
            "StreamingMovies": str(row["StreamingMovies"]),
            "Contract": str(row["Contract"]),
            "PaperlessBilling": str(row["PaperlessBilling"]),
            "PaymentMethod": str(row["PaymentMethod"]),
            "MonthlyCharges": round(float(row["MonthlyCharges"]), 2),
            "TotalCharges": round(float(row["TotalChargesDisplay"]), 2),
            "ActualChurn": str(row["Churn"]),
            "PredictedProb": round(float(row["PredictedProb"]) * 100, 1),
            "RiskTier": str(row["RiskTier"]),
        })

    return jsonify({
        "total": total,
        "page": page,
        "limit": limit,
        "totalPages": total_pages,
        "customers": records,
    })


@app.route("/api/ml/predict", methods=["POST"])
def predict():
    bundle = get_bundle()
    meta = get_metadata()
    if bundle is None or meta is None:
        return jsonify({
            "error": "Model has not been trained yet. Please upload a valid Telco CSV dataset or load the IBM Telco dataset first."
        }), 400

    payload = request.get_json(silent=True) or {}
    # Validate core numeric bounds
    try:
        tenure_val = float(payload.get("tenure", 0))
        monthly_val = float(payload.get("MonthlyCharges", 0))
        total_val = float(payload.get("TotalCharges", 0))
        if tenure_val < 0 or monthly_val <= 0 or total_val < 0:
            return jsonify({"error": "Tenure (>= 0), MonthlyCharges (> 0), and TotalCharges (>= 0) must be valid non-negative numbers."}), 400
    except (TypeError, ValueError):
        return jsonify({"error": "Numeric fields (tenure, MonthlyCharges, TotalCharges) must be valid numbers."}), 400

    input_df = normalize_input_record(payload)
    best_key = bundle["best_key"]
    pipeline = bundle["best_pipeline"]
    explanation = explain_single_prediction(best_key, pipeline, input_df)

    # Also compute baseline logistic regression prob for comparison
    lr_prob = float(bundle["lr_pipeline"].predict_proba(input_df)[0][1]) * 100
    rf_prob = float(bundle["rf_pipeline"].predict_proba(input_df)[0][1]) * 100

    return jsonify({
        "modelName": meta["selectedModel"]["name"],
        "modelKey": best_key,
        "isHypothetical": bool(payload.get("isHypothetical", False)),
        "predictedProbability": explanation["predictedProbability"],
        "baseProbability": explanation["baseProbability"],
        "riskTier": explanation["riskTier"],
        "predictedLabel": "Churn" if explanation["predictedProbability"] >= 50 else "Retain",
        "modelComparison": {
            "randomForest": round(rf_prob, 2),
            "logisticRegression": round(lr_prob, 2),
        },
        "topDrivers": explanation["topDrivers"],
        "allFactors": explanation["factors"],
        "globalImportance": meta["globalFeatureImportance"][:8],
    })


if __name__ == "__main__":
    port = int(os.environ.get("FLASK_PORT", "5001"))
    app.run(host="127.0.0.1", port=port, debug=False)

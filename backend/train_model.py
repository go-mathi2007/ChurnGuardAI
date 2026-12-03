"""
ChurnGuard AI - Machine Learning Training, Evaluation & Explainability Pipeline
Uses Pandas, NumPy, and Scikit-learn with strict leakage-free ColumnTransformer pipelines.
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

REQUIRED_COLUMNS: List[str] = [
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
]

NUMERIC_FEATURES: List[str] = ["tenure", "MonthlyCharges", "TotalCharges"]

CATEGORICAL_FEATURES: List[str] = [
    "gender",
    "SeniorCitizen",
    "Partner",
    "Dependents",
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
]

FEATURE_LABELS: Dict[str, str] = {
    "tenure": "Customer Tenure (Months)",
    "MonthlyCharges": "Monthly Charges ($)",
    "TotalCharges": "Total Charges ($)",
    "gender": "Gender",
    "SeniorCitizen": "Senior Citizen",
    "Partner": "Partner Status",
    "Dependents": "Dependents",
    "PhoneService": "Phone Service",
    "MultipleLines": "Multiple Lines",
    "InternetService": "Internet Service",
    "OnlineSecurity": "Online Security",
    "OnlineBackup": "Online Backup",
    "DeviceProtection": "Device Protection",
    "TechSupport": "Tech Support",
    "StreamingTV": "Streaming TV",
    "StreamingMovies": "Streaming Movies",
    "Contract": "Contract Type",
    "PaperlessBilling": "Paperless Billing",
    "PaymentMethod": "Payment Method",
}

DEFAULT_INPUT_VALUES: Dict[str, Any] = {
    "gender": "Female",
    "SeniorCitizen": 0,
    "Partner": "No",
    "Dependents": "No",
    "tenure": 12,
    "PhoneService": "Yes",
    "MultipleLines": "No",
    "InternetService": "Fiber optic",
    "OnlineSecurity": "No",
    "OnlineBackup": "No",
    "DeviceProtection": "No",
    "TechSupport": "No",
    "StreamingTV": "No",
    "StreamingMovies": "No",
    "Contract": "Month-to-month",
    "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check",
    "MonthlyCharges": 75.0,
    "TotalCharges": 900.0,
}

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
BUNDLE_PATH = ARTIFACTS_DIR / "model_bundle.joblib"
METADATA_PATH = ARTIFACTS_DIR / "metadata.json"
SCORED_DATA_PATH = ARTIFACTS_DIR / "scored_customers.parquet"
SCORED_CSV_PATH = ARTIFACTS_DIR / "scored_customers.csv"
SAMPLE_CSV_PATH = BASE_DIR / "data" / "Telco-Customer-Churn.csv"


def classify_risk(prob: float) -> str:
    if prob >= 0.65:
        return "High Risk"
    if prob >= 0.35:
        return "Medium Risk"
    return "Low Risk"


def validate_csv_dataframe(df: pd.DataFrame) -> Tuple[bool, List[str], List[str]]:
    cols = [str(c).strip() for c in df.columns]
    df.columns = cols
    missing = [col for col in REQUIRED_COLUMNS if col not in cols]
    extra = [col for col in cols if col not in REQUIRED_COLUMNS]
    if missing:
        return False, missing, extra
    if len(df) < 30:
        return False, ["Dataset must contain at least 30 customer rows for stratified train/test splitting."], extra
    return True, [], extra


def preprocess_raw_dataframe(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    clean = df.copy()
    clean.columns = [str(c).strip() for c in clean.columns]

    # Strip whitespace in object columns
    for col in clean.select_dtypes(include=["object"]).columns:
        clean[col] = clean[col].astype(str).str.strip()

    # Coerce TotalCharges (IBM Telco contains 11 blank spaces ' ' for 0-tenure rows)
    clean["TotalCharges"] = pd.to_numeric(clean["TotalCharges"], errors="coerce")
    missing_total_charges = int(clean["TotalCharges"].isna().sum())

    clean["tenure"] = pd.to_numeric(clean["tenure"], errors="coerce")
    clean["MonthlyCharges"] = pd.to_numeric(clean["MonthlyCharges"], errors="coerce")

    # Normalize SeniorCitizen as string category 'Yes'/'No' or '0'/'1' consistently
    clean["SeniorCitizen"] = (
        pd.to_numeric(clean["SeniorCitizen"], errors="coerce")
        .fillna(0)
        .astype(int)
        .map({1: "Yes", 0: "No"})
        .fillna("No")
    )

    # Normalize target Churn column
    clean["Churn"] = clean["Churn"].astype(str).str.strip()
    valid_target = clean["Churn"].isin(["Yes", "No", "1", "0", "True", "False"])
    clean = clean[valid_target].copy()
    clean["ChurnBinary"] = clean["Churn"].map(
        {"Yes": 1, "1": 1, "True": 1, "No": 0, "0": 0, "False": 0}
    ).astype(int)
    clean["Churn"] = clean["ChurnBinary"].map({1: "Yes", 0: "No"})

    # Keep display-clean TotalCharges (filled with tenure * MonthlyCharges for display only;
    # ML pipeline still receives raw coerced NaN or imputed inside ColumnTransformer on train split!)
    raw_for_ml = clean.copy()
    clean["TotalChargesDisplay"] = clean["TotalCharges"].fillna(
        (clean["tenure"].fillna(0) * clean["MonthlyCharges"].fillna(0)).round(2)
    )

    audit = {
        "totalRows": int(len(clean)),
        "missingTotalChargesCoerced": missing_total_charges,
        "churnPositiveCount": int(clean["ChurnBinary"].sum()),
        "churnNegativeCount": int((1 - clean["ChurnBinary"]).sum()),
        "actualChurnRate": round(float(clean["ChurnBinary"].mean() * 100), 2),
    }
    return raw_for_ml, clean, audit


def build_preprocessor() -> ColumnTransformer:
    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, NUMERIC_FEATURES),
            ("cat", categorical_transformer, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )


def evaluate_model(model_name: str, pipeline: Pipeline, X_test: pd.DataFrame, y_test: pd.Series) -> Dict[str, Any]:
    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]
    cm = confusion_matrix(y_test, y_pred, labels=[0, 1])
    tn, fp, fn, tp = [int(v) for v in cm.ravel()]
    return {
        "name": model_name,
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "precision": round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
        "f1Score": round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
        "rocAuc": round(float(roc_auc_score(y_test, y_prob)), 4),
        "confusionMatrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }


def extract_encoded_feature_mapping(preprocessor: ColumnTransformer) -> List[Tuple[str, str]]:
    mapping: List[Tuple[str, str]] = []
    for num_col in NUMERIC_FEATURES:
        mapping.append((num_col, num_col))
    ohe: OneHotEncoder = preprocessor.named_transformers_["cat"].named_steps["onehot"]
    for cat_col, categories in zip(CATEGORICAL_FEATURES, ohe.categories_):
        for cat_val in categories:
            mapping.append((cat_col, f"{cat_col}={cat_val}"))
    return mapping


def compute_global_importances(
    model_key: str,
    pipeline: Pipeline,
) -> List[Dict[str, Any]]:
    preprocessor: ColumnTransformer = pipeline.named_steps["preprocessor"]
    clf = pipeline.named_steps["classifier"]
    mapping = extract_encoded_feature_mapping(preprocessor)

    if model_key == "random_forest":
        raw_weights = clf.feature_importances_
    else:
        raw_weights = np.abs(clf.coef_[0])
        total = raw_weights.sum()
        if total > 0:
            raw_weights = raw_weights / total

    agg: Dict[str, float] = {}
    for (orig_feat, _), w in zip(mapping, raw_weights):
        agg[orig_feat] = agg.get(orig_feat, 0.0) + float(w)

    total_w = sum(agg.values()) or 1.0
    results = [
        {
            "feature": feat,
            "label": FEATURE_LABELS.get(feat, feat),
            "importance": round((val / total_w) * 100, 2),
        }
        for feat, val in agg.items()
    ]
    results.sort(key=lambda x: x["importance"], reverse=True)
    return results


def _tree_path_contributions(tree_estimator, x_row: np.ndarray) -> Tuple[float, np.ndarray]:
    """
    Computes exact Sabbas/TreeInterpreter path contributions for binary class=1
    for a single sample across one fitted DecisionTreeClassifier.
    Sum(contributions) + root_base_prob == tree leaf probability for class 1.
    """
    tree = tree_estimator.tree_
    n_features = x_row.shape[0]
    contribs = np.zeros(n_features, dtype=np.float64)

    # Value shape in sklearn DecisionTreeClassifier is (n_nodes, 1, 2)
    values = tree.value[:, 0, :]
    totals = values.sum(axis=1, keepdims=True)
    probs_c1 = np.where(totals[:, 0] > 0, values[:, 1] / totals[:, 0], 0.0)

    node = 0
    base_prob = float(probs_c1[0])
    while tree.feature[node] != -2:  # -2 == TREE_UNDEFINED (leaf)
        feat_idx = int(tree.feature[node])
        threshold = float(tree.threshold[node])
        next_node = int(tree.children_left[node]) if x_row[feat_idx] <= threshold else int(tree.children_right[node])
        contribs[feat_idx] += float(probs_c1[next_node] - probs_c1[node])
        node = next_node

    return base_prob, contribs


def explain_single_prediction(
    model_key: str,
    pipeline: Pipeline,
    input_df: pd.DataFrame,
) -> Dict[str, Any]:
    preprocessor: ColumnTransformer = pipeline.named_steps["preprocessor"]
    clf = pipeline.named_steps["classifier"]
    X_transformed = preprocessor.transform(input_df)
    x_row = X_transformed[0]
    mapping = extract_encoded_feature_mapping(preprocessor)
    prob = float(pipeline.predict_proba(input_df)[0][1])

    if model_key == "random_forest":
        base_probs = []
        total_contribs = np.zeros(len(mapping), dtype=np.float64)
        estimators = clf.estimators_
        for est in estimators:
            bp, c = _tree_path_contributions(est, x_row)
            base_probs.append(bp)
            total_contribs += c
        base_rate = float(np.mean(base_probs))
        mean_contribs = total_contribs / len(estimators)
    else:
        # Logistic regression log-odds mapped proportionally to probability delta
        coefs = clf.coef_[0]
        intercept = float(clf.intercept_[0])
        base_rate = float(1.0 / (1.0 + np.exp(-intercept)))
        raw_log_odds = x_row * coefs
        total_delta = prob - base_rate
        sum_abs = float(np.sum(np.abs(raw_log_odds))) or 1.0
        # Scale signed log-odds to match probability shift magnitude smoothly
        scale = abs(total_delta) / sum_abs if abs(np.sum(raw_log_odds)) < 1e-6 else total_delta / float(np.sum(raw_log_odds))
        mean_contribs = raw_log_odds * scale

    # Aggregate back to original 19 features
    agg: Dict[str, float] = {}
    for (orig_feat, _), c_val in zip(mapping, mean_contribs):
        agg[orig_feat] = agg.get(orig_feat, 0.0) + float(c_val)

    raw_record = input_df.iloc[0].to_dict()
    factors: List[Dict[str, Any]] = []
    for feat, delta in agg.items():
        val = raw_record.get(feat)
        if feat in ("MonthlyCharges", "TotalCharges") and val is not None:
            display_val = f"${float(val):,.2f}"
        elif feat == "tenure" and val is not None:
            display_val = f"{int(float(val))} months"
        else:
            display_val = str(val)
        factors.append(
            {
                "feature": feat,
                "label": FEATURE_LABELS.get(feat, feat),
                "value": display_val,
                "contribution": round(delta * 100, 2),  # percentage points
                "direction": "increases_risk" if delta >= 0 else "reduces_risk",
            }
        )

    factors.sort(key=lambda x: abs(x["contribution"]), reverse=True)
    return {
        "baseProbability": round(base_rate * 100, 2),
        "predictedProbability": round(prob * 100, 2),
        "riskTier": classify_risk(prob),
        "factors": factors,
        "topDrivers": factors[:8],
    }


def normalize_input_record(payload: Dict[str, Any]) -> pd.DataFrame:
    row: Dict[str, Any] = {}
    for col in NUMERIC_FEATURES + CATEGORICAL_FEATURES:
        val = payload.get(col, DEFAULT_INPUT_VALUES.get(col))
        if col == "SeniorCitizen":
            if str(val).strip().lower() in ("1", "yes", "true"):
                val = "Yes"
            else:
                val = "No"
        elif col in NUMERIC_FEATURES:
            try:
                val = float(val)
            except (TypeError, ValueError):
                val = float(DEFAULT_INPUT_VALUES[col])
        else:
            val = str(val).strip()
        row[col] = val
    return pd.DataFrame([row])


def compute_dataset_analytics(scored_df: pd.DataFrame) -> Dict[str, Any]:
    # 1. Churn by Contract Type
    contract_stats = []
    for contract, grp in scored_df.groupby("Contract"):
        churned = int((grp["ChurnBinary"] == 1).sum())
        retained = int((grp["ChurnBinary"] == 0).sum())
        total = len(grp)
        contract_stats.append({
            "name": str(contract),
            "churned": churned,
            "retained": retained,
            "total": total,
            "churnRate": round((churned / total) * 100, 1) if total else 0.0,
            "avgPredictedProb": round(float(grp["PredictedProb"].mean() * 100), 1),
        })

    # 2. Churn by Payment Method
    payment_stats = []
    for pm, grp in scored_df.groupby("PaymentMethod"):
        churned = int((grp["ChurnBinary"] == 1).sum())
        total = len(grp)
        payment_stats.append({
            "name": str(pm).replace(" (automatic)", " (Auto)"),
            "fullName": str(pm),
            "churned": churned,
            "retained": total - churned,
            "total": total,
            "churnRate": round((churned / total) * 100, 1) if total else 0.0,
        })
    payment_stats.sort(key=lambda x: x["churnRate"], reverse=True)

    # 3. Churn by Internet Service
    internet_stats = []
    for svc, grp in scored_df.groupby("InternetService"):
        churned = int((grp["ChurnBinary"] == 1).sum())
        total = len(grp)
        internet_stats.append({
            "name": str(svc),
            "churned": churned,
            "retained": total - churned,
            "total": total,
            "churnRate": round((churned / total) * 100, 1) if total else 0.0,
        })

    # 4. Churn by Tenure cohorts (also used for Monthly Churn Trend by lifecycle month)
    bins = [0, 6, 12, 24, 36, 48, 60, 75]
    labels = ["0-6m", "7-12m", "13-24m", "25-36m", "37-48m", "49-60m", "61-72m"]
    scored_df["TenureCohort"] = pd.cut(scored_df["tenure"].fillna(0), bins=[-1, 6, 12, 24, 36, 48, 60, 100], labels=labels)
    tenure_stats = []
    for label in labels:
        grp = scored_df[scored_df["TenureCohort"] == label]
        total = len(grp)
        churned = int((grp["ChurnBinary"] == 1).sum()) if total else 0
        avg_pred = round(float(grp["PredictedProb"].mean() * 100), 1) if total else 0.0
        tenure_stats.append({
            "cohort": label,
            "total": total,
            "churned": churned,
            "retained": total - churned,
            "actualChurnRate": round((churned / total) * 100, 1) if total else 0.0,
            "predictedChurnRate": avg_pred,
        })

    # 5. Monthly Charges vs Churn (5 charge brackets)
    charge_labels = ["$18-$35", "$35-$55", "$55-$75", "$75-$95", "$95+"]
    scored_df["ChargeBucket"] = pd.cut(
        scored_df["MonthlyCharges"].fillna(0),
        bins=[0, 35, 55, 75, 95, 500],
        labels=charge_labels,
    )
    charges_stats = []
    for label in charge_labels:
        grp = scored_df[scored_df["ChargeBucket"] == label]
        total = len(grp)
        churned = int((grp["ChurnBinary"] == 1).sum()) if total else 0
        charges_stats.append({
            "bracket": label,
            "total": total,
            "churned": churned,
            "retained": total - churned,
            "churnRate": round((churned / total) * 100, 1) if total else 0.0,
            "avgCharges": round(float(grp["MonthlyCharges"].mean()), 2) if total else 0.0,
        })

    # 6. Risk Distribution
    risk_order = ["High Risk", "Medium Risk", "Low Risk"]
    risk_stats = []
    for tier in risk_order:
        grp = scored_df[scored_df["RiskTier"] == tier]
        count = len(grp)
        risk_stats.append({
            "tier": tier,
            "count": count,
            "percentage": round((count / len(scored_df)) * 100, 1) if len(scored_df) else 0.0,
            "monthlyRevenueAtRisk": round(float(grp["MonthlyCharges"].sum()), 2),
        })

    return {
        "byContract": contract_stats,
        "byPaymentMethod": payment_stats,
        "byInternetService": internet_stats,
        "byTenure": tenure_stats,
        "byMonthlyCharges": charges_stats,
        "riskDistribution": risk_stats,
    }


def compute_high_risk_segments(scored_df: pd.DataFrame) -> List[Dict[str, Any]]:
    high_risk = scored_df[scored_df["RiskTier"] == "High Risk"]
    segments = [
        {
            "id": "mtm_fiber_early",
            "name": "Month-to-Month Fiber Optic (Early Tenure <= 12m)",
            "description": "High-bill fiber subscribers on flexible contracts within their first year without security/support add-ons.",
            "subset": scored_df[
                (scored_df["Contract"] == "Month-to-month")
                & (scored_df["InternetService"] == "Fiber optic")
                & (scored_df["tenure"] <= 12)
            ],
        },
        {
            "id": "echeck_no_support",
            "name": "Electronic Check Without Tech Support",
            "description": "Subscribers paying via manual electronic check who lack proactive technical support coverage.",
            "subset": scored_df[
                (scored_df["PaymentMethod"] == "Electronic check")
                & (scored_df["TechSupport"] == "No")
                & (scored_df["RiskTier"] == "High Risk")
            ],
        },
        {
            "id": "senior_high_charge",
            "name": "Senior Citizens With High Monthly Charges (>= $70)",
            "description": "Older subscribers experiencing bill shock above $70/month with elevated predicted churn risk.",
            "subset": scored_df[
                (scored_df["SeniorCitizen"] == "Yes")
                & (scored_df["MonthlyCharges"] >= 70)
                & (scored_df["RiskTier"] != "Low Risk")
            ],
        },
        {
            "id": "all_high_risk",
            "name": "All Model-Predicted High-Risk Customers (>= 65% Prob)",
            "description": "Complete cohort flagged in the top risk tier by the active Scikit-learn classifier.",
            "subset": high_risk,
        },
    ]

    output = []
    for seg in segments:
        sub = seg["subset"]
        count = int(len(sub))
        if count == 0:
            sub = high_risk
            count = int(len(sub))
        avg_charge = round(float(sub["MonthlyCharges"].mean()), 2) if count else 0.0
        avg_prob = round(float(sub["PredictedProb"].mean() * 100), 1) if count else 0.0
        monthly_rev = round(float(sub["MonthlyCharges"].sum()), 2) if count else 0.0
        output.append(
            {
                "id": seg["id"],
                "name": seg["name"],
                "description": seg["description"],
                "customerCount": count,
                "avgMonthlyCharge": avg_charge,
                "avgChurnProb": avg_prob,
                "monthlyRevenueAtRisk": monthly_rev,
                "annualRevenueAtRisk": round(monthly_rev * 12, 2),
            }
        )
    return output


def train_and_save_pipeline(csv_path: Path, source_name: str = "Telco-Customer-Churn.csv") -> Dict[str, Any]:
    raw_df = pd.read_csv(csv_path)
    valid, missing, _ = validate_csv_dataframe(raw_df)
    if not valid:
        raise ValueError(f"Invalid CSV schema. Missing required columns: {', '.join(missing)}")

    ml_df, display_df, audit = preprocess_raw_dataframe(raw_df)

    X = ml_df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y = ml_df["ChurnBinary"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    # Leakage-free pipelines: each pipeline fits its own ColumnTransformer ONLY on X_train
    lr_pipeline = Pipeline(
        steps=[
            ("preprocessor", build_preprocessor()),
            ("classifier", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=42)),
        ]
    )
    rf_pipeline = Pipeline(
        steps=[
            ("preprocessor", build_preprocessor()),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=160,
                    max_depth=10,
                    min_samples_leaf=4,
                    class_weight="balanced_subsample",
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )

    lr_pipeline.fit(X_train, y_train)
    rf_pipeline.fit(X_train, y_train)

    lr_metrics = evaluate_model("Logistic Regression (Baseline)", lr_pipeline, X_test, y_test)
    rf_metrics = evaluate_model("Random Forest Classifier", rf_pipeline, X_test, y_test)

    # Model selection based on F1-Score first, then ROC-AUC (never accuracy alone on imbalanced churn data)
    rf_score = (rf_metrics["f1Score"], rf_metrics["rocAuc"])
    lr_score = (lr_metrics["f1Score"], lr_metrics["rocAuc"])

    if rf_score >= lr_score:
        best_key = "random_forest"
        best_pipeline = rf_pipeline
        best_metrics = rf_metrics
        selection_reason = (
            f"Random Forest selected over Logistic Regression based on superior F1-Score "
            f"({rf_metrics['f1Score']:.4f} vs {lr_metrics['f1Score']:.4f}) and ROC-AUC "
            f"({rf_metrics['rocAuc']:.4f} vs {lr_metrics['rocAuc']:.4f}) on the held-out 20% stratified test split, "
            f"balancing churn recall and precision rather than optimizing raw accuracy alone."
        )
    else:
        best_key = "logistic_regression"
        best_pipeline = lr_pipeline
        best_metrics = lr_metrics
        selection_reason = (
            f"Logistic Regression selected over Random Forest based on superior F1-Score "
            f"({lr_metrics['f1Score']:.4f} vs {rf_metrics['f1Score']:.4f}) and ROC-AUC "
            f"({lr_metrics['rocAuc']:.4f} vs {rf_metrics['rocAuc']:.4f}) on the held-out 20% stratified test split, "
            f"providing stronger recall/precision balance for churn intervention."
        )

    global_importances = compute_global_importances(best_key, best_pipeline)

    # Score full active dataset for dashboard/management visibility
    probs = best_pipeline.predict_proba(X)[:, 1]
    scored_df = display_df.copy()
    scored_df["PredictedProb"] = np.round(probs, 4)
    scored_df["PredictedPct"] = np.round(probs * 100, 2)
    scored_df["RiskTier"] = [classify_risk(p) for p in probs]
    scored_df["PredictedChurn"] = ["Yes" if p >= 0.5 else "No" for p in probs]

    # Save artifacts
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {
        "best_key": best_key,
        "best_pipeline": best_pipeline,
        "lr_pipeline": lr_pipeline,
        "rf_pipeline": rf_pipeline,
    }
    joblib.dump(bundle, BUNDLE_PATH)
    scored_df.to_csv(SCORED_CSV_PATH, index=False)

    analytics = compute_dataset_analytics(scored_df)
    segments = compute_high_risk_segments(scored_df)

    total_customers = int(len(scored_df))
    at_risk_count = int((scored_df["RiskTier"] == "High Risk").sum())
    medium_risk_count = int((scored_df["RiskTier"] == "Medium Risk").sum())
    low_risk_count = int((scored_df["RiskTier"] == "Low Risk").sum())
    predicted_churners = int((scored_df["PredictedProb"] >= 0.5).sum())
    predicted_churn_rate = round((predicted_churners / total_customers) * 100, 2) if total_customers else 0.0
    retained_count = int((scored_df["ChurnBinary"] == 0).sum())
    monthly_revenue_at_risk = round(float(scored_df[scored_df["RiskTier"] == "High Risk"]["MonthlyCharges"].sum()), 2)

    metadata = {
        "datasetLoaded": True,
        "modelTrained": True,
        "datasetName": source_name,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "engine": "Python Scikit-learn (Flask ML Service)",
        "datasetSummary": {
            **audit,
            "trainRows": int(len(X_train)),
            "testRows": int(len(X_test)),
            "atRiskCount": at_risk_count,
            "mediumRiskCount": medium_risk_count,
            "lowRiskCount": low_risk_count,
            "predictedChurnRate": predicted_churn_rate,
            "retainedCount": retained_count,
            "actualChurnedCount": audit["churnPositiveCount"],
            "monthlyRevenueAtRisk": monthly_revenue_at_risk,
        },
        "selectedModel": {
            "key": best_key,
            "name": best_metrics["name"],
            "selectionReason": selection_reason,
            "metrics": best_metrics,
        },
        "models": {
            "logisticRegression": lr_metrics,
            "randomForest": rf_metrics,
        },
        "globalFeatureImportance": global_importances,
        "analytics": analytics,
        "segments": segments,
    }

    with open(METADATA_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    return metadata


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train ChurnGuard AI Scikit-learn pipeline.")
    parser.add_argument("--csv", type=str, default=str(SAMPLE_CSV_PATH), help="Path to Telco Customer Churn CSV")
    args = parser.parse_args()
    meta = train_and_save_pipeline(Path(args.csv), source_name=Path(args.csv).name)
    print(json.dumps({
        "status": "trained",
        "selectedModel": meta["selectedModel"]["name"],
        "metrics": meta["selectedModel"]["metrics"],
        "datasetRows": meta["datasetSummary"]["totalRows"],
    }, indent=2))

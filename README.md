# ChurnGuard AI — Smart Customer Churn Prediction & Retention Intelligence System

ChurnGuard AI is an end-to-end Machine Learning and AI retention platform built on the **IBM Telco Customer Churn** dataset. It pairs a **Python Flask + Scikit-learn** ML backend with a **React + Tailwind CSS + Recharts** analytics console and server-side **Gemini AI** strategic reasoning.

## Architecture & Folder Structure

```
├── backend/
│   ├── app.py                   # Python Flask ML API (validation, training, scoring, pagination)
│   ├── train_model.py           # Scikit-learn preprocessing, 80/20 split, RF vs LR evaluation & path attribution
│   ├── requirements.txt         # Python dependencies (Flask, pandas, numpy, scikit-learn, joblib)
│   └── data/
│       └── Telco-Customer-Churn.csv  # Bundled 7,043-row IBM Telco Customer Churn CSV
├── server.ts                    # Node/Express full-stack gateway (spawns Flask + serves Gemini API routes + Vite)
├── src/
│   ├── components/
│   │   ├── LoginView.tsx        # Welcome & Demo Analyst Sign-in
│   │   ├── AppShell.tsx         # Responsive sidebar navigation & top header
│   │   ├── DatasetSetupPanel.tsx# CSV upload with 21-column validation & pipeline training trigger
│   │   ├── DashboardView.tsx    # Portfolio KPIs, Churn Distribution, Tenure Trend, AI Insights, High-Risk Table
│   │   ├── PredictionView.tsx   # 13-field Churn Predictor, Risk Meter & Hypothetical What-If Simulator
│   │   ├── ExplainabilityView.tsx # Exact additive tree-path / log-odds feature attributions + AI narrative
│   │   ├── AssistantView.tsx    # Context-aware Gemini AI Retention Chatbot
│   │   ├── CampaignsView.tsx    # Smart Retention Campaign Generator for high-risk cohorts
│   │   ├── AnalyticsView.tsx    # 6 interactive Recharts dataset exploration charts
│   │   ├── CustomersView.tsx    # Searchable, filterable, paginated subscriber directory + detail modal
│   │   └── PerformanceView.tsx  # Random Forest vs Logistic Regression metrics & Confusion Matrix
│   ├── services/api.ts          # Typed API client
│   ├── types/churn.ts           # TypeScript domain interfaces
│   └── utils/churnLogic.ts      # Pure validation, CSV header check, and What-If math
├── package.json
└── .env.example
```

## Key Features & ML Methodology

1. **Leakage-Free Scikit-learn Pipeline (`backend/train_model.py`)**:
   - Coerces blank `TotalCharges` entries and applies median imputation + `StandardScaler` inside a `ColumnTransformer` fitted **strictly on the 80% stratified training split**.
   - Encodes all categorical fields with `OneHotEncoder(handle_unknown="ignore")`.
   - Trains both a **Logistic Regression (Baseline)** and a **Random Forest Classifier**, evaluates on the held-out 20% test split (Accuracy, Precision, Recall, F1-Score, ROC-AUC, Confusion Matrix), and selects the active model by **F1-Score and ROC-AUC** rather than raw accuracy alone.
2. **Exact Local Explainability (`Explain My Churn`)**:
   - Computes true Sabbas/TreeInterpreter decision-path probability contributions across every tree in the Random Forest (or exact scaled log-odds contributions for Logistic Regression) aggregated back to the 19 customer features.
3. **Hypothetical What-If Simulator**:
   - Allows real-time experimentation with Tenure, Monthly Charges, Contract Type, Payment Method, Online Security, and Tech Support while clearly distinguishing hypothetical projections from actual historical outcomes.
4. **Server-Side Gemini AI Integration (`server.ts`)**:
   - Uses `GEMINI_API_KEY` strictly on the server via `@google/genai` for Business Insights, Natural-Language Churn Explanations, Retention Assistant Chat, and Smart Campaign Generation—with deterministic metrics-based fallbacks if the key is unavailable.

## Setup & Running Locally

### 1. Install Node.js & Python Dependencies
```bash
npm install
pip install -r backend/requirements.txt
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set your Gemini API key:
```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY="your-api-key"
```

### 3. Run the Full-Stack Application
```bash
npm run dev
```
This starts Express + Vite on `http://localhost:3000` and automatically spawns the Python Flask ML service on `127.0.0.1:5001`.

You can also train the ML pipeline standalone from the CLI:
```bash
python3 backend/train_model.py --csv backend/data/Telco-Customer-Churn.csv
```

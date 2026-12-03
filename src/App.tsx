/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { AnalyticsView } from "./components/AnalyticsView";
import { AppShell } from "./components/AppShell";
import { AssistantView } from "./components/AssistantView";
import { CampaignsView } from "./components/CampaignsView";
import { CustomersView } from "./components/CustomersView";
import { DashboardView } from "./components/DashboardView";
import { DatasetSetupPanel } from "./components/DatasetSetupPanel";
import { ExplainabilityView } from "./components/ExplainabilityView";
import { LoginView } from "./components/LoginView";
import { PerformanceView } from "./components/PerformanceView";
import { PredictionView } from "./components/PredictionView";
import { api } from "./services/api";
import type {
  AppPage,
  CustomerRecord,
  MlStatusResponse,
  PredictionInput,
  PredictionResult,
} from "./types/churn";
import { DEFAULT_PREDICTION_INPUT } from "./utils/churnLogic";

export default function App() {
  const autostart =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("autostart") === "1";

  const [user, setUser] = useState<{ name: string; email: string; role: string } | null>(
    autostart
      ? {
          name: "Dr. Elena Vance",
          email: "analyst@churnguard.ai",
          role: "Lead Retention Analyst",
        }
      : null
  );
  const [activePage, setActivePage] = useState<AppPage>("dashboard");
  const [mlStatus, setMlStatus] = useState<MlStatusResponse | null>(null);
  const [datasetModalOpen, setDatasetModalOpen] = useState(false);

  const [activeCustomerInput, setActiveCustomerInput] = useState<PredictionInput>(
    DEFAULT_PREDICTION_INPUT
  );
  const [activePrediction, setActivePrediction] = useState<PredictionResult | null>(null);

  const refreshMlStatus = useCallback(async () => {
    try {
      const status = await api.getMlStatus();
      setMlStatus(status);
      if (!status.modelTrained) {
        setActivePrediction(null);
      }
    } catch {
      setMlStatus({
        datasetLoaded: false,
        modelTrained: false,
        sampleAvailable: true,
        engine: "Python Scikit-learn (Flask ML Service)",
        requiredColumns: [],
      });
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshMlStatus();
    }
  }, [user, refreshMlStatus]);

  const handleSelectCustomerForAction = async (
    customer: CustomerRecord,
    targetPage: AppPage
  ) => {
    const mapped: PredictionInput = {
      customerID: customer.customerID,
      gender: customer.gender,
      SeniorCitizen: customer.SeniorCitizen,
      Partner: customer.Partner,
      Dependents: customer.Dependents,
      tenure: customer.tenure,
      PhoneService: customer.PhoneService,
      MultipleLines: customer.MultipleLines,
      InternetService: customer.InternetService,
      OnlineSecurity: customer.OnlineSecurity,
      OnlineBackup: customer.OnlineBackup,
      DeviceProtection: customer.DeviceProtection,
      TechSupport: customer.TechSupport,
      StreamingTV: customer.StreamingTV,
      StreamingMovies: customer.StreamingMovies,
      Contract: customer.Contract,
      PaperlessBilling: customer.PaperlessBilling,
      PaymentMethod: customer.PaymentMethod,
      MonthlyCharges: customer.MonthlyCharges,
      TotalCharges: customer.TotalCharges,
    };

    setActiveCustomerInput(mapped);
    setActivePage(targetPage);

    if (mlStatus?.modelTrained) {
      try {
        const res = await api.predictChurn(mapped);
        setActivePrediction(res);
      } catch {
        // view handles missing prediction gracefully
      }
    }
  };

  if (!user) {
    return (
      <LoginView
        onLogin={(loggedInUser) => {
          setUser(loggedInUser);
          setActivePage("dashboard");
        }}
      />
    );
  }

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      mlStatus={mlStatus}
      user={user}
      onLogout={() => {
        setUser(null);
        setActivePage("dashboard");
      }}
      onOpenDatasetModal={() => setDatasetModalOpen(true)}
    >
      {activePage === "dashboard" && (
        <DashboardView
          mlStatus={mlStatus}
          onRefreshStatus={refreshMlStatus}
          onSelectCustomerForAction={handleSelectCustomerForAction}
        />
      )}

      {activePage === "predict" && (
        <PredictionView
          mlStatus={mlStatus}
          onRefreshStatus={refreshMlStatus}
          activeCustomerInput={activeCustomerInput}
          onUpdateCustomerInput={setActiveCustomerInput}
          activePrediction={activePrediction}
          onPredictionComplete={(res, inp) => {
            setActivePrediction(res);
            setActiveCustomerInput(inp);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "explain" && (
        <ExplainabilityView
          mlStatus={mlStatus}
          onRefreshStatus={refreshMlStatus}
          activeCustomerInput={activeCustomerInput}
          activePrediction={activePrediction}
          onPredictionComplete={(res, inp) => {
            setActivePrediction(res);
            setActiveCustomerInput(inp);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "assistant" && (
        <AssistantView
          mlStatus={mlStatus}
          activeCustomerInput={activeCustomerInput}
          activePrediction={activePrediction}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "campaigns" && (
        <CampaignsView mlStatus={mlStatus} onRefreshStatus={refreshMlStatus} />
      )}

      {activePage === "analytics" && (
        <AnalyticsView mlStatus={mlStatus} onRefreshStatus={refreshMlStatus} />
      )}

      {activePage === "customers" && (
        <CustomersView
          mlStatus={mlStatus}
          onRefreshStatus={refreshMlStatus}
          onSelectCustomerForAction={handleSelectCustomerForAction}
        />
      )}

      {activePage === "performance" && (
        <PerformanceView mlStatus={mlStatus} onRefreshStatus={refreshMlStatus} />
      )}

      {/* Dataset Upload & Training Modal */}
      {datasetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#344638]/35 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto relative">
            <button
              type="button"
              onClick={() => setDatasetModalOpen(false)}
              aria-label="Close dataset manager"
              className="absolute top-5 right-5 z-10 p-2 rounded-lg text-[#77766D] hover:text-[#344638] hover:bg-[#F3E8D5] cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <DatasetSetupPanel
              mlStatus={mlStatus}
              compact
              onTrained={async () => {
                await refreshMlStatus();
              }}
            />
          </div>
        </div>
      )}
    </AppShell>
  );
}

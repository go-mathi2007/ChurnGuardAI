import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  Database,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ShieldCheck,
  Sliders,
  Users,
  X,
} from "lucide-react";
import type { AppPage, MlStatusResponse } from "../types/churn";

interface AppShellProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  mlStatus: MlStatusResponse | null;
  user: { name: string; email: string; role: string };
  onLogout: () => void;
  onOpenDatasetModal: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "predict", label: "Churn Prediction", icon: Sliders },
  { id: "explain", label: "Explainable AI", icon: GitBranch },
  { id: "assistant", label: "AI Assistant", icon: Bot },
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "customers", label: "Customers", icon: Users },
  { id: "performance", label: "Model Metrics", icon: Activity },
];

const PAGE_TITLES: Record<AppPage, { title: string; subtitle: string }> = {
  login: { title: "Welcome", subtitle: "Sign in to ChurnGuard AI" },
  dashboard: {
    title: "Executive Overview",
    subtitle: "Portfolio churn exposure, cohort trends, and high-risk accounts",
  },
  predict: {
    title: "Churn Prediction & What-If Simulator",
    subtitle: "Score individual customers and test retention interventions in real time",
  },
  explain: {
    title: "Explainable AI Attribution",
    subtitle: "Exact model feature contributions driving customer risk",
  },
  assistant: {
    title: "AI Retention Assistant",
    subtitle: "Gemini-powered retention strategy grounded in model predictions",
  },
  campaigns: {
    title: "Smart Campaign Generator",
    subtitle: "High-risk segment targeting and personalized retention messaging",
  },
  analytics: {
    title: "Customer Analytics",
    subtitle: "Contract, payment, service, tenure, and charge distributions",
  },
  customers: {
    title: "Customer Management",
    subtitle: "Search, filter, inspect, and score individual subscriber records",
  },
  performance: {
    title: "Model Performance & Validation",
    subtitle: "Random Forest vs. Logistic Regression evaluation on held-out test split",
  },
};

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  mlStatus,
  user,
  onLogout,
  onOpenDatasetModal,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);

  const pageInfo = PAGE_TITLES[activePage];

  const handleNavClick = (id: AppPage) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 py-2 mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#9CAF88] to-[#788B65] flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-4 h-4 text-[#FFFCF5]" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-[#243227] whitespace-nowrap">
              ChurnGuard AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#77766D] hover:text-[#344638] hover:bg-[#E8DEC8]"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#FFFCF5] text-[#243227] border border-[#C6A66B]/45 shadow-sm"
                    : "text-[#344638]/85 hover:text-[#243227] hover:bg-[#EAE0CC]/70 border border-transparent"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-[#788B65]" : "text-[#344638]/75"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-[#788B65]/20 space-y-3">
        <div className="px-2">
          <p className="text-xs font-medium text-[#77766D] mb-1">Active ML Pipeline</p>
          {mlStatus?.modelTrained ? (
            <div className="text-xs leading-snug">
              <p className="text-[#344638] font-semibold">{mlStatus.selectedModel?.name}</p>
              <p className="font-mono tabular-nums text-[11px] text-[#77766D]">
                {mlStatus.datasetSummary?.totalRows.toLocaleString()} records scored
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#77766D]">Not trained yet</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#FFFCF5]/80 border border-[#788B65]/20">
          <div className="flex items-center gap-2.5 min-w-0">
            {!avatarErr ? (
              <img
                src="/src/assets/images/botanical_analyst_avatar_1796296684087.jpg"
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarErr(true)}
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#C6A66B]/40"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#9CAF88]/30 text-[#344638] flex items-center justify-center text-xs font-bold shrink-0">
                EV
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#344638] truncate">{user.name}</p>
              <p className="text-[11px] text-[#77766D] truncate">{user.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-md text-[#77766D] hover:text-[#B4533C] hover:bg-[#F3E8D5] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen app-canvas flex text-[#344638]">
      {/* Desktop Warm Sandal Beige Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#788B65]/20 bg-[#F3E8D5] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#344638]/35 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#F3E8D5] border-r border-[#788B65]/25 h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-[#788B65]/18 bg-[#E8F0E5]/88 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#344638] hover:bg-[#F3E8D5] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#243227] truncate">
                {pageInfo.title}
              </h1>
              <p className="hidden sm:block text-xs text-[#77766D] truncate">
                {pageInfo.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenDatasetModal}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#788B65]/30 bg-[#FFFCF5] hover:bg-[#F3E8D5] text-xs sm:text-sm font-medium text-[#344638] transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Database className="w-4 h-4 text-[#788B65] shrink-0" />
              <span>{mlStatus?.modelTrained ? "Dataset & Model" : "Upload CSV / Train"}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

import React, { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";

interface LoginViewProps {
  onLogin: (user: { name: string; email: string; role: string }) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin }) => {
  const [email, setEmail] = useState("analyst@churnguard.ai");
  const [password, setPassword] = useState("demo-workspace-2026");
  const [error, setError] = useState("");
  const [imgError, setImgError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password.trim() || password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    setError("");
    onLogin({
      name: "Dr. Elena Vance",
      email: email.trim(),
      role: "Lead Retention Analyst",
    });
  };

  const handleDemoLogin = () => {
    onLogin({
      name: "Dr. Elena Vance",
      email: "analyst@churnguard.ai",
      role: "Lead Retention Analyst",
    });
  };

  return (
    <div className="min-h-screen app-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Auth & Overview Panel */}
        <div className="lg:col-span-6 glass-surface rounded-2xl p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#9CAF88] to-[#788B65] flex items-center justify-center shadow-sm">
                <ShieldCheck className="w-5 h-5 text-[#FFFCF5]" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight text-[#344638]">
                ChurnGuard AI
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#243227] leading-tight text-balance mb-4">
              Predictive Churn &amp; Retention Intelligence
            </h1>
            <p className="text-[#5A6459] text-base leading-relaxed mb-6">
              Train real Scikit-learn classification pipelines on the IBM Telco dataset, inspect
              exact feature attributions, simulate what-if interventions, and generate Gemini-backed
              retention playbooks.
            </p>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#77766D] pb-6 mb-6 border-b border-[#788B65]/20">
              <span>Python Flask + Scikit-learn</span>
              <span aria-hidden="true">·</span>
              <span>Random Forest &amp; Logistic Regression</span>
              <span aria-hidden="true">·</span>
              <span>Gemini AI Strategist</span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-[#344638] mb-1.5">
                  Analyst Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3E8D5]/45 border border-[#788B65]/30 text-[#344638] text-sm focus:outline-none focus:border-[#788B65] focus:ring-1 focus:ring-[#9CAF88]"
                  placeholder="analyst@churnguard.ai"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-[#344638] mb-1.5">
                  Workspace Passcode
                </label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F3E8D5]/45 border border-[#788B65]/30 text-[#344638] text-sm focus:outline-none focus:border-[#788B65] focus:ring-1 focus:ring-[#9CAF88]"
                  placeholder="Enter passcode"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-[#B4533C]">
                  {error}
                </p>
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  type="submit"
                  className="flex-1 botanical-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm cursor-pointer whitespace-nowrap"
                >
                  <span>Sign In to Console</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="px-4 py-2.5 rounded-lg border border-[#788B65]/35 hover:border-[#788B65] bg-[#F3E8D5]/60 hover:bg-[#F3E8D5] text-[#344638] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Quick Demo Access
                </button>
              </div>
            </form>
          </div>

          <p className="mt-6 text-xs text-[#77766D]">
            Demo workspace credentials are pre-filled for project evaluation.
          </p>
        </div>

        {/* Right Visual Panel */}
        <div className="lg:col-span-6 glass-surface rounded-2xl overflow-hidden relative min-h-[340px] flex flex-col justify-end">
          {!imgError ? (
            <img
              src="/src/assets/images/botanical_churn_visual_1796296684280.jpg"
              alt="Frosted sage green glass panels on sandal beige travertine stone with muted gold geometric accents"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#E8F0E5] via-[#F3E8D5] to-[#D9E2D4]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#243227]/85 via-[#344638]/35 to-transparent" />

          <div className="relative z-10 p-8 sm:p-10">
            <p className="text-xs font-medium text-[#E8D5B0] tracking-wide mb-2">
              End-to-End Retention Architecture
            </p>
            <h2 className="font-display text-2xl font-bold text-[#FFFCF5] mb-4 text-balance">
              From raw CSV telemetry to explainable retention actions
            </h2>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#FFFCF5]/25 text-sm">
              <div>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#FFFCF5]">21 Columns</p>
                <p className="text-xs text-[#E8F0E5]">Validated IBM Telco schema</p>
              </div>
              <div>
                <p className="font-mono tabular-nums text-lg font-semibold text-[#FFFCF5]">F1 + ROC-AUC</p>
                <p className="text-xs text-[#E8F0E5]">Leakage-free model selection</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

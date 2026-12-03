import React, { useEffect, useState } from "react";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Eye,
  GitBranch,
  Search,
  Sliders,
  X,
} from "lucide-react";
import { api } from "../services/api";
import type { AppPage, CustomerRecord, MlStatusResponse } from "../types/churn";
import { formatCurrency, getRiskStyles } from "../utils/churnLogic";
import { DatasetSetupPanel } from "./DatasetSetupPanel";

interface CustomersViewProps {
  mlStatus: MlStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  onSelectCustomerForAction: (customer: CustomerRecord, targetPage: AppPage) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  mlStatus,
  onRefreshStatus,
  onSelectCustomerForAction,
}) => {
  const [search, setSearch] = useState("");
  const [churnFilter, setChurnFilter] = useState("All");
  const [riskFilter, setRiskFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);

  useEffect(() => {
    if (!mlStatus?.modelTrained) return;
    let cancelled = false;
    setLoading(true);
    api
      .getCustomers({
        search,
        churn: churnFilter,
        risk: riskFilter,
        page,
        limit: 12,
      })
      .then((res) => {
        if (!cancelled) {
          setCustomers(res.customers);
          setTotal(res.total);
          setTotalPages(res.totalPages);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mlStatus?.modelTrained, mlStatus?.trainedAt, search, churnFilter, riskFilter, page]);

  if (!mlStatus?.modelTrained) {
    return <DatasetSetupPanel mlStatus={mlStatus} onTrained={onRefreshStatus} />;
  }

  return (
    <div className="space-y-5">
      {/* Search & Filters Bar */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#77766D] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <label htmlFor="customer-search" className="sr-only">
            Search customers
          </label>
          <input
            id="customer-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, contract, internet, or payment..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F3E8D5]/45 border border-[#788B65]/25 text-sm text-[#243227] placeholder-[#77766D] focus:outline-none focus:border-[#788B65]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3E8D5] border border-[#788B65]/20">
            {["All", "Yes", "No"].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setChurnFilter(val);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  churnFilter === val
                    ? "botanical-btn"
                    : "text-[#5A6459] hover:text-[#243227]"
                }`}
              >
                {val === "All" ? "All Status" : val === "Yes" ? "Churned" : "Retained"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3E8D5] border border-[#788B65]/20">
            {["All", "High Risk", "Medium Risk", "Low Risk"].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setRiskFilter(tier);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  riskFilter === tier
                    ? "botanical-btn"
                    : "text-[#5A6459] hover:text-[#243227]"
                }`}
              >
                {tier === "All" ? "All Risk" : tier}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="glass-surface rounded-2xl p-5">
        <div className="flex items-center justify-between text-xs text-[#77766D] mb-3">
          <span className="font-mono tabular-nums">
            Showing {customers.length} of {total.toLocaleString()} matching records
          </span>
          <span className="font-mono tabular-nums">
            Page {page} of {totalPages}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#788B65]/20 text-xs text-[#77766D]">
                <th className="py-3 pr-4 font-medium">Customer ID</th>
                <th className="py-3 pr-4 font-medium">Contract</th>
                <th className="py-3 pr-4 font-medium">Internet</th>
                <th className="py-3 pr-4 font-medium text-right">Tenure</th>
                <th className="py-3 pr-4 font-medium text-right">Monthly</th>
                <th className="py-3 pr-4 font-medium">Actual</th>
                <th className="py-3 pr-4 font-medium text-right">Pred Prob</th>
                <th className="py-3 pr-4 font-medium">Risk Tier</th>
                <th className="py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#788B65]/12">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#77766D]">
                    Loading customer records...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#77766D]">
                    No customers match the active search and filters.
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const rs = getRiskStyles(c.RiskTier);
                  return (
                    <tr key={c.customerID} className="hover:bg-[#F3E8D5]/45 transition-colors">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#243227] whitespace-nowrap">
                        {c.customerID}
                      </td>
                      <td className="py-3 pr-4 text-[#344638] whitespace-nowrap">{c.Contract}</td>
                      <td className="py-3 pr-4 text-[#344638] whitespace-nowrap">
                        {c.InternetService}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#344638]">
                        {c.tenure}m
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#344638]">
                        {formatCurrency(c.MonthlyCharges)}
                      </td>
                      <td
                        className={`py-3 pr-4 text-xs font-semibold ${
                          c.ActualChurn === "Yes" ? "text-[#B4533C]" : "text-[#4D7755]"
                        }`}
                      >
                        {c.ActualChurn === "Yes" ? "Churned" : "Retained"}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums font-semibold text-[#243227]">
                        {c.PredictedProb.toFixed(1)}%
                      </td>
                      <td className={`py-3 pr-4 text-xs font-semibold whitespace-nowrap ${rs.textClass}`}>
                        {c.RiskTier}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomer(c)}
                            aria-label={`Inspect ${c.customerID}`}
                            className="p-1.5 rounded-lg text-[#5A6459] hover:text-[#243227] hover:bg-[#F3E8D5] cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectCustomerForAction(c, "predict")}
                            className="text-xs font-semibold text-[#788B65] hover:text-[#344638] cursor-pointer"
                          >
                            Predict
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="pt-4 mt-2 border-t border-[#788B65]/20 flex items-center justify-between">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#788B65]/25 bg-[#FFFCF5] hover:bg-[#F3E8D5] disabled:opacity-40 text-xs font-medium text-[#344638] cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#788B65]/25 bg-[#FFFCF5] hover:bg-[#F3E8D5] disabled:opacity-40 text-xs font-medium text-[#344638] cursor-pointer transition-colors"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Customer Detail Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#344638]/35 backdrop-blur-sm">
          <div className="w-full max-w-2xl glass-surface rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-[#788B65]/20">
              <div>
                <p className="font-mono text-xs font-semibold text-[#788B65]">
                  {selectedCustomer.customerID}
                </p>
                <h3 className="font-display text-xl font-bold text-[#243227] mt-0.5">
                  Subscriber Profile &amp; Risk Summary
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="p-1.5 rounded-lg text-[#5A6459] hover:text-[#243227] hover:bg-[#F3E8D5] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-[#77766D]">Predicted Churn Prob</p>
                <p className={`font-mono tabular-nums text-lg font-bold ${getRiskStyles(selectedCustomer.RiskTier).textClass}`}>
                  {selectedCustomer.PredictedProb.toFixed(1)}% ({selectedCustomer.RiskTier})
                </p>
              </div>
              <div>
                <p className="text-[#77766D]">Actual Outcome</p>
                <p className="text-sm font-semibold text-[#243227]">
                  {selectedCustomer.ActualChurn === "Yes" ? "Churned" : "Retained"}
                </p>
              </div>
              <div>
                <p className="text-[#77766D]">Tenure</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#243227]">
                  {selectedCustomer.tenure} months
                </p>
              </div>
              <div>
                <p className="text-[#77766D]">Contract</p>
                <p className="text-[#344638] font-medium">{selectedCustomer.Contract}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Payment Method</p>
                <p className="text-[#344638] font-medium">{selectedCustomer.PaymentMethod}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Internet Service</p>
                <p className="text-[#344638] font-medium">{selectedCustomer.InternetService}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Online Security</p>
                <p className="text-[#344638] font-medium">{selectedCustomer.OnlineSecurity}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Tech Support</p>
                <p className="text-[#344638] font-medium">{selectedCustomer.TechSupport}</p>
              </div>
              <div>
                <p className="text-[#77766D]">Monthly / Total Charges</p>
                <p className="font-mono tabular-nums text-[#344638] font-medium">
                  {formatCurrency(selectedCustomer.MonthlyCharges)} / {formatCurrency(selectedCustomer.TotalCharges)}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-[#788B65]/20 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  const c = selectedCustomer;
                  setSelectedCustomer(null);
                  onSelectCustomerForAction(c, "predict");
                }}
                className="botanical-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Predict &amp; Simulate What-If</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const c = selectedCustomer;
                  setSelectedCustomer(null);
                  onSelectCustomerForAction(c, "explain");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3E8D5]/60 hover:bg-[#F3E8D5] border border-[#788B65]/25 text-[#344638] text-xs font-medium cursor-pointer transition-colors"
              >
                <GitBranch className="w-3.5 h-3.5 text-[#788B65]" />
                <span>Explain Risk Drivers</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const c = selectedCustomer;
                  setSelectedCustomer(null);
                  onSelectCustomerForAction(c, "assistant");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3E8D5]/60 hover:bg-[#F3E8D5] border border-[#788B65]/25 text-[#344638] text-xs font-medium cursor-pointer transition-colors"
              >
                <Bot className="w-3.5 h-3.5 text-[#9C762B]" />
                <span>Open in AI Assistant</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

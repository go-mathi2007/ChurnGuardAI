import React from "react";
import type { RiskTier } from "../types/churn";
import { getRiskStyles } from "../utils/churnLogic";

interface RiskMeterProps {
  probability: number;
  riskTier: RiskTier;
  label?: string;
}

export const RiskMeter: React.FC<RiskMeterProps> = ({ probability, riskTier, label }) => {
  const clamped = Math.max(0, Math.min(100, probability));
  const radius = 84;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const styles = getRiskStyles(riskTier);

  const angleDeg = -90 + (clamped / 100) * 180;

  return (
    <div className="flex flex-col items-center">
      {label && <p className="text-xs font-medium text-[#77766D] mb-2">{label}</p>}

      <div className="relative w-56 h-32 flex items-end justify-center">
        <svg viewBox="0 0 200 112" className="w-full h-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="riskArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6B8E6E" />
              <stop offset="50%" stopColor="#C6A66B" />
              <stop offset="100%" stopColor="#C26B51" />
            </linearGradient>
          </defs>

          {/* Background track */}
          <path
            d="M 16 100 A 84 84 0 0 1 184 100"
            fill="none"
            stroke="rgba(120, 139, 101, 0.2)"
            strokeWidth="14"
            strokeLinecap="round"
          />

          {/* Animated active arc */}
          <path
            d="M 16 100 A 84 84 0 0 1 184 100"
            fill="none"
            stroke="url(#riskArcGrad)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          />

          {/* Needle pivot */}
          <g
            transform={`translate(100, 100) rotate(${angleDeg})`}
            style={{ transition: "transform 600ms cubic-bezier(0.16, 1, 0.3, 1)" }}
          >
            <line x1="0" y1="0" x2="0" y2="-66" stroke="#344638" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="0" cy="0" r="5" fill="#C6A66B" stroke="#FFFCF5" strokeWidth="2" />
          </g>
        </svg>
      </div>

      <div className="text-center -mt-1">
        <div className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-[#243227]">
          {clamped.toFixed(1)}%
        </div>
        <div className={`mt-1 text-sm font-semibold ${styles.textClass}`}>
          {riskTier}
        </div>
      </div>
    </div>
  );
};

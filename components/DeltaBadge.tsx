"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatPct } from "@/lib/formatters";

interface DeltaBadgeProps {
  value: number | null | undefined;
  suffix?: string;
  size?: "sm" | "xs";
}

export function DeltaBadge({ value, suffix, size = "xs" }: DeltaBadgeProps) {
  const isInvalid = value === null || value === undefined || Number.isNaN(value);
  const isZero = !isInvalid && Math.abs(value) < 0.05;
  const isPositive = !isInvalid && !isZero && value > 0;

  const textSize = size === "sm" ? "text-xs px-2 py-0.5" : "text-[11px] px-1.5 py-0.5";

  if (isInvalid || isZero) {
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full bg-zinc-100 font-semibold tabular-nums text-zinc-600 dark:bg-slate-800 dark:text-slate-400 ${textSize}`}
      >
        <Minus className="h-3 w-3 shrink-0" />
        <span>{isInvalid ? "N/A" : "0.0%"}</span>
        {suffix && <span className="font-normal opacity-80">{suffix}</span>}
      </span>
    );
  }

  if (isPositive) {
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full bg-[#10B981]/10 font-semibold tabular-nums text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399] ${textSize}`}
      >
        <ArrowUpRight className="h-3 w-3 shrink-0" />
        <span>{formatPct(value)}</span>
        {suffix && <span className="font-normal opacity-80">{suffix}</span>}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full bg-[#EF4444]/10 font-semibold tabular-nums text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171] ${textSize}`}
    >
      <ArrowDownRight className="h-3 w-3 shrink-0" />
      <span>{formatPct(value)}</span>
      {suffix && <span className="font-normal opacity-80">{suffix}</span>}
    </span>
  );
}

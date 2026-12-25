"use client";

import React, { useMemo } from "react";
import {
  Activity,
  IndianRupee,
  MapPin,
  Package,
  PieChart,
  Tag,
} from "lucide-react";
import { useDashboard } from "@/context/DashboardProvider";
import {
  calcPctChange,
  formatINR,
  formatNumber,
  formatPct,
} from "@/lib/formatters";
import { DeltaBadge } from "./DeltaBadge";

export function KpiGrid() {
  const {
    filteredDaily,
    previousDaily,
    filteredCity,
    filteredSkus,
    allDailyForSelection,
    metadata,
    loading,
  } = useDashboard();

  const metrics = useMemo(() => {
    const totalGmv = filteredDaily.reduce((sum, r) => sum + r.gmv, 0);
    const totalQty = filteredDaily.reduce((sum, r) => sum + r.qty_sold, 0);
    const prevGmv = previousDaily.reduce((sum, r) => sum + r.gmv, 0);
    const prevQty = previousDaily.reduce((sum, r) => sum + r.qty_sold, 0);

    const wowGmvFromSkus = (() => {
      const g7 = filteredSkus.reduce((s, r) => s + r.gmv_7d, 0);
      const gp7 = filteredSkus.reduce((s, r) => s + r.gmv_prev_7d, 0);
      return gp7 > 0 ? calcPctChange(g7, gp7) : calcPctChange(totalGmv, prevGmv);
    })();

    const wowQtyFromSkus = (() => {
      const q7 = filteredSkus.reduce((s, r) => s + r.qty_7d, 0);
      const qp7 = filteredSkus.reduce((s, r) => s + r.qty_prev_7d, 0);
      return qp7 > 0 ? calcPctChange(q7, qp7) : calcPctChange(totalQty, prevQty);
    })();

    // MTD vs LMTD %
    const mtdVsLmtdPct = (() => {
      const mtd = filteredSkus.reduce((s, r) => s + r.gmv_mtd, 0);
      const lmtd = filteredSkus.reduce((s, r) => s + r.gmv_lmtd, 0);
      if (lmtd > 0) return calcPctChange(mtd, lmtd);

      if (!metadata?.max_date) return null;
      const anchor = new Date(`${metadata.max_date}T00:00:00Z`);
      const y = anchor.getUTCFullYear();
      const m = anchor.getUTCMonth();
      const day = anchor.getUTCDate();
      const mtdStart = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      const prevEnd = new Date(Date.UTC(y, m, 0));
      const lmtdStart = new Date(Date.UTC(prevEnd.getUTCFullYear(), prevEnd.getUTCMonth(), 1))
        .toISOString()
        .slice(0, 10);
      const lmtdEnd = new Date(
        Date.UTC(prevEnd.getUTCFullYear(), prevEnd.getUTCMonth(), Math.min(day, prevEnd.getUTCDate()))
      )
        .toISOString()
        .slice(0, 10);

      let mtdSum = 0;
      let lmtdSum = 0;
      for (const r of allDailyForSelection) {
        if (r.order_date >= mtdStart && r.order_date <= metadata.max_date) mtdSum += r.gmv;
        if (r.order_date >= lmtdStart && r.order_date <= lmtdEnd) lmtdSum += r.gmv;
      }
      return calcPctChange(mtdSum, lmtdSum);
    })();

    const asp = totalQty > 0 ? totalGmv / totalQty : 0;
    const prevAsp = prevQty > 0 ? prevGmv / prevQty : 0;
    const aspDelta = calcPctChange(asp, prevAsp);

    // Momentum Ratio (7D vs 30D DRR)
    const drr7d = filteredSkus.reduce((s, r) => s + r.drr_7d, 0);
    const drr30d = filteredSkus.reduce((s, r) => s + r.drr_30d, 0);
    const momentumRatio = drr30d > 0 ? drr7d / drr30d : null;

    // Active Reach
    const activeCitiesSet = new Set<string>();
    for (const r of filteredCity) {
      if (r.city_name && r.city_name !== "Pan-India / N/A" && (r.qty_sold > 0 || r.gmv > 0)) {
        activeCitiesSet.add(r.city_name);
      }
    }
    const activeSkusSet = new Set<string>();
    for (const r of filteredSkus) {
      if (r.qty_30d > 0 || r.gmv_30d > 0 || r.qty_7d > 0) {
        activeSkusSet.add(r.sku_name);
      }
    }

    // 80/20 Concentration Risk: Top 5 SKUs % of GMV & Top 5 Cities % of GMV
    const skuTotals = new Map<string, number>();
    for (const r of filteredSkus) {
      skuTotals.set(r.sku_name, (skuTotals.get(r.sku_name) ?? 0) + r.gmv_30d);
    }
    const sortedSkuGmv = Array.from(skuTotals.values()).sort((a, b) => b - a);
    const totalSkuGmv = sortedSkuGmv.reduce((s, v) => s + v, 0);
    const top5SkuGmv = sortedSkuGmv.slice(0, 5).reduce((s, v) => s + v, 0);
    const top5SkuShare = totalSkuGmv > 0 ? (top5SkuGmv / totalSkuGmv) * 100 : null;

    const cityTotals = new Map<string, number>();
    for (const r of filteredCity) {
      if (r.city_name && r.city_name !== "Pan-India / N/A") {
        cityTotals.set(r.city_name, (cityTotals.get(r.city_name) ?? 0) + r.gmv);
      }
    }
    const sortedCityGmv = Array.from(cityTotals.values()).sort((a, b) => b - a);
    const totalCityGmv = sortedCityGmv.reduce((s, v) => s + v, 0);
    const top5CityGmv = sortedCityGmv.slice(0, 5).reduce((s, v) => s + v, 0);
    const top5CityShare = totalCityGmv > 0 ? (top5CityGmv / totalCityGmv) * 100 : null;

    return {
      totalGmv,
      totalQty,
      wowGmv: wowGmvFromSkus,
      wowQty: wowQtyFromSkus,
      mtdVsLmtdPct,
      asp,
      aspDelta,
      momentumRatio,
      activeCities: activeCitiesSet.size,
      activeSkus: activeSkusSet.size,
      top5SkuShare,
      top5CityShare,
    };
  }, [filteredDaily, previousDaily, filteredCity, filteredSkus, allDailyForSelection, metadata]);

  const momentumStatus = (() => {
    const r = metrics.momentumRatio;
    if (r === null) {
      return {
        label: "N/A",
        cls: "bg-zinc-100 text-zinc-600 dark:bg-slate-800 dark:text-slate-400",
      };
    }
    if (r > 1.1) {
      return {
        label: "Accelerating",
        cls: "bg-[#10B981]/10 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]",
      };
    }
    if (r >= 0.85) {
      return {
        label: "Stable",
        cls: "bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-[#F59E0B]",
      };
    }
    return {
      label: "Slowing",
      cls: "bg-[#EF4444]/10 text-[#DC2626] dark:bg-[#EF4444]/20 dark:text-[#F87171]",
    };
  })();

  const cardBase =
    "flex flex-col justify-between rounded-2xl border border-[#F3E8D2] bg-[#FFFFFF] p-4 shadow-sm transition hover:border-amber-300 dark:border-[#334155] dark:bg-[#1E293B] dark:hover:border-amber-500/40";

  if (loading) {
    return (
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl border border-[#F3E8D2] bg-[#FFFFFF] p-4 dark:border-[#334155] dark:bg-[#1E293B]"
          />
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Key Performance Indicators"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
    >
      {/* 1. Total GMV */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Total GMV
          </span>
          <IndianRupee className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {formatINR(metrics.totalGmv)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <DeltaBadge value={metrics.wowGmv} suffix="WoW" />
          </div>
          <p className="mt-1 text-[10px] font-medium tabular-nums text-zinc-500 dark:text-slate-400">
            MTD vs LMTD: {formatPct(metrics.mtdVsLmtdPct)}
          </p>
        </div>
      </div>

      {/* 2. Total Units Sold */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Units Sold
          </span>
          <Package className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {formatNumber(metrics.totalQty)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <DeltaBadge value={metrics.wowQty} suffix="WoW" />
          </div>
          <p className="mt-1 text-[10px] font-medium text-zinc-500 dark:text-slate-400">
            Selected period volume
          </p>
        </div>
      </div>

      {/* 3. ASP */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Avg Selling Price
          </span>
          <Tag className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {formatINR(metrics.asp)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <DeltaBadge value={metrics.aspDelta} suffix="PoP" />
          </div>
          <p className="mt-1 text-[10px] font-medium text-zinc-500 dark:text-slate-400">
            GMV / Units Sold
          </p>
        </div>
      </div>

      {/* 4. Momentum Ratio */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Momentum (7D/30D)
          </span>
          <Activity className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {metrics.momentumRatio !== null
              ? `${metrics.momentumRatio.toFixed(2)}x`
              : "N/A"}
          </p>
          <div className="mt-1.5">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${momentumStatus.cls}`}
            >
              {momentumStatus.label}
            </span>
          </div>
          <p className="mt-1 text-[10px] font-medium text-zinc-500 dark:text-slate-400">
            7D DRR vs 30D DRR
          </p>
        </div>
      </div>

      {/* 5. Active Reach */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Active Reach
          </span>
          <MapPin className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {metrics.activeCities}{" "}
            <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
              Cities
            </span>
          </p>
          <p className="mt-1.5 text-xs font-semibold tabular-nums text-[#B45309] dark:text-[#F59E0B]">
            {metrics.activeSkus} Active SKUs
          </p>
          <p className="mt-0.5 text-[10px] font-medium text-zinc-500 dark:text-slate-400">
            Excl. Pan-India / N/A
          </p>
        </div>
      </div>

      {/* 6. 80/20 Concentration Risk */}
      <div className={cardBase}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Top 5 SKU Share
          </span>
          <PieChart className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" />
        </div>
        <div className="mt-2">
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#18181B] sm:text-2xl dark:text-white">
            {metrics.top5SkuShare !== null
              ? `${metrics.top5SkuShare.toFixed(1)}%`
              : "N/A"}
          </p>
          <p className="mt-1.5 text-[11px] font-semibold tabular-nums text-zinc-600 dark:text-slate-300">
            Top 5 Cities:{" "}
            {metrics.top5CityShare !== null
              ? `${metrics.top5CityShare.toFixed(1)}%`
              : "N/A"}
          </p>
          <p className="mt-0.5 text-[10px] font-medium text-zinc-500 dark:text-slate-400">
            80/20 concentration risk
          </p>
        </div>
      </div>
    </section>
  );
}

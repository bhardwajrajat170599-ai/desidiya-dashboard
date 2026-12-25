"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  MapPinOff,
  Search,
  TrendingDown,
  Turtle,
} from "lucide-react";
import { useDashboard } from "@/context/DashboardProvider";
import { PLATFORM_COLORS } from "@/lib/constants";
import {
  calcPctChange,
  formatINR,
  formatQty,
} from "@/lib/formatters";
import { DeltaBadge } from "./DeltaBadge";

type TabId = "bleeding" | "stockouts" | "cities" | "tail";

export function ExceptionTables() {
  const { filteredSkus, platformSkuRows, filteredCity, previousCity } =
    useDashboard();

  const [activeTab, setActiveTab] = useState<TabId>("bleeding");
  const [searchQuery, setSearchQuery] = useState("");
  const [bleedingMetric, setBleedingMetric] = useState<"wow" | "mtd">("wow");
  const [sortAsc, setSortAsc] = useState(true);

  const q = searchQuery.trim().toLowerCase();

  // Tab 1: Bleeding SKUs (Top Droppers)
  const bleedingRows = useMemo(() => {
    return filteredSkus
      .filter((r) => {
        if (q && !r.sku_name.toLowerCase().includes(q) && !r.item_name.toLowerCase().includes(q)) {
          return false;
        }
        return r.qty_30d > 0 || r.qty_prev_7d > 0;
      })
      .sort((a, b) => {
        const va =
          bleedingMetric === "wow"
            ? a.wow_qty_pct ?? 9999
            : a.mtd_vs_lmtd_pct ?? 9999;
        const vb =
          bleedingMetric === "wow"
            ? b.wow_qty_pct ?? 9999
            : b.mtd_vs_lmtd_pct ?? 9999;
        return sortAsc ? va - vb : vb - va;
      })
      .slice(0, 50);
  }, [filteredSkus, q, bleedingMetric, sortAsc]);

  // Tab 2: Cross-Platform Stockout Detector
  const stockoutGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        sku_name: string;
        item_name: string;
        platforms: { platform: string; wow_qty_pct: number | null; qty_7d: number; qty_prev_7d: number }[];
      }
    >();

    for (const r of platformSkuRows) {
      if (!r.cross_platform_stockout_flag) continue;
      if (q && !r.sku_name.toLowerCase().includes(q) && !r.item_name.toLowerCase().includes(q)) {
        continue;
      }
      if (!map.has(r.sku_name)) {
        map.set(r.sku_name, {
          sku_name: r.sku_name,
          item_name: r.item_name,
          platforms: [],
        });
      }
      map.get(r.sku_name)!.platforms.push({
        platform: r.platform,
        wow_qty_pct: r.wow_qty_pct,
        qty_7d: r.qty_7d,
        qty_prev_7d: r.qty_prev_7d,
      });
    }

    return Array.from(map.values()).slice(0, 50);
  }, [platformSkuRows, q]);

  // Tab 3: City Drop-Offs (Q-Com)
  const cityDropRows = useMemo(() => {
    const currMap = new Map<string, { qty: number; gmv: number }>();
    for (const r of filteredCity) {
      if (!r.city_name || r.city_name === "Pan-India / N/A") continue;
      const e = currMap.get(r.city_name) ?? { qty: 0, gmv: 0 };
      e.qty += r.qty_sold;
      e.gmv += r.gmv;
      currMap.set(r.city_name, e);
    }
    const prevMap = new Map<string, { qty: number; gmv: number }>();
    for (const r of previousCity) {
      if (!r.city_name || r.city_name === "Pan-India / N/A") continue;
      const e = prevMap.get(r.city_name) ?? { qty: 0, gmv: 0 };
      e.qty += r.qty_sold;
      e.gmv += r.gmv;
      prevMap.set(r.city_name, e);
    }
    const allCities = new Set<string>([
      ...Array.from(currMap.keys()),
      ...Array.from(prevMap.keys()),
    ]);
    return Array.from(allCities)
      .filter((c) => !q || c.toLowerCase().includes(q))
      .map((city) => {
        const curr = currMap.get(city) ?? { qty: 0, gmv: 0 };
        const prev = prevMap.get(city) ?? { qty: 0, gmv: 0 };
        return {
          city,
          currQty: curr.qty,
          prevQty: prev.qty,
          currGmv: curr.gmv,
          prevGmv: prev.gmv,
          deltaGmv: calcPctChange(curr.gmv, prev.gmv),
          deltaQty: calcPctChange(curr.qty, prev.qty),
        };
      })
      .filter((r) => r.prevGmv > 0 || r.currGmv > 0)
      .sort((a, b) => {
        const va = a.deltaGmv ?? 9999;
        const vb = b.deltaGmv ?? 9999;
        return sortAsc ? va - vb : vb - va;
      })
      .slice(0, 50);
  }, [filteredCity, previousCity, q, sortAsc]);

  // Tab 4: Tail / Slow-Moving SKUs
  const tailRows = useMemo(() => {
    return filteredSkus
      .filter((r) => {
        if (r.drr_30d >= 1) return false;
        if (q && !r.sku_name.toLowerCase().includes(q) && !r.item_name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (sortAsc ? a.qty_30d - b.qty_30d : b.qty_30d - a.qty_30d))
      .slice(0, 50);
  }, [filteredSkus, q, sortAsc]);

  const tabs: { id: TabId; label: string; icon: React.ReactNode; count: number }[] = [
    {
      id: "bleeding",
      label: "Bleeding SKUs",
      icon: <TrendingDown className="h-3.5 w-3.5" />,
      count: bleedingRows.length,
    },
    {
      id: "stockouts",
      label: "Cross-Platform Stockouts",
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
      count: stockoutGroups.length,
    },
    {
      id: "cities",
      label: "City Drop-Offs",
      icon: <MapPinOff className="h-3.5 w-3.5" />,
      count: cityDropRows.length,
    },
    {
      id: "tail",
      label: "Tail / Slow-Moving",
      icon: <Turtle className="h-3.5 w-3.5" />,
      count: tailRows.length,
    },
  ];

  return (
    <section className="rounded-2xl border border-[#F3E8D2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5 dark:border-[#334155] dark:bg-[#1E293B]">
      {/* Header + Tabs */}
      <div className="flex flex-col gap-3 border-b border-[#F3E8D2] pb-3 dark:border-[#334155]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#18181B] dark:text-white">
              Management by Exception
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              Actionable SKUs and cities requiring immediate attention
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search table..."
                className="w-40 rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] py-1.5 pl-8 pr-3 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-[#D97706] focus:outline-none sm:w-48 dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-100"
              />
            </div>

            {activeTab === "bleeding" && (
              <div className="inline-flex rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] p-0.5 dark:border-[#334155] dark:bg-[#0F172A]">
                {(["wow", "mtd"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBleedingMetric(m)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      bleedingMetric === m
                        ? "bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-[#F59E0B]"
                        : "text-zinc-600 dark:text-slate-400"
                    }`}
                  >
                    {m === "wow" ? "WoW %" : "MTD vs LMTD"}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSortAsc((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FEF3C7]/60 dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-200"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-[#D97706]" />
              {sortAsc ? "Worst First" : "Best First"}
            </button>
          </div>
        </div>

        {/* Horizontally scrollable tabs on mobile */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#D97706] bg-[#D97706] text-white dark:border-[#F59E0B] dark:bg-[#F59E0B] dark:text-slate-950"
                    : "border-[#F3E8D2] bg-[#FFFDF9] text-zinc-600 hover:bg-[#FEF3C7]/60 dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-300"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active
                      ? "bg-white/25 text-white dark:bg-slate-950/20 dark:text-slate-950"
                      : "bg-zinc-200/70 text-zinc-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Body */}
      <div className="mt-3 overflow-x-auto">
        {activeTab === "bleeding" && (
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[#F3E8D2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-[#334155] dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">SKU Name</th>
                <th className="px-2 py-2.5 text-right">Qty (30D)</th>
                <th className="px-2 py-2.5 text-right">GMV (30D)</th>
                <th className="px-2 py-2.5 text-right">
                  {bleedingMetric === "wow" ? "WoW %" : "MTD vs LMTD %"}
                </th>
                <th className="px-2 py-2.5 text-right">7D vs 30D DRR</th>
                <th className="px-2 py-2.5 text-right">Active Days</th>
                <th className="py-2.5 pl-2 text-right">Est. Lost Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E8D2]/60 dark:divide-[#334155]/60">
              {bleedingRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-400">
                    No matching bleeding SKUs found.
                  </td>
                </tr>
              ) : (
                bleedingRows.map((row) => (
                  <tr
                    key={`${row.sku_name}-${row.platform}`}
                    className="hover:bg-[#FEF3C7]/25 dark:hover:bg-slate-800/40"
                  >
                    <td className="max-w-[240px] py-2.5 pr-3">
                      <p className="truncate font-semibold text-[#18181B] dark:text-white">
                        {row.sku_name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-slate-400">
                        {row.item_name}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-700 dark:text-slate-200">
                      {formatQty(row.qty_30d)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-medium text-[#18181B] dark:text-white">
                      {formatINR(row.gmv_30d)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <DeltaBadge
                        value={bleedingMetric === "wow" ? row.wow_qty_pct : row.mtd_vs_lmtd_pct}
                      />
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {row.drr_7d.toFixed(1)} / {row.drr_30d.toFixed(1)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {row.active_selling_days_30d}/30
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-[#DC2626] dark:text-[#F87171]">
                      {row.estimated_lost_sales_30d > 0
                        ? formatINR(row.estimated_lost_sales_30d)
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {activeTab === "stockouts" && (
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-[#F3E8D2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-[#334155] dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">SKU Name</th>
                <th className="py-2.5 pl-2">Platform WoW Breakdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E8D2]/60 dark:divide-[#334155]/60">
              {stockoutGroups.length === 0 ? (
                <tr>
                  <td colSpan={2} className="py-8 text-center text-zinc-400">
                    No cross-platform stockout alerts detected.
                  </td>
                </tr>
              ) : (
                stockoutGroups.map((grp) => (
                  <tr
                    key={grp.sku_name}
                    className="hover:bg-[#FEF3C7]/25 dark:hover:bg-slate-800/40"
                  >
                    <td className="max-w-[260px] py-3 pr-3 align-top">
                      <p className="truncate font-semibold text-[#18181B] dark:text-white">
                        {grp.sku_name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-slate-400">
                        {grp.item_name}
                      </p>
                    </td>
                    <td className="py-3 pl-2">
                      <div className="flex flex-wrap gap-2">
                        {grp.platforms.map((p) => {
                          const isDrop = p.wow_qty_pct !== null && p.wow_qty_pct < -50;
                          return (
                            <div
                              key={p.platform}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                                isDrop
                                  ? "border-red-300 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/30"
                                  : "border-[#F3E8D2] bg-[#FFFDF9] dark:border-[#334155] dark:bg-[#0F172A]"
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: PLATFORM_COLORS[p.platform] || "#94A3B8" }}
                              />
                              <span className="font-semibold text-[#18181B] dark:text-white">
                                {p.platform}
                              </span>
                              <DeltaBadge value={p.wow_qty_pct} />
                              <span className="tabular-nums text-[10px] text-zinc-500 dark:text-slate-400">
                                ({formatQty(p.qty_prev_7d)}→{formatQty(p.qty_7d)})
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {activeTab === "cities" && (
          <table className="w-full min-w-[580px] text-left text-xs">
            <thead className="border-b border-[#F3E8D2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-[#334155] dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">City</th>
                <th className="px-2 py-2.5 text-right">Prev Period GMV</th>
                <th className="px-2 py-2.5 text-right">Current GMV</th>
                <th className="px-2 py-2.5 text-right">GMV % Δ</th>
                <th className="px-2 py-2.5 text-right">Prev Qty</th>
                <th className="px-2 py-2.5 text-right">Curr Qty</th>
                <th className="py-2.5 pl-2 text-right">Qty % Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E8D2]/60 dark:divide-[#334155]/60">
              {cityDropRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-400">
                    No city drop-off data for this selection.
                  </td>
                </tr>
              ) : (
                cityDropRows.map((c) => (
                  <tr
                    key={c.city}
                    className="hover:bg-[#FEF3C7]/25 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-3 font-semibold text-[#18181B] dark:text-white">
                      {c.city}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {formatINR(c.prevGmv)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-medium text-[#18181B] dark:text-white">
                      {formatINR(c.currGmv)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <DeltaBadge value={c.deltaGmv} />
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {formatQty(c.prevQty)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-700 dark:text-slate-200">
                      {formatQty(c.currQty)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <DeltaBadge value={c.deltaQty} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {activeTab === "tail" && (
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-[#F3E8D2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-[#334155] dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">SKU Name</th>
                <th className="px-2 py-2.5 text-right">30D Qty</th>
                <th className="px-2 py-2.5 text-right">30D GMV</th>
                <th className="px-2 py-2.5 text-right">30D DRR</th>
                <th className="py-2.5 pl-2 text-right">Active Cities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E8D2]/60 dark:divide-[#334155]/60">
              {tailRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-400">
                    No slow-moving SKUs (&lt;1 unit/day) found.
                  </td>
                </tr>
              ) : (
                tailRows.map((row) => (
                  <tr
                    key={`${row.sku_name}-${row.platform}`}
                    className="hover:bg-[#FEF3C7]/25 dark:hover:bg-slate-800/40"
                  >
                    <td className="max-w-[260px] py-2.5 pr-3">
                      <p className="truncate font-semibold text-[#18181B] dark:text-white">
                        {row.sku_name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-slate-400">
                        {row.item_name}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-700 dark:text-slate-200">
                      {formatQty(row.qty_30d)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-medium text-[#18181B] dark:text-white">
                      {formatINR(row.gmv_30d)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {row.drr_30d.toFixed(2)}/day
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums text-zinc-600 dark:text-slate-300">
                      {row.active_cities_30d}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDashboard } from "@/context/DashboardProvider";
import { PLATFORM_COLORS } from "@/lib/constants";
import {
  calcPctChange,
  formatINR,
  formatMonthLabel,
  formatNumber,
  formatPct,
  formatShortDate,
} from "@/lib/formatters";
import { DeltaBadge } from "./DeltaBadge";

const BRAND_COLORS: Record<string, string> = {
  DesiDiya: "#D97706",
  HashWOW: "#5B21B6",
  Other: "#94A3B8",
};

const ALL_PLATFORMS = ["Blinkit", "Zepto", "Swiggy", "BigBasket", "Flipkart"];

export function ChartsSection() {
  const {
    filteredDaily,
    allDailyForSelection,
    filteredCity,
    previousCity,
    filters,
  } = useDashboard();

  const [trendMode, setTrendMode] = useState<"daily" | "monthly">("daily");
  const [metricMode, setMetricMode] = useState<"gmv" | "qty">("gmv");
  const [mixMode, setMixMode] = useState<"share" | "value">("share");

  const isSinglePlatform =
    filters.platform !== "All Platforms" && filters.platform !== "Q-Com Only";

  // 1. Trend Data (Daily vs Monthly)
  const dailyTrendData = useMemo(() => {
    const map = new Map<string, { date: string; gmv: number; qty: number }>();
    for (const r of filteredDaily) {
      const existing = map.get(r.order_date) ?? { date: r.order_date, gmv: 0, qty: 0 };
      existing.gmv += r.gmv;
      existing.qty += r.qty_sold;
      map.set(r.order_date, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        label: formatShortDate(d.date),
      }));
  }, [filteredDaily]);

  const monthlyTrendData = useMemo(() => {
    const map = new Map<string, { month: string; gmv: number; qty: number }>();
    for (const r of allDailyForSelection) {
      const ym = r.order_date.slice(0, 7);
      const existing = map.get(ym) ?? { month: ym, gmv: 0, qty: 0 };
      existing.gmv += r.gmv;
      existing.qty += r.qty_sold;
      map.set(ym, existing);
    }
    const sorted = Array.from(map.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
    return sorted.map((item, idx) => {
      const prev = idx > 0 ? sorted[idx - 1] : null;
      const gmvMom = prev ? calcPctChange(item.gmv, prev.gmv) : null;
      const qtyMom = prev ? calcPctChange(item.qty, prev.qty) : null;
      const activeMom = metricMode === "gmv" ? gmvMom : qtyMom;
      return {
        ...item,
        label: formatMonthLabel(item.month),
        momLabel: activeMom !== null ? formatPct(activeMom, 0) : "",
      };
    });
  }, [allDailyForSelection, metricMode]);

  // 2. Platform Mix Stacked Bar Data
  const platformMixData = useMemo(() => {
    const map = new Map<string, Record<string, number | string>>();
    for (const r of filteredDaily) {
      const key = r.order_date;
      if (!map.has(key)) {
        const entry: Record<string, number | string> = {
          date: key,
          label: formatShortDate(key),
        };
        for (const p of ALL_PLATFORMS) entry[p] = 0;
        map.set(key, entry);
      }
      const entry = map.get(key)!;
      entry[r.platform] = (Number(entry[r.platform]) || 0) + r.gmv;
    }

    const sorted = Array.from(map.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );

    if (mixMode === "share") {
      return sorted.map((row) => {
        const total = ALL_PLATFORMS.reduce((s, p) => s + (Number(row[p]) || 0), 0);
        const out: Record<string, number | string> = {
          date: row.date,
          label: row.label,
        };
        for (const p of ALL_PLATFORMS) {
          out[p] = total > 0 ? Number((((Number(row[p]) || 0) / total) * 100).toFixed(1)) : 0;
        }
        return out;
      });
    }
    return sorted;
  }, [filteredDaily, mixMode]);

  // 3. Top 10 Cities (Q-Com)
  const topCitiesData = useMemo(() => {
    const currMap = new Map<string, number>();
    for (const r of filteredCity) {
      if (!r.city_name || r.city_name === "Pan-India / N/A") continue;
      currMap.set(r.city_name, (currMap.get(r.city_name) ?? 0) + r.gmv);
    }
    const prevMap = new Map<string, number>();
    for (const r of previousCity) {
      if (!r.city_name || r.city_name === "Pan-India / N/A") continue;
      prevMap.set(r.city_name, (prevMap.get(r.city_name) ?? 0) + r.gmv);
    }
    return Array.from(currMap.entries())
      .map(([city, gmv]) => ({
        city,
        gmv,
        prevGmv: prevMap.get(city) ?? 0,
        delta: calcPctChange(gmv, prevMap.get(city) ?? 0),
      }))
      .sort((a, b) => b.gmv - a.gmv)
      .slice(0, 10);
  }, [filteredCity, previousCity]);

  // 4. Brand Split Donut
  const brandSplitData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filteredDaily) {
      const b = r.brand || "Other";
      map.set(b, (map.get(b) ?? 0) + r.gmv);
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries())
      .map(([brand, gmv]) => ({
        name: brand,
        value: gmv,
        pct: total > 0 ? (gmv / total) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredDaily]);

  const cardClass =
    "rounded-2xl border border-[#F3E8D2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5 dark:border-[#334155] dark:bg-[#1E293B]";

  return (
    <section className="space-y-4">
      {/* Row 1: Trend (2/3) + Platform Mix (1/3) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* GMV & Units Trend */}
        <div className={`${cardClass} lg:col-span-2`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#18181B] dark:text-white">
                {trendMode === "daily" ? "Daily Sales Trend (WoW)" : "Monthly Sales Trend (MoM)"}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {metricMode === "gmv" ? "Revenue (GMV ₹)" : "Units Sold"} over time
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] p-0.5 dark:border-[#334155] dark:bg-[#0F172A]">
                {(["daily", "monthly"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTrendMode(mode)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      trendMode === mode
                        ? "bg-[#D97706] text-white dark:bg-[#F59E0B] dark:text-slate-950"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {mode === "daily" ? "Daily" : "Monthly"}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] p-0.5 dark:border-[#334155] dark:bg-[#0F172A]">
                {(["gmv", "qty"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetricMode(m)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      metricMode === m
                        ? "bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-[#F59E0B]"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {m === "gmv" ? "GMV (₹)" : "Units"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[300px] w-full">
            {(trendMode === "daily" ? dailyTrendData : monthlyTrendData).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                No trend data available for the selected filters.
              </div>
            ) : trendMode === "daily" ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={dailyTrendData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94A3B8" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#94A3B8"
                    tickFormatter={(v) => (metricMode === "gmv" ? formatINR(v) : formatNumber(v))}
                    width={62}
                  />
                  <Tooltip
                    formatter={(val: number) =>
                      metricMode === "gmv" ? formatINR(val) : formatNumber(val)
                    }
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#F3E8D2",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey={metricMode}
                    name={metricMode === "gmv" ? "GMV" : "Units"}
                    stroke="#D97706"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 5, fill: "#D97706" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyTrendData} margin={{ top: 22, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94A3B8" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#94A3B8"
                    tickFormatter={(v) => (metricMode === "gmv" ? formatINR(v) : formatNumber(v))}
                    width={62}
                  />
                  <Tooltip
                    formatter={(val: number) =>
                      metricMode === "gmv" ? formatINR(val) : formatNumber(val)
                    }
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#F3E8D2",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey={metricMode}
                    name={metricMode === "gmv" ? "GMV" : "Units"}
                    fill="#D97706"
                    radius={[6, 6, 0, 0]}
                  >
                    <LabelList
                      dataKey="momLabel"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 600, fill: "#B45309" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Platform Mix Stacked Bar */}
        <div className={cardClass}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#18181B] dark:text-white">
                Platform Mix
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {mixMode === "share" ? "% share of GMV" : "GMV (₹) contribution"}
              </p>
            </div>
            {!isSinglePlatform && (
              <div className="inline-flex rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] p-0.5 dark:border-[#334155] dark:bg-[#0F172A]">
                {(["share", "value"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMixMode(m)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      mixMode === m
                        ? "bg-[#D97706] text-white dark:bg-[#F59E0B] dark:text-slate-950"
                        : "text-zinc-600 dark:text-slate-400"
                    }`}
                  >
                    {m === "share" ? "%" : "₹"}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="h-[300px] w-full">
            {isSinglePlatform ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#F3E8D2] px-6 text-center dark:border-[#334155]">
                <span
                  className="mb-2 h-3 w-3 rounded-full"
                  style={{ backgroundColor: PLATFORM_COLORS[filters.platform] || "#D97706" }}
                />
                <p className="text-sm font-semibold text-[#18181B] dark:text-white">
                  100% {filters.platform}
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                  Switch to All Platforms or Q-Com Only to compare platform share.
                </p>
              </div>
            ) : platformMixData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                No platform data available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={platformMixData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#94A3B8" />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    stroke="#94A3B8"
                    tickFormatter={(v) => (mixMode === "share" ? `${v}%` : formatINR(v))}
                    width={46}
                    domain={mixMode === "share" ? [0, 100] : [0, "auto"]}
                  />
                  <Tooltip
                    formatter={(val: number) =>
                      mixMode === "share" ? `${val.toFixed(1)}%` : formatINR(val)
                    }
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#F3E8D2",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {ALL_PLATFORMS.map((p) => (
                    <Bar
                      key={p}
                      dataKey={p}
                      stackId="mix"
                      fill={PLATFORM_COLORS[p]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Top 10 Cities + Brand Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top 10 Cities (Q-Com) */}
        <div className={cardClass}>
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#18181B] dark:text-white">
              Top 10 Cities (Q-Com)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              By GMV (₹) excluding Pan-India / N/A, with period-over-period change
            </p>
          </div>

          {topCitiesData.length === 0 ? (
            <div className="flex h-[300px] items-center justify-center text-xs text-zinc-400">
              No city-level data for this selection (Flipkart is Pan-India / N/A).
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <div className="h-[300px] sm:col-span-3">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart
                    data={topCitiesData}
                    layout="vertical"
                    margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" opacity={0.45} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 10 }}
                      stroke="#94A3B8"
                      tickFormatter={(v) => formatINR(v)}
                    />
                    <YAxis
                      type="category"
                      dataKey="city"
                      width={82}
                      tick={{ fontSize: 10 }}
                      stroke="#94A3B8"
                    />
                    <Tooltip
                      formatter={(val: number) => formatINR(val)}
                      contentStyle={{
                        borderRadius: "12px",
                        borderColor: "#F3E8D2",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="gmv" fill="#D97706" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col justify-center gap-1.5 sm:col-span-2">
                {topCitiesData.map((c) => (
                  <div
                    key={c.city}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#FFFDF9] px-2 py-1 text-xs dark:bg-[#0F172A]"
                  >
                    <span className="truncate font-medium text-zinc-700 dark:text-slate-300">
                      {c.city}
                    </span>
                    <DeltaBadge value={c.delta} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Brand Split Donut */}
        <div className={cardClass}>
          <div className="mb-4">
            <h2 className="text-sm font-bold text-[#18181B] dark:text-white">
              Brand Split
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              GMV (₹) and % share across DesiDiya, HashWOW & Other
            </p>
          </div>

          {brandSplitData.length === 0 ? (
            <div className="flex h-[300px] items-center justify-center text-xs text-zinc-400">
              No brand data available for the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={brandSplitData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={92}
                      paddingAngle={2}
                    >
                      {brandSplitData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={BRAND_COLORS[entry.name] || "#94A3B8"}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatINR(val)}
                      contentStyle={{
                        borderRadius: "12px",
                        borderColor: "#F3E8D2",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {brandSplitData.map((b) => (
                  <div
                    key={b.name}
                    className="flex items-center justify-between rounded-xl border border-[#F3E8D2] bg-[#FFFDF9] p-3 dark:border-[#334155] dark:bg-[#0F172A]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: BRAND_COLORS[b.name] || "#94A3B8" }}
                      />
                      <span className="text-xs font-semibold text-[#18181B] dark:text-white">
                        {b.name}
                      </span>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-xs font-bold text-[#18181B] dark:text-white">
                        {formatINR(b.value)}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                        {b.pct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

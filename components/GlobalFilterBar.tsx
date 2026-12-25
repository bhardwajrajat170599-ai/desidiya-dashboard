"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useDashboard } from "@/context/DashboardProvider";
import {
  DATE_PRESETS,
  PLATFORM_COLORS,
  PLATFORM_PILLS,
} from "@/lib/constants";

export function GlobalFilterBar() {
  const {
    metadata,
    filters,
    setPlatform,
    setDatePreset,
    setCustomDates,
    setBrand,
    setCategory,
    setCity,
    setSku,
    resetFilters,
  } = useDashboard();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [skuSearch, setSkuSearch] = useState("");

  const filteredSkuOptions = useMemo(() => {
    const all = metadata?.skus ?? [];
    if (!skuSearch.trim()) return all.slice(0, 100);
    const q = skuSearch.toLowerCase();
    return all.filter((s) => s.toLowerCase().includes(q)).slice(0, 100);
  }, [metadata?.skus, skuSearch]);

  const brands = metadata?.brands ?? [];
  const categories = metadata?.categories ?? [];
  const cities = metadata?.cities ?? [];

  return (
    <div className="sticky top-16 z-30 border-b border-[#F3E8D2] bg-[#FFFDF9]/95 backdrop-blur-md dark:border-[#334155] dark:bg-[#0F172A]/95">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
        {/* Row 1: Platform Switcher Pills */}
        <div className="flex items-center justify-between gap-2">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {PLATFORM_PILLS.map((pill) => {
              const active = filters.platform === pill;
              const dotColor = PLATFORM_COLORS[pill];
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setPlatform(pill)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-[#D97706] bg-[#D97706] text-white shadow-sm dark:border-[#F59E0B] dark:bg-[#F59E0B] dark:text-slate-950"
                      : "border-[#F3E8D2] bg-[#FFFFFF] text-zinc-700 hover:border-amber-300 hover:bg-[#FEF3C7]/60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-amber-500/50"
                  }`}
                >
                  {dotColor && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: active ? "#FFFFFF" : dotColor,
                      }}
                    />
                  )}
                  {pill}
                </button>
              );
            })}
          </div>

          {/* Mobile drawer toggle */}
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-zinc-700 lg:hidden dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#D97706] dark:text-[#F59E0B]" />
            <span>Filters</span>
            {drawerOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Row 2: Date Presets & Dropdowns (always visible on lg+, collapsible on mobile) */}
        <div
          className={`mt-2.5 flex-col gap-2.5 lg:flex lg:flex-row lg:flex-wrap lg:items-center lg:justify-between ${
            drawerOpen ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Date presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="mr-1 h-3.5 w-3.5 text-[#D97706] dark:text-[#F59E0B]" />
            {DATE_PRESETS.map((preset) => {
              const active = filters.datePreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDatePreset(preset)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "border-[#D97706] bg-[#FEF3C7] text-[#B45309] dark:border-[#F59E0B] dark:bg-amber-500/20 dark:text-[#F59E0B]"
                      : "border-[#F3E8D2] bg-[#FFFFFF] text-zinc-600 hover:bg-[#FEF3C7]/40 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300"
                  }`}
                >
                  {preset}
                </button>
              );
            })}

            {filters.datePreset === "Custom" && (
              <div className="mt-1 flex items-center gap-1.5 sm:mt-0">
                <input
                  type="date"
                  value={filters.startDate}
                  onChange={(e) => setCustomDates(e.target.value, filters.endDate)}
                  className="rounded-md border border-[#F3E8D2] bg-[#FFFFFF] px-2 py-1 text-xs tabular-nums text-zinc-800 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-100"
                />
                <span className="text-xs text-zinc-400">to</span>
                <input
                  type="date"
                  value={filters.endDate}
                  onChange={(e) => setCustomDates(filters.startDate, e.target.value)}
                  className="rounded-md border border-[#F3E8D2] bg-[#FFFFFF] px-2 py-1 text-xs tabular-nums text-zinc-800 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-100"
                />
              </div>
            )}
          </div>

          {/* Dropdown filters + Reset */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Brand */}
            <select
              aria-label="Brand filter"
              value={filters.brand}
              onChange={(e) => setBrand(e.target.value)}
              className="rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-[#D97706] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200"
            >
              <option value="All">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            {/* Category */}
            <select
              aria-label="Category filter"
              value={filters.category}
              onChange={(e) => setCategory(e.target.value)}
              className="max-w-[160px] rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-[#D97706] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* City */}
            <select
              aria-label="City filter"
              value={filters.city}
              onChange={(e) => setCity(e.target.value)}
              className="max-w-[150px] rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-[#D97706] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200"
            >
              <option value="All">All Cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* Searchable SKU Name */}
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                list="desidiya-sku-list"
                value={filters.sku === "All" ? skuSearch : filters.sku}
                onChange={(e) => {
                  const val = e.target.value;
                  setSkuSearch(val);
                  if (!val.trim()) {
                    setSku("All");
                  } else if (metadata?.skus.includes(val)) {
                    setSku(val);
                  }
                }}
                placeholder="Search SKU..."
                className="w-36 rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] py-1.5 pl-7 pr-2 text-xs text-zinc-700 placeholder:text-zinc-400 focus:border-[#D97706] focus:outline-none sm:w-44 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200"
              />
              <datalist id="desidiya-sku-list">
                {filteredSkuOptions.map((sku) => (
                  <option key={sku} value={sku} />
                ))}
              </datalist>
            </div>

            {/* Reset */}
            <button
              type="button"
              onClick={() => {
                setSkuSearch("");
                resetFilters();
              }}
              className="flex items-center gap-1 rounded-lg border border-[#F3E8D2] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#B45309] transition hover:bg-[#FEF3C7] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F59E0B] dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

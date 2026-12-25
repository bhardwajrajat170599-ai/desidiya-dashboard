"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { QCOM_PLATFORMS } from "@/lib/constants";
import type {
  CitySummaryRow,
  DailySummaryRow,
  DatePreset,
  FilterState,
  Metadata,
  PlatformFilter,
  SkuMetricRow,
} from "@/lib/types";

interface DashboardContextValue {
  loading: boolean;
  error: string | null;
  metadata: Metadata | null;
  filters: FilterState;
  setPlatform: (platform: PlatformFilter) => void;
  setDatePreset: (preset: DatePreset) => void;
  setCustomDates: (start: string, end: string) => void;
  setBrand: (brand: string) => void;
  setCategory: (category: string) => void;
  setCity: (city: string) => void;
  setSku: (sku: string) => void;
  resetFilters: () => void;
  filteredDaily: DailySummaryRow[];
  filteredCity: CitySummaryRow[];
  filteredSkus: SkuMetricRow[];
  previousDaily: DailySummaryRow[];
  previousCity: CitySummaryRow[];
  allDailyForSelection: DailySummaryRow[];
  platformSkuRows: SkuMetricRow[];
}

const DEFAULT_FILTERS: FilterState = {
  platform: "All Platforms",
  datePreset: "Last 30 Days",
  startDate: "",
  endDate: "",
  brand: "All",
  category: "All",
  city: "All",
  sku: "All",
};

const EMPTY_METADATA: Metadata = {
  last_updated: null,
  min_date: null,
  max_date: null,
  platforms: ["Blinkit", "Zepto", "Swiggy", "BigBasket", "Flipkart"],
  brands: [],
  categories: [],
  cities: [],
  skus: [],
};

function isoFromDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function computePresetRange(
  preset: DatePreset,
  maxDateStr: string | null,
  minDateStr: string | null
): { start: string; end: string } {
  const anchor = maxDateStr ? new Date(`${maxDateStr}T00:00:00Z`) : new Date();
  const end = isoFromDate(anchor);

  if (preset === "Last 7 Days") {
    const s = new Date(anchor);
    s.setUTCDate(s.getUTCDate() - 6);
    return { start: isoFromDate(s), end };
  }
  if (preset === "Last 30 Days") {
    const s = new Date(anchor);
    s.setUTCDate(s.getUTCDate() - 29);
    return { start: isoFromDate(s), end };
  }
  if (preset === "MTD") {
    const s = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
    return { start: isoFromDate(s), end };
  }
  if (preset === "Last Month") {
    const s = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 1, 1));
    const e = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 0));
    return { start: isoFromDate(s), end: isoFromDate(e) };
  }
  return {
    start: minDateStr || isoFromDate(anchor),
    end,
  };
}

function matchesPlatform(rowPlatform: string, selected: PlatformFilter): boolean {
  if (selected === "All Platforms") return true;
  if (selected === "Q-Com Only") {
    return (QCOM_PLATFORMS as readonly string[]).includes(rowPlatform);
  }
  return rowPlatform === selected;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [dailyRows, setDailyRows] = useState<DailySummaryRow[]>([]);
  const [cityRows, setCityRows] = useState<CitySummaryRow[]>([]);
  const [skuRows, setSkuRows] = useState<SkuMetricRow[]>([]);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      setError(null);
      try {
        const [metaRes, dailyRes, cityRes, skuRes] = await Promise.all([
          fetch("/data/metadata.json"),
          fetch("/data/daily_summary.json"),
          fetch("/data/city_summary.json"),
          fetch("/data/sku_metrics.json"),
        ]);

        if (!metaRes.ok || !dailyRes.ok || !cityRes.ok || !skuRes.ok) {
          if (active) {
            setMetadata(EMPTY_METADATA);
            setDailyRows([]);
            setCityRows([]);
            setSkuRows([]);
            setError(
              "Pre-aggregated data files not found in public/data/. Run scripts/sync_data.py to generate them."
            );
          }
          return;
        }

        const [meta, daily, city, sku] = await Promise.all([
          metaRes.json() as Promise<Metadata>,
          dailyRes.json() as Promise<DailySummaryRow[]>,
          cityRes.json() as Promise<CitySummaryRow[]>,
          skuRes.json() as Promise<SkuMetricRow[]>,
        ]);

        if (!active) return;
        setMetadata(meta);
        setDailyRows(daily);
        setCityRows(city);
        setSkuRows(sku);

        const initialRange = computePresetRange(
          "Last 30 Days",
          meta.max_date,
          meta.min_date
        );
        setFilters((prev) => ({
          ...prev,
          startDate: initialRange.start,
          endDate: initialRange.end,
        }));
      } catch (err) {
        if (!active) return;
        setMetadata(EMPTY_METADATA);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load dashboard data."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  const setPlatform = useCallback((platform: PlatformFilter) => {
    setFilters((prev) => ({ ...prev, platform }));
  }, []);

  const setDatePreset = useCallback(
    (datePreset: DatePreset) => {
      if (datePreset === "Custom") {
        setFilters((prev) => ({ ...prev, datePreset }));
        return;
      }
      const range = computePresetRange(
        datePreset,
        metadata?.max_date ?? null,
        metadata?.min_date ?? null
      );
      setFilters((prev) => ({
        ...prev,
        datePreset,
        startDate: range.start,
        endDate: range.end,
      }));
    },
    [metadata]
  );

  const setCustomDates = useCallback((startDate: string, endDate: string) => {
    setFilters((prev) => ({
      ...prev,
      datePreset: "Custom",
      startDate,
      endDate,
    }));
  }, []);

  const setBrand = useCallback((brand: string) => {
    setFilters((prev) => ({ ...prev, brand }));
  }, []);

  const setCategory = useCallback((category: string) => {
    setFilters((prev) => ({ ...prev, category }));
  }, []);

  const setCity = useCallback((city: string) => {
    setFilters((prev) => ({ ...prev, city }));
  }, []);

  const setSku = useCallback((sku: string) => {
    setFilters((prev) => ({ ...prev, sku }));
  }, []);

  const resetFilters = useCallback(() => {
    const range = computePresetRange(
      "Last 30 Days",
      metadata?.max_date ?? null,
      metadata?.min_date ?? null
    );
    setFilters({
      ...DEFAULT_FILTERS,
      startDate: range.start,
      endDate: range.end,
    });
  }, [metadata]);

  const allDailyForSelection = useMemo(() => {
    return dailyRows.filter((row) => {
      if (!matchesPlatform(row.platform, filters.platform)) return false;
      if (filters.brand !== "All" && row.brand !== filters.brand) return false;
      if (filters.category !== "All" && row.category !== filters.category) return false;
      return true;
    });
  }, [dailyRows, filters.platform, filters.brand, filters.category]);

  const prevRange = useMemo(() => {
    if (!filters.startDate || !filters.endDate) return { start: "", end: "" };
    const startMs = new Date(`${filters.startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${filters.endDate}T00:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
    const prevEnd = new Date(startMs - 86_400_000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86_400_000);
    return {
      start: isoFromDate(prevStart),
      end: isoFromDate(prevEnd),
    };
  }, [filters.startDate, filters.endDate]);

  const filteredDaily = useMemo(() => {
    return allDailyForSelection.filter((row) => {
      if (filters.startDate && row.order_date < filters.startDate) return false;
      if (filters.endDate && row.order_date > filters.endDate) return false;
      return true;
    });
  }, [allDailyForSelection, filters.startDate, filters.endDate]);

  const previousDaily = useMemo(() => {
    if (!prevRange.start || !prevRange.end) return [];
    return allDailyForSelection.filter(
      (row) => row.order_date >= prevRange.start && row.order_date <= prevRange.end
    );
  }, [allDailyForSelection, prevRange]);

  const filteredCity = useMemo(() => {
    return cityRows.filter((row) => {
      if (!matchesPlatform(row.platform, filters.platform)) return false;
      if (filters.startDate && row.order_date < filters.startDate) return false;
      if (filters.endDate && row.order_date > filters.endDate) return false;
      if (filters.city !== "All" && row.city_name !== filters.city) return false;
      return true;
    });
  }, [cityRows, filters.platform, filters.startDate, filters.endDate, filters.city]);

  const previousCity = useMemo(() => {
    if (!prevRange.start || !prevRange.end) return [];
    return cityRows.filter((row) => {
      if (!matchesPlatform(row.platform, filters.platform)) return false;
      if (row.order_date < prevRange.start || row.order_date > prevRange.end) return false;
      if (filters.city !== "All" && row.city_name !== filters.city) return false;
      return true;
    });
  }, [cityRows, filters.platform, filters.city, prevRange]);

  const platformSkuRows = useMemo(() => {
    return skuRows.filter((row) => {
      if (row.platform === "ALL") return false;
      if (filters.brand !== "All" && row.brand !== filters.brand) return false;
      if (filters.category !== "All" && row.category !== filters.category) return false;
      if (filters.sku !== "All" && row.sku_name !== filters.sku) return false;
      return true;
    });
  }, [skuRows, filters.brand, filters.category, filters.sku]);

  const filteredSkus = useMemo(() => {
    return skuRows.filter((row) => {
      if (filters.platform === "All Platforms") {
        if (row.platform !== "ALL") return false;
      } else if (filters.platform === "Q-Com Only") {
        if (!(QCOM_PLATFORMS as readonly string[]).includes(row.platform)) return false;
      } else {
        if (row.platform !== filters.platform) return false;
      }
      if (filters.brand !== "All" && row.brand !== filters.brand) return false;
      if (filters.category !== "All" && row.category !== filters.category) return false;
      if (filters.sku !== "All" && row.sku_name !== filters.sku) return false;
      return true;
    });
  }, [skuRows, filters]);

  const value = useMemo<DashboardContextValue>(
    () => ({
      loading,
      error,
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
      filteredDaily,
      filteredCity,
      filteredSkus,
      previousDaily,
      previousCity,
      allDailyForSelection,
      platformSkuRows,
    }),
    [
      loading,
      error,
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
      filteredDaily,
      filteredCity,
      filteredSkus,
      previousDaily,
      previousCity,
      allDailyForSelection,
      platformSkuRows,
    ]
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboard must be used within a DashboardProvider");
  }
  return ctx;
}

export type Platform = "Blinkit" | "Zepto" | "Swiggy" | "BigBasket" | "Flipkart";

export type PlatformFilter =
  | "All Platforms"
  | "Q-Com Only"
  | Platform;

export type DatePreset =
  | "Last 7 Days"
  | "Last 30 Days"
  | "MTD"
  | "Last Month"
  | "Custom";

export interface Metadata {
  last_updated: string | null;
  min_date: string | null;
  max_date: string | null;
  platforms: string[];
  brands: string[];
  categories: string[];
  cities: string[];
  skus: string[];
}

export interface DailySummaryRow {
  order_date: string;
  platform: string;
  brand: string;
  category: string;
  qty_sold: number;
  gmv: number;
  active_cities: number;
  active_skus: number;
}

export interface CitySummaryRow {
  order_date: string;
  platform: string;
  city_name: string;
  qty_sold: number;
  gmv: number;
}

export interface SkuMetricRow {
  sku_name: string;
  platform: string;
  item_name: string;
  brand: string;
  category: string;
  qty_7d: number;
  qty_prev_7d: number;
  wow_qty_pct: number | null;
  gmv_7d: number;
  gmv_prev_7d: number;
  wow_gmv_pct: number | null;
  qty_mtd: number;
  qty_lmtd: number;
  mtd_vs_lmtd_pct: number | null;
  gmv_mtd: number;
  gmv_lmtd: number;
  qty_30d: number;
  gmv_30d: number;
  asp: number;
  drr_7d: number;
  drr_30d: number;
  momentum_ratio: number | null;
  active_cities_30d: number;
  active_selling_days_30d: number;
  estimated_lost_sales_30d: number;
  cross_platform_stockout_flag: boolean;
}

export interface FilterState {
  platform: PlatformFilter;
  datePreset: DatePreset;
  startDate: string;
  endDate: string;
  brand: string;
  category: string;
  city: string;
  sku: string;
}

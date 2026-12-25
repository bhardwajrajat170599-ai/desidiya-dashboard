import { DatePreset, PlatformFilter } from "./types";

export const QCOM_PLATFORMS = ["Blinkit", "Zepto", "Swiggy", "BigBasket"] as const;

export const PLATFORM_PILLS: PlatformFilter[] = [
  "All Platforms",
  "Q-Com Only",
  "Blinkit",
  "Zepto",
  "Swiggy",
  "BigBasket",
  "Flipkart",
];

export const DATE_PRESETS: DatePreset[] = [
  "Last 7 Days",
  "Last 30 Days",
  "MTD",
  "Last Month",
  "Custom",
];

export const PLATFORM_COLORS: Record<string, string> = {
  Blinkit: "#F8CB46",
  Zepto: "#5B21B6",
  Swiggy: "#FC8019",
  BigBasket: "#689F38",
  Flipkart: "#2874F0",
};

export const AUTH_COOKIE_NAME = "desidiya_session";

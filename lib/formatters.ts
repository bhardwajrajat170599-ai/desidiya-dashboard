export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "₹0";
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(2)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(abs >= 10_00_000 ? 1 : 2)}L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${(abs / 1_000).toFixed(abs >= 10_000 ? 1 : 1)}K`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function formatINRFull(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "₹0";
  }
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0";
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}${(abs / 1_00_00_000).toFixed(2)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}${(abs / 1_00_000).toFixed(1)}L`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}${Math.round(abs).toLocaleString("en-IN")}`;
}

export function formatQty(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0";
  }
  return Math.round(value).toLocaleString("en-IN");
}

export function formatPct(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(decimals)}%`;
}

export function calcPctChange(current: number, previous: number): number | null {
  if (!previous || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export function formatShortDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  try {
    const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "UTC",
      day: "2-digit",
      month: "short",
    }).format(d);
  } catch {
    return iso;
  }
}

export function formatMonthLabel(ym: string): string {
  if (!ym || ym.length < 7) return ym;
  try {
    const d = new Date(`${ym.slice(0, 7)}-01T00:00:00Z`);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "UTC",
      month: "short",
      year: "2-digit",
    }).format(d);
  } catch {
    return ym;
  }
}

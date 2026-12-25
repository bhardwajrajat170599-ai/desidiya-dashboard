"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, LogOut, Moon, RefreshCw, Sun } from "lucide-react";
import { DesiDiyaLogo } from "./DesiDiyaLogo";
import { useTheme } from "./ThemeProvider";
import { useDashboard } from "@/context/DashboardProvider";

function formatIST(ts: string | null | undefined): string {
  if (!ts) return "Pending sync";
  try {
    const d = new Date(ts);
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(d) + " IST"
    );
  } catch {
    return ts;
  }
}

export function Navbar() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { metadata } = useDashboard();
  const [syncConfigured, setSyncConfigured] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/sync")
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((d) => setSyncConfigured(Boolean(d?.configured)))
      .catch(() => setSyncConfigured(false));
  }, []);

  const handleSyncNow = async () => {
    if (!syncConfigured || syncing) return;
    setSyncing(true);
    setSyncStatus(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSyncStatus("Sync started!");
        setTimeout(() => setSyncStatus(null), 4000);
      } else {
        setSyncStatus(data?.error || "Sync failed");
        setTimeout(() => setSyncStatus(null), 4000);
      }
    } catch {
      setSyncStatus("Network error");
      setTimeout(() => setSyncStatus(null), 4000);
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#F3E8D2] bg-[#FFFFFF]/95 backdrop-blur-md dark:border-[#334155] dark:bg-[#1E293B]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <DesiDiyaLogo />

        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Last Updated IST badge */}
          <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#F3E8D2] bg-[#FEF3C7]/60 px-3 py-1.5 text-xs font-medium text-[#B45309] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-[#F59E0B]">
            <Clock className="h-3.5 w-3.5" />
            <span className="tabular-nums">
              Last Updated: {formatIST(metadata?.last_updated)}
            </span>
          </div>

          {/* Subtle Sync Now button */}
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={!syncConfigured || syncing}
            title={
              syncConfigured
                ? "Trigger GitHub Actions data sync"
                : "Configure GitHub Actions to enable manual sync"
            }
            className={`hidden md:inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
              syncConfigured
                ? "border-[#F3E8D2] bg-[#FFFDF9] text-[#B45309] hover:bg-[#FEF3C7] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F59E0B] dark:hover:bg-slate-800"
                : "cursor-not-allowed border-[#F3E8D2]/70 bg-[#FFFDF9]/50 text-zinc-400 dark:border-[#334155]/70 dark:bg-[#0F172A]/50 dark:text-slate-500"
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncStatus || (syncing ? "Syncing..." : "Sync Now")}</span>
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] text-zinc-700 transition hover:bg-[#FEF3C7] dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#F59E0B]" />
            ) : (
              <Moon className="h-4 w-4 text-[#D97706]" />
            )}
          </button>

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#F3E8D2] bg-[#FFFDF9] px-3 text-xs font-semibold text-zinc-700 transition hover:border-amber-300 hover:bg-[#FEF3C7] hover:text-[#B45309] dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}

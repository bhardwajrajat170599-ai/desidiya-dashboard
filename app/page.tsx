"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { DashboardProvider, useDashboard } from "@/context/DashboardProvider";
import { Navbar } from "@/components/Navbar";
import { GlobalFilterBar } from "@/components/GlobalFilterBar";
import { KpiGrid } from "@/components/KpiGrid";
import { ChartsSection } from "@/components/ChartsSection";
import { ExceptionTables } from "@/components/ExceptionTables";

function DashboardContent() {
  const { error } = useDashboard();

  return (
    <div className="min-h-screen bg-[#FFFDF9] overflow-x-hidden dark:bg-[#0F172A]">
      <Navbar />
      <GlobalFilterBar />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-[#FEF3C7] p-4 text-sm text-[#B45309] dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-[#F59E0B]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Data sync notice</p>
              <p className="mt-0.5 text-xs opacity-90">{error}</p>
            </div>
          </div>
        )}

        {/* Layer 1: 30-Second Pulse KPIs */}
        <KpiGrid />

        {/* Layer 2: Executive Diagnostics Charts */}
        <ChartsSection />

        {/* Layer 3: Management by Exception Tables */}
        <ExceptionTables />
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <DashboardProvider>
      <DashboardContent />
    </DashboardProvider>
  );
}

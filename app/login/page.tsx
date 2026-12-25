"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { DesiDiyaLogo } from "@/components/DesiDiyaLogo";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error || "Invalid password.");
        setSubmitting(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFDF9] px-4 py-12 dark:bg-[#0F172A]">
      <div className="w-full max-w-md rounded-2xl border border-[#F3E8D2] bg-[#FFFFFF] p-8 shadow-sm dark:border-[#334155] dark:bg-[#1E293B]">
        <div className="mb-8 flex flex-col items-center text-center">
          <DesiDiyaLogo />
          <p className="mt-4 text-sm text-zinc-500 dark:text-slate-400">
            Enter the executive password to access live sales analytics.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-slate-300"
            >
              Dashboard Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="password"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-[#F3E8D2] bg-[#FFFDF9] py-2.5 pl-10 pr-4 text-sm text-[#18181B] placeholder:text-zinc-400 focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20 dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-100"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97706] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#B45309] disabled:opacity-60 dark:bg-[#F59E0B] dark:text-slate-950 dark:hover:bg-amber-400"
          >
            {submitting ? "Signing in..." : "Access Dashboard"}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </main>
  );
}

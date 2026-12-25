"use client";

import React, { useState } from "react";

interface DesiDiyaLogoProps {
  compact?: boolean;
}

export function DesiDiyaLogo({ compact = false }: DesiDiyaLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-2.5 select-none">
      {!imgFailed ? (
        <img
          src="/desidiya-logo.png"
          alt="DesiDiya"
          onError={() => setImgFailed(true)}
          className={compact ? "h-8 w-auto object-contain" : "h-10 w-auto object-contain"}
        />
      ) : (
        <svg
          width={compact ? 32 : 38}
          height={compact ? 32 : 38}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="shrink-0"
          aria-hidden="true"
        >
          <rect
            width="40"
            height="40"
            rx="10"
            className="fill-[#FEF3C7] dark:fill-amber-500/15"
          />
          {/* Minimalist diya flame */}
          <path
            d="M20 7C20 7 14 14.2 14 18.8C14 22.1 16.7 24.5 20 24.5C23.3 24.5 26 22.1 26 18.8C26 14.2 20 7 20 7Z"
            fill="#D97706"
          />
          <path
            d="M20 13C20 13 17.2 16.7 17.2 19C17.2 20.6 18.4 21.8 20 21.8C21.6 21.8 22.8 20.6 22.8 19C22.8 16.7 20 13 20 13Z"
            fill="#FDE68A"
          />
          {/* Diya bowl */}
          <path
            d="M9 26.5C11.2 31.2 15.2 33 20 33C24.8 33 28.8 31.2 31 26.5H9Z"
            fill="#B45309"
          />
          <path
            d="M9 26.5C12.5 27.6 16.2 28 20 28C23.8 28 27.5 27.6 31 26.5"
            stroke="#FDE68A"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      )}

      <div className="flex flex-col leading-tight">
        <span className="text-base sm:text-lg font-bold tracking-tight text-[#18181B] dark:text-white">
          Desi<span className="text-[#D97706] dark:text-[#F59E0B]">Diya</span>
        </span>
        {!compact && (
          <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            Executive Sales Command
          </span>
        )}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Shown once, at the top of the dashboard, right after someone creates an
 * account (signup sends them to /app?new_signup=1). The state is captured on
 * first render, so it stays visible after SignupConversionTracker removes the
 * query parameter from the address bar.
 */
export default function WelcomeBanner({ name }: { name: string }) {
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(() => searchParams.get("new_signup") === "1");

  if (!visible) return null;

  return (
    <div className="mb-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 p-[1.5px] shadow-lg shadow-violet-500/10">
      <div className="flex flex-col gap-4 rounded-[calc(1rem-1.5px)] bg-[linear-gradient(135deg,#ecfeff_0%,#ffffff_50%,#f5f3ff_100%)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="text-2xl leading-none" aria-hidden="true">
            🎉
          </span>
          <div>
            <p className="font-bold text-slate-950">
              Account created! Welcome to Instabels{name ? `, ${name}` : ""}.
            </p>
            <p className="mt-0.5 text-sm text-slate-600">Start by creating your first label sheet.</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/app/new"
            className="rounded-full bg-gradient-to-r from-cyan-500 to-violet-500 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-violet-500/20 transition hover:brightness-110"
          >
            Create your first sheet
          </Link>
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Dismiss"
            className="rounded-full p-2 text-slate-400 transition hover:bg-white hover:text-slate-600"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

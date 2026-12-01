'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, Gift, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import type { AdminPulseSummaryPayload } from '@/app/api/admin/summary/route';

interface AdminPulseSummaryStripProps {
  isLiveProduction: boolean;
  onNavigateSuite: (suite: 'prelaunch' | 'vouchers' | 'business' | 'bugs' | 'devops') => void;
}

export function AdminPulseSummaryStrip({
  isLiveProduction,
  onNavigateSuite,
}: AdminPulseSummaryStripProps) {
  const [summary, setSummary] = useState<AdminPulseSummaryPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/summary', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.success && data.summary) {
        setSummary(data.summary as AdminPulseSummaryPayload);
      }
    } catch {
      // Non-fatal readout refresh
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  if (!summary && loading) {
    return (
      <section
        data-testid="ADMIN_PULSE_SUMMARY_STRIP"
        aria-label="Platform pulse summary"
        className="rounded-2xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 text-xs font-mono text-slate-400 flex items-center justify-between"
      >
        <span>Loading privacy-safe platform pulse…</span>
      </section>
    );
  }

  if (!summary) return null;

  const hasOpenAlerts =
    summary.healthAndErrors.openBugs > 0 || summary.healthAndErrors.systemAlerts24h > 0;

  return (
    <section
      data-testid="ADMIN_PULSE_SUMMARY_STRIP"
      aria-label="Platform pulse summary"
      className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-3.5 sm:p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300 font-semibold truncate">
            Platform Pulse (7d Privacy-Safe Counters · Zero PII)
          </span>
        </div>
        <button
          type="button"
          onClick={() => void fetchSummary()}
          disabled={loading}
          data-testid="ADMIN_PULSE_REFRESH_BTN"
          title="Refresh summary counters"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-800 bg-slate-950/70 hover:border-indigo-500/40 text-[11px] font-mono text-slate-400 hover:text-white transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* 1. Testers & Gate */}
        <button
          type="button"
          data-testid="ADMIN_PULSE_CARD_TESTERS"
          onClick={() => onNavigateSuite('prelaunch')}
          className="text-left rounded-xl border border-slate-800/90 bg-slate-950/70 hover:border-indigo-500/40 p-3 transition cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Testers
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                summary.testers.mode === 'PUBLIC'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {summary.testers.mode}
            </span>
          </div>
          <div className="text-lg font-bold text-white font-mono">
            {summary.testers.activeTesters}{' '}
            <span className="text-xs font-normal text-slate-400">
              active · {summary.testers.waitlist} waitlist
            </span>
          </div>
        </button>

        {/* 2. Vouchers */}
        <button
          type="button"
          data-testid="ADMIN_PULSE_CARD_VOUCHERS"
          onClick={() => onNavigateSuite('vouchers')}
          className="text-left rounded-xl border border-slate-800/90 bg-slate-950/70 hover:border-indigo-500/40 p-3 transition cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <Gift className="h-3.5 w-3.5 text-amber-400" />
              Vouchers
            </span>
            <span className="text-[10px] text-slate-500">{summary.vouchers.total} minted</span>
          </div>
          <div className="text-lg font-bold text-white font-mono">
            {summary.vouchers.redeemed}{' '}
            <span className="text-xs font-normal text-slate-400">
              claimed · {summary.vouchers.unredeemed} ready
            </span>
          </div>
        </button>

        {/* 3. 7d Activity */}
        <button
          type="button"
          data-testid="ADMIN_PULSE_CARD_ACTIVITY"
          onClick={() => onNavigateSuite('business')}
          className="text-left rounded-xl border border-slate-800/90 bg-slate-950/70 hover:border-indigo-500/40 p-3 transition cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Activity (7d)
            </span>
            <span className="text-[10px] text-slate-500">
              {summary.activity7d.funnelClicks} CTA clicks
            </span>
          </div>
          <div className="text-lg font-bold text-white font-mono">
            {summary.activity7d.publicViews}{' '}
            <span className="text-xs font-normal text-slate-400">
              public · {summary.activity7d.studioMilestones} studio
            </span>
          </div>
        </button>

        {/* 4. Errors & Bugs */}
        <button
          type="button"
          data-testid="ADMIN_PULSE_CARD_ERRORS"
          onClick={() => onNavigateSuite('bugs')}
          className="text-left rounded-xl border border-slate-800/90 bg-slate-950/70 hover:border-indigo-500/40 p-3 transition cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
              <AlertTriangle
                className={`h-3.5 w-3.5 ${hasOpenAlerts ? 'text-amber-400' : 'text-slate-500'}`}
              />
              Errors &amp; Bugs
            </span>
            <span className="text-[10px] text-slate-500">
              {summary.healthAndErrors.errors7d} err (7d)
            </span>
          </div>
          <div className="text-lg font-bold text-white font-mono">
            {summary.healthAndErrors.openBugs}{' '}
            <span className="text-xs font-normal text-slate-400">
              open
              {!isLiveProduction
                ? ` · ${summary.healthAndErrors.readySignOffBugs} sign-off`
                : ` · ${summary.healthAndErrors.systemAlerts24h} alerts (24h)`}
            </span>
          </div>
        </button>
      </div>
    </section>
  );
}

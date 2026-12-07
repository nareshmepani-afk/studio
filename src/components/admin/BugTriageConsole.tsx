'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  ClipboardList,
  Copy,
  Rocket,
  BookOpenCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { isProductionProject } from '@/config/environment';
import {
  deriveBugCardPresentation,
  isProdOriginBug,
  isProdSmokePending,
  type BugReportRecord,
  type BugReportStatus,
} from '@/lib/bugReports';
import { formatCheckResultsMarkdownLines } from '@/types/adminVerification';
import { PlaneTicketDrawer } from './PlaneTicketDrawer';
import { PromptPlaybooksDrawer } from './PromptPlaybooksDrawer';
import {
  AdminBugSignOffCard,
  type BugCardPatchPayload,
} from './shared/AdminBugSignOffCard';

type QueueFilter = 'ACTION_QUEUE' | 'PROD_SMOKE' | 'ALL' | BugReportStatus;

export function BugTriageConsole({
  isLiveProduction,
}: {
  isLiveProduction?: boolean;
} = {}) {
  const resolvedIsLiveProduction =
    isLiveProduction ??
    isProductionProject(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null);
  const [reports, setReports] = useState<BugReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveCommitSha, setLiveCommitSha] = useState<string>('');
  const [liveProdSha, setLiveProdSha] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<QueueFilter>('ACTION_QUEUE');
  const [routeFilter, setRouteFilter] = useState<string>('ALL_ROUTES');
  const [highlightTraceId, setHighlightTraceId] = useState<string>('');
  const [highlightReportId, setHighlightReportId] = useState<string>('');
  const [highlightUserId, setHighlightUserId] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [activePlaneKey, setActivePlaneKey] = useState<string | null>(null);
  const [playbooksOpen, setPlaybooksOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tr = sp.get('traceId') || '';
      const rp = sp.get('reportId') || '';
      const us = sp.get('userId') || '';
      setHighlightTraceId(tr);
      setHighlightReportId(rp);
      setHighlightUserId(us);
      if (tr || rp || us) {
        setStatusFilter('ALL');
      }
    }
  }, []);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const [bugsRes, versionRes] = await Promise.all([
        fetch('/api/admin/bugs', { cache: 'no-store' }),
        fetch('/api/version', { cache: 'no-store' }).catch(() => null),
      ]);

      if (versionRes && versionRes.ok) {
        const versionData = await versionRes.json().catch(() => null);
        if (versionData?.commitSha) {
          setLiveCommitSha(String(versionData.commitSha));
        }
      }

      const data = await bugsRes.json();
      if (!bugsRes.ok || !data.success) {
        throw new Error(data.error || 'Failed to load bug reports');
      }
      setLiveProdSha(
        typeof data.liveProdSha === 'string' && data.liveProdSha.trim()
          ? data.liveProdSha.trim()
          : null
      );
      setReports(data.reports || []);
    } catch (err: any) {
      toast.error('Failed to load sign-off queue', { description: err?.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleUpdate = async (
    reportId: string,
    updates: BugCardPatchPayload,
    options?: { silentAutosave?: boolean }
  ) => {
    const isSilent = Boolean(options?.silentAutosave);
    if (!isSilent) setSavingId(reportId);
    try {
      const res = await fetch('/api/admin/bugs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, ...updates }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Update failed');
      }
      // INVARIANT (Dual-Lane Bug Sign-Off): Seed prodVerifiedStatus: 'PENDING' optimistically on new [PROD] / [ENV: BOTH] VERIFIED transitions without altering legacy VERIFIED rows.
      setReports((prev) =>
        prev.map((r) => {
          if (r.reportId !== reportId) return r;
          const resolvedProdStatus =
            'prodVerifiedStatus' in updates
              ? updates.prodVerifiedStatus
              : typeof data?.prodVerifiedStatus === 'string'
              ? data.prodVerifiedStatus
              : updates.status === 'VERIFIED' && !r.prodVerifiedStatus && isProdOriginBug(r)
              ? 'PENDING'
              : r.prodVerifiedStatus;
          return {
            ...r,
            ...updates,
            ...(resolvedProdStatus !== undefined
              ? { prodVerifiedStatus: resolvedProdStatus }
              : {}),
            updatedAt: Date.now(),
          } as BugReportRecord;
        })
      );

      if (isSilent) return;

      if (updates.prodVerifiedStatus === 'VERIFIED' && !updates.status) {
        toast.success(`PROD Live Smoke Verified — ${reportId}`, {
          description: updates.prodVerifiedSha
            ? `Confirmed live on Production (${updates.prodVerifiedSha}).`
            : 'Confirmed live on Production.',
        });
      } else if (updates.status === 'VERIFIED') {
        const planeDescription = data?.planeSync?.ok
          ? `Linked ticket ${data.planeSync.issueKey || ''} closed automatically in Plane.`
          : 'Marked PASS (VERIFIED) in Staging Firestore.';
        toast.success(`PASS — Signed off ${reportId}`, {
          description: planeDescription,
        });
      } else if (updates.status === 'OPEN') {
        toast.warning(`FAIL — Reopened ${reportId}`, {
          description:
            'Moved to OPEN. Add any observations, screenshots, or telemetry in the feedback drawer.',
        });
      } else if (updates.status === 'TRIAGED') {
        toast.info(`Moved ${reportId} to BACKLOG (TRIAGED)`);
      } else if (updates.status === 'FIXED_ON_DEV') {
        toast.info(`Reset ${reportId} back to READY FOR SIGN-OFF`);
      } else {
        toast.success(`Saved ${reportId}`);
      }
    } catch (err: any) {
      if (!isSilent) {
        toast.error('Could not save sign-off update', { description: err?.message });
      }
      throw err;
    } finally {
      if (!isSilent) setSavingId(null);
    }
  };

  const isHighlighted = (r: BugReportRecord) =>
    Boolean(
      (highlightReportId && r.reportId === highlightReportId) ||
        (highlightTraceId && r.traceId === highlightTraceId) ||
        (highlightUserId && r.userId === highlightUserId)
    );

  const readyForSignOffReports = useMemo(
    () => reports.filter((r) => r.status === 'FIXED_ON_DEV'),
    [reports]
  );

  const actionQueueReports = useMemo(
    () => reports.filter((r) => r.status === 'FIXED_ON_DEV' || r.status === 'OPEN'),
    [reports]
  );

  const prodSmokeReports = useMemo(
    () => reports.filter((r) => isProdSmokePending(r)),
    [reports]
  );

  const secondaryReports = useMemo(() => {
    let base: BugReportRecord[];
    if (statusFilter === 'ACTION_QUEUE') {
      base =
        actionQueueReports.length > 0
          ? reports.filter((r) => r.status === 'OPEN')
          : reports;
    } else if (statusFilter === 'PROD_SMOKE') {
      base = prodSmokeReports;
    } else if (statusFilter === 'ALL') {
      base = reports.filter((r) => r.status !== 'FIXED_ON_DEV');
    } else if (statusFilter === 'FIXED_ON_DEV') {
      base = [];
    } else {
      base = reports.filter((r) => r.status === statusFilter);
    }

    if (routeFilter !== 'ALL_ROUTES') {
      base = base.filter((r) => deriveBugCardPresentation(r).routePathname === routeFilter);
    }
    return base;
  }, [reports, statusFilter, actionQueueReports.length, prodSmokeReports, routeFilter]);

  const filteredReadyReports = useMemo(() => {
    if (
      statusFilter !== 'ACTION_QUEUE' &&
      statusFilter !== 'FIXED_ON_DEV' &&
      statusFilter !== 'ALL'
    ) {
      return [];
    }
    if (routeFilter === 'ALL_ROUTES') return readyForSignOffReports;
    return readyForSignOffReports.filter(
      (r) => deriveBugCardPresentation(r).routePathname === routeFilter
    );
  }, [readyForSignOffReports, statusFilter, routeFilter]);

  const allDistinctRoutes = useMemo(() => {
    const counts = new Map<string, number>();
    const source =
      statusFilter === 'ACTION_QUEUE' && actionQueueReports.length > 0
        ? actionQueueReports
        : reports;
    for (const r of source) {
      const p = deriveBugCardPresentation(r).routePathname;
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [reports, actionQueueReports, statusFilter]);

  const copyFullQueueReport = async () => {
    const visible = [...filteredReadyReports, ...secondaryReports];
    const sections = visible.map((r) => {
      const meta = deriveBugCardPresentation(r);
      const checkLines = formatCheckResultsMarkdownLines(
        meta.verificationChecks,
        r.checkResults,
        r.checkedIndices
      );
      return [
        `### [${r.status}] ${r.planeIssueId || r.reportId} — ${meta.title}`,
        `- **Test Account:** ${meta.testAccountSummary}`,
        `- **Route:** ${meta.fullTestUrl}`,
        ...checkLines,
        ...(r.founderFeedback ? [`- **Founder Feedback:** ${r.founderFeedback}`] : []),
      ].join('\n');
    });

    const md = [
      `# Staging Founder Sign-Off Queue Report (Live SHA: ${liveCommitSha || 'dev'})`,
      `Visible Cards: ${visible.length} | Ready: ${readyForSignOffReports.length} | Action Queue: ${actionQueueReports.length}`,
      '',
      ...sections,
    ].join('\n\n');

    try {
      await navigator.clipboard?.writeText(md);
      toast.success(`Copied ${visible.length}-card Sign-Off Queue report`);
    } catch {
      toast.error('Clipboard copy unavailable');
    }
  };

  const groupByRoute = (items: BugReportRecord[]) => {
    const map = new Map<string, BugReportRecord[]>();
    for (const r of items) {
      const key = deriveBugCardPresentation(r).routePathname;
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  };

  const renderRouteGroupedList = (items: BugReportRecord[], isSignOffSection: boolean) => {
    const groups = groupByRoute(items);
    return (
      <div className="space-y-8">
        {groups.map(([routePath, groupItems]) => {
          const firstMeta = deriveBugCardPresentation(groupItems[0]);
          return (
            <div
              key={routePath}
              data-testid={`route-group-${firstMeta.routeSlug}`}
              className="space-y-4"
            >
              <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Rocket className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-xs font-mono font-bold text-amber-300">
                      Route Group: {routePath} ({groupItems.length}{' '}
                      {groupItems.length === 1 ? 'Card' : 'Cards'})
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Sign in as{' '}
                    <strong className="text-amber-200 font-mono">
                      {firstMeta.testAccountSummary}
                    </strong>{' '}
                    — open this route once and step through{' '}
                    {groupItems.length === 1
                      ? 'this card'
                      : `all ${groupItems.length} cards`}{' '}
                    in sequence.
                  </p>
                </div>

                <a
                  href={firstMeta.exactRoute}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-mono font-bold transition"
                >
                  <span>🚀 Launch Route ↗</span>
                </a>
              </div>

              <div className="space-y-5">
                {groupItems.map((r) => (
                  <AdminBugSignOffCard
                    key={`${isSignOffSection ? 'signoff' : 'card'}-${r.reportId}`}
                    report={r}
                    liveCommitSha={liveCommitSha}
                    liveProdSha={liveProdSha}
                    isSignOffSection={isSignOffSection}
                    highlighted={isHighlighted(r)}
                    saving={savingId === r.reportId}
                    onOpenPlaneTicket={(key) => setActivePlaneKey(key)}
                    onUpdate={handleUpdate}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* TOP STATUS & ROUTE FILTER HUD */}
      <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('ACTION_QUEUE')}
              data-testid="filter-action-queue"
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                statusFilter === 'ACTION_QUEUE'
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50 shadow-sm'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Action Queue ({actionQueueReports.length})
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('PROD_SMOKE')}
              data-testid="filter-prod-smoke"
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                statusFilter === 'PROD_SMOKE'
                  ? 'bg-violet-500/25 text-violet-200 border-violet-400/60 shadow-sm'
                  : prodSmokeReports.length > 0
                  ? 'bg-violet-950/35 text-violet-300 border-violet-500/40 hover:border-violet-400/60'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              PROD Smoke ({prodSmokeReports.length})
            </button>

            {(['FIXED_ON_DEV', 'OPEN', 'TRIAGED', 'VERIFIED', 'ALL'] as const).map((st) => {
              const count =
                st === 'ALL' ? reports.length : reports.filter((r) => r.status === st).length;
              const label = st === 'TRIAGED' ? 'BACKLOG' : st;
              return (
                <button
                  key={st}
                  type="button"
                  data-testid={`filter-status-${st}`}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                    statusFilter === st
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {liveCommitSha && (
              <span
                data-testid={
                  readyForSignOffReports.length === 0 ? 'LIVE_STAGING_SHA_BADGE' : undefined
                }
                className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300"
              >
                Active Edge: {liveCommitSha}
              </span>
            )}

            {liveProdSha && (
              <span
                data-testid="LIVE_PROD_SHA_BADGE"
                className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-200"
              >
                Live Prod: {liveProdSha}
              </span>
            )}

            <button
              type="button"
              data-testid="COPY_FULL_QUEUE_REPORT_BTN"
              onClick={() => void copyFullQueueReport()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 text-sky-200 border border-slate-700 transition cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Queue Report</span>
            </button>

            {!resolvedIsLiveProduction && (
              <button
                type="button"
                data-testid="OPEN_PROMPT_PLAYBOOKS_BTN"
                onClick={() => setPlaybooksOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 transition cursor-pointer"
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                <span>Prompt Playbooks</span>
              </button>
            )}

            <a
              href="/admin/qa"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>60-Card QA Suite ↗</span>
            </a>

            <button
              type="button"
              onClick={fetchReports}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Route Filter Pills */}
        {allDistinctRoutes.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Filter by Route:
            </span>
            <button
              type="button"
              onClick={() => setRouteFilter('ALL_ROUTES')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border cursor-pointer ${
                routeFilter === 'ALL_ROUTES'
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 font-bold'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              All Routes
            </button>
            {allDistinctRoutes.map(([routePath, count]) => (
              <button
                key={routePath}
                type="button"
                onClick={() => setRouteFilter(routePath)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono border cursor-pointer ${
                  routeFilter === routePath
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {routePath} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {(highlightTraceId || highlightReportId || highlightUserId) && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-mono flex items-center justify-between gap-4">
          <span>
            Active link highlight:{' '}
            {highlightReportId && `reportId=${highlightReportId} `}
            {highlightTraceId && `traceId=${highlightTraceId} `}
            {highlightUserId && `userId=${highlightUserId}`}
          </span>
          <button
            type="button"
            onClick={() => {
              setHighlightReportId('');
              setHighlightTraceId('');
              setHighlightUserId('');
            }}
            className="text-amber-300 underline cursor-pointer"
          >
            Clear highlight
          </button>
        </div>
      )}

      {/* READY FOR FOUNDER SIGN-OFF QUEUE */}
      {!loading && filteredReadyReports.length > 0 && (
        <section
          data-testid="READY_FOR_FOUNDER_SIGNOFF_SECTION"
          className="rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-950/25 via-slate-900/60 to-emerald-950/15 p-5 space-y-5 shadow-[0_0_30px_rgba(14,165,233,0.1)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-500/20 pb-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <CheckCircle2 className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white tracking-wide">
                  Ready for Founder Sign-Off ({filteredReadyReports.length})
                </h3>
                {liveCommitSha && (
                  <span
                    data-testid="LIVE_STAGING_SHA_BADGE"
                    className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300"
                  >
                    Live Staging: {liveCommitSha}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                Verify each check below with inline notes &amp; screenshots (Ctrl+V), then click{' '}
                <strong className="text-emerald-300">PASS</strong>,{' '}
                <strong className="text-rose-300">FAIL</strong>, or{' '}
                <strong className="text-amber-300">BACKLOG</strong>.
              </p>
            </div>
          </div>

          {renderRouteGroupedList(filteredReadyReports, true)}
        </section>
      )}

      {/* REMAINING / FILTERED CARDS */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 font-mono text-xs">
          Loading Founder Sign-Off Cards...
        </div>
      ) : secondaryReports.length === 0 && filteredReadyReports.length === 0 ? (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-300 text-sm space-y-2">
          <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-400" />
          <p className="font-semibold text-white">No items awaiting action in this filter.</p>
          <p className="text-xs text-slate-400">
            Switch to{' '}
            <button
              type="button"
              onClick={() => setStatusFilter('VERIFIED')}
              className="text-emerald-300 underline cursor-pointer font-mono"
            >
              VERIFIED
            </button>{' '}
            or{' '}
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="text-amber-300 underline cursor-pointer font-mono"
            >
              ALL
            </button>{' '}
            to review signed-off cards.
          </p>
        </div>
      ) : secondaryReports.length > 0 ? (
        renderRouteGroupedList(secondaryReports, false)
      ) : null}

      <PlaneTicketDrawer
        issueKey={activePlaneKey}
        onClose={() => setActivePlaneKey(null)}
      />

      <PromptPlaybooksDrawer
        isOpen={playbooksOpen}
        onClose={() => setPlaybooksOpen(false)}
        reports={reports}
        isLiveProduction={resolvedIsLiveProduction}
      />
    </div>
  );
}

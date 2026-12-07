'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  GitCommit,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Settings2,
  Ticket,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  deriveBugCardPresentation,
  doesCommitShaMatchLive,
  type BugReportRecord,
  type BugReportStatus,
} from '@/lib/bugReports';
import { normalisePlaneIssueKey } from '@/lib/planeTypes';
import {
  deriveCheckSummaryCounts,
  formatCheckResultsMarkdownLines,
  resolveEffectiveCheckMap,
  type AdminCheckResultsMap,
  type AdminEvidenceAttachment,
} from '@/types/adminVerification';
import { AdminEvidenceDropzone } from './AdminEvidenceDropzone';
import { AdminVerificationCheckList } from './AdminVerificationCheckList';

export interface BugCardPatchPayload {
  status?: BugReportStatus;
  planeIssueId?: string | null;
  resolutionNotes?: string;
  fixedInCommitSha?: string | null;
  checkedIndices?: number[];
  checkResults?: AdminCheckResultsMap;
  attachments?: AdminEvidenceAttachment[];
  founderFeedback?: string | null;
  consoleLog?: string | null;
  telemetryTrace?: string | null;
  prodVerifiedStatus?: 'PENDING' | 'VERIFIED' | 'FAILED' | null;
  prodVerifiedSha?: string | null;
  prodVerifiedAtIso?: string | null;
}

export interface AdminBugSignOffCardProps {
  report: BugReportRecord;
  liveCommitSha?: string;
  liveProdSha?: string | null;
  isSignOffSection?: boolean;
  isInboxEmbed?: boolean;
  highlighted?: boolean;
  saving?: boolean;
  onOpenPlaneTicket?: (planeKey: string) => void;
  onUpdate: (
    reportId: string,
    updates: BugCardPatchPayload,
    options?: { silentAutosave?: boolean }
  ) => Promise<void> | void;
}

const AUTOSAVE_DELAY_MS = 800;

export function AdminBugSignOffCard({
  report: r,
  liveCommitSha = '',
  liveProdSha = null,
  isSignOffSection = false,
  isInboxEmbed = false,
  highlighted = false,
  saving = false,
  onOpenPlaneTicket,
  onUpdate,
}: AdminBugSignOffCardProps) {
  const meta = deriveBugCardPresentation(r);
  const planeKey = normalisePlaneIssueKey(r.planeIssueId);
  const shaLive = doesCommitShaMatchLive(r.fixedInCommitSha, liveCommitSha);
  const prodShaExactMatch = Boolean(
    liveProdSha && doesCommitShaMatchLive(r.fixedInCommitSha, liveProdSha)
  );
  const showProdSmokeLane =
    !isInboxEmbed && (meta.originEnv === 'PROD' || Boolean(r.prodVerifiedStatus));

  const initialCheckedIndices =
    Array.isArray(r.checkedIndices) && r.checkedIndices.length > 0
      ? r.checkedIndices
      : r.status === 'VERIFIED'
      ? meta.verificationChecks.map((_, idx) => idx)
      : [];

  const [checkResults, setCheckResults] = useState<AdminCheckResultsMap>(() =>
    resolveEffectiveCheckMap(
      meta.verificationChecks.length,
      r.checkResults,
      initialCheckedIndices,
      meta.verificationChecks
    )
  );
  const [checkedIndices, setCheckedIndices] = useState<number[]>(initialCheckedIndices);
  const [cardAttachments, setCardAttachments] = useState<AdminEvidenceAttachment[]>(
    () => r.attachments || []
  );
  const [draftFeedback, setDraftFeedback] = useState<string>(r.founderFeedback || '');
  const [draftConsoleLog, setDraftConsoleLog] = useState<string>(r.consoleLog || '');
  const [draftTelemetry, setDraftTelemetry] = useState<string>(r.telemetryTrace || '');
  const [draftNotes, setDraftNotes] = useState<string>(r.resolutionNotes || '');
  const [draftPlaneId, setDraftPlaneId] = useState<string>(r.planeIssueId || '');
  const [draftCommitSha, setDraftCommitSha] = useState<string>(r.fixedInCommitSha || '');

  const [isFeedbackOpen, setIsFeedbackOpen] = useState<boolean>(r.status === 'OPEN');
  const [isEngMetaOpen, setIsEngMetaOpen] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle'
  );
  const [hasRichCheckEdits, setHasRichCheckEdits] = useState<boolean>(() =>
    Boolean(r.checkResults && Object.keys(r.checkResults).length > 0)
  );

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDraftRef = useRef({
    checkResults,
    checkedIndices,
    cardAttachments,
    draftFeedback,
    draftConsoleLog,
    draftTelemetry,
  });

  latestDraftRef.current = {
    checkResults,
    checkedIndices,
    cardAttachments,
    draftFeedback,
    draftConsoleLog,
    draftTelemetry,
  };

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const cancelPendingAutosave = () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  };

  const scheduleAutosave = (overridePatch?: BugCardPatchPayload) => {
    cancelPendingAutosave();
    setAutosaveStatus('saving');
    autosaveTimerRef.current = setTimeout(async () => {
      autosaveTimerRef.current = null;
      const cur = latestDraftRef.current;
      const payload: BugCardPatchPayload = overridePatch || {
        checkResults: cur.checkResults,
        checkedIndices: cur.checkedIndices,
        attachments: cur.cardAttachments,
        founderFeedback: cur.draftFeedback.trim(),
        consoleLog: cur.draftConsoleLog.trim(),
        telemetryTrace: cur.draftTelemetry.trim(),
      };
      try {
        await onUpdate(r.reportId, payload, { silentAutosave: true });
        setAutosaveStatus('saved');
      } catch {
        setAutosaveStatus('error');
      }
    }, AUTOSAVE_DELAY_MS);
  };

  const hasRecordedFeedback = Boolean(
    draftFeedback.trim() ||
      draftConsoleLog.trim() ||
      draftTelemetry.trim() ||
      cardAttachments.length > 0
  );
  const effectiveFeedbackOpen = Boolean(isFeedbackOpen || hasRecordedFeedback);

  const checkSummary = deriveCheckSummaryCounts(
    meta.verificationChecks.length,
    checkResults,
    checkedIndices,
    meta.verificationChecks
  );

  const statusBadgeStyle =
    r.status === 'VERIFIED'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : r.status === 'FIXED_ON_DEV'
      ? 'bg-sky-500/15 text-sky-300 border-sky-400/40'
      : r.status === 'TRIAGED'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  const statusHumanLabel =
    r.status === 'VERIFIED'
      ? 'CERTIFIED PASS'
      : r.status === 'FIXED_ON_DEV'
      ? 'READY FOR SIGN-OFF'
      : r.status === 'TRIAGED'
      ? 'BACKLOGGED'
      : 'NEEDS ATTENTION';

  const buildFeedbackExtras = (): BugCardPatchPayload => {
    const fb = draftFeedback.trim();
    const cl = draftConsoleLog.trim();
    const tl = draftTelemetry.trim();
    const extras: BugCardPatchPayload = {};
    if (fb !== (r.founderFeedback || '')) extras.founderFeedback = fb;
    if (cl !== (r.consoleLog || '')) extras.consoleLog = cl;
    if (tl !== (r.telemetryTrace || '')) extras.telemetryTrace = tl;
    if (cardAttachments.length > 0 || (r.attachments && r.attachments.length > 0)) {
      extras.attachments = cardAttachments;
    }
    if (hasRichCheckEdits) {
      extras.checkResults = checkResults;
      extras.checkedIndices = checkedIndices;
    }
    return extras;
  };

  const copyCardMarkdown = async () => {
    const labelKey = planeKey || r.planeIssueId || 'UNLINKED';
    const checkLines = formatCheckResultsMarkdownLines(
      meta.verificationChecks,
      checkResults,
      checkedIndices
    );
    const md = [
      `### ${labelKey} — ${meta.title}`,
      `- **Status:** ${r.status} | **Commit:** ${r.fixedInCommitSha || liveCommitSha || 'N/A'}`,
      `- **Test Account:** ${meta.testAccountSummary}`,
      `- **Test Route:** ${meta.fullTestUrl}`,
      '',
      '**Test Steps:**',
      ...meta.testSteps.map((s, i) => `${i + 1}. ${s}`),
      '',
      '**Verification Assertions:**',
      ...checkLines,
      ...(draftFeedback.trim() ? ['', `**Founder Feedback:** ${draftFeedback.trim()}`] : []),
      ...(draftConsoleLog.trim()
        ? ['', `**Console Log:**\n\`\`\`\n${draftConsoleLog.trim()}\n\`\`\``]
        : []),
      ...(draftTelemetry.trim()
        ? ['', `**Telemetry:**\n\`\`\`\n${draftTelemetry.trim()}\n\`\`\``]
        : []),
      ...(cardAttachments.length > 0
        ? [
            '',
            `**Card Attachments (${cardAttachments.length}):** ${cardAttachments
              .map((a) => `\`${a.path}\``)
              .join(', ')}`,
          ]
        : []),
    ].join('\n');

    try {
      await navigator.clipboard?.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Copied card report to clipboard');
    } catch {
      toast.error('Clipboard copy unavailable');
    }
  };

  const accountBannerTestId = isInboxEmbed
    ? `inbox-bug-test-account-${r.reportId}`
    : `bug-test-account-${r.reportId}`;
  const copyEmailTestId = isInboxEmbed
    ? `inbox-copy-test-email-${r.reportId}`
    : `copy-test-email-${r.reportId}`;

  const allChecksReadyHighlight =
    checkSummary.allPassed && r.status !== 'VERIFIED';

  return (
    <article
      data-testid={
        isInboxEmbed
          ? `inbox-signoff-card-${r.reportId}`
          : isSignOffSection
          ? `signoff-card-${r.reportId}`
          : `bug-report-card-${r.reportId}`
      }
      className={`rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl transition ${
        highlighted
          ? 'bg-amber-950/20 border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.2)]'
          : hasRecordedFeedback && r.status === 'OPEN'
          ? 'bg-[#12100C] border-amber-500/60'
          : 'bg-gradient-to-br from-[#111827]/95 to-[#0B0F17] border-slate-800/90 hover:border-slate-700'
      }`}
    >
      {/* TOP HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold uppercase tracking-wider border ${statusBadgeStyle}`}
          >
            {planeKey ? `${planeKey} • ${statusHumanLabel}` : statusHumanLabel}
          </span>

          <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-sky-950/60 border border-sky-500/30 text-sky-300">
            {meta.routeSlug}
          </span>

          {r.planeIssueId &&
            (planeKey && onOpenPlaneTicket ? (
              <button
                type="button"
                onClick={() => onOpenPlaneTicket(planeKey)}
                data-testid={
                  isSignOffSection
                    ? `signoff-plane-link-${r.reportId}`
                    : `card-plane-link-${r.reportId}`
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-indigo-500/15 border border-indigo-400/35 text-indigo-300 hover:bg-indigo-500/25 transition cursor-pointer"
                title="Inspect Plane ticket details in-app"
              >
                <Ticket className="h-3 w-3" />
                <span>{planeKey}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-indigo-500/15 border border-indigo-400/35 text-indigo-300">
                <Ticket className="h-3 w-3" />
                <span>{r.planeIssueId}</span>
              </span>
            ))}

          {r.fixedInCommitSha && (
            <span
              data-testid={
                isSignOffSection
                  ? `signoff-sha-badge-${r.reportId}`
                  : `card-sha-badge-${r.reportId}`
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border ${
                shaLive
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
              }`}
            >
              <GitCommit className="h-3 w-3" />
              <span>
                {shaLive
                  ? `Live Fix: ${r.fixedInCommitSha}`
                  : `Fixed In: ${r.fixedInCommitSha}`}
              </span>
            </span>
          )}

          {r.cardId && (
            <a
              href={`/admin/qa#card-${r.cardId}`}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={
                isSignOffSection
                  ? `signoff-qa-link-${r.reportId}`
                  : `card-qa-link-${r.reportId}`
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-800/90 border border-slate-700 text-slate-300 hover:text-amber-300 transition"
            >
              <ClipboardList className="h-3 w-3" />
              <span>QA Card #{r.cardId}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          )}

          <span
            data-testid={`origin-env-badge-${r.reportId}`}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-mono font-bold border ${
              meta.originEnv === 'PROD'
                ? 'bg-violet-500/15 border-violet-400/40 text-violet-200'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
            }`}
          >
            Origin: {meta.originEnv}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyCardMarkdown()}
            data-testid={`copy-card-report-${r.reportId}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-mono font-semibold transition cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{copied ? 'Copied' : 'Copy Card'}</span>
          </button>

          <a
            href={meta.exactRoute}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={
              isSignOffSection
                ? `signoff-open-route-${r.reportId}`
                : `card-open-route-${r.reportId}`
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-mono font-bold transition shadow-sm"
          >
            <span>🔗 Open Test Route</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* PLAIN-ENGLISH HEADLINE & NUMBERED TEST STEPS */}
      <div className="space-y-2">
        <h4
          data-testid={`bug-card-title-${r.reportId}`}
          className="text-base sm:text-xl font-bold text-white tracking-tight leading-snug"
        >
          {meta.title}
        </h4>

        <ol className="space-y-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed list-none pl-0">
          {meta.testSteps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="font-mono font-bold text-sky-400 shrink-0">{idx + 1})</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* GOVERNANCE, TEST ACCOUNT & FULLY-QUALIFIED ROUTE BAR */}
      <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 px-4 py-3 space-y-2 text-xs font-mono text-slate-400">
        <div
          data-testid={accountBannerTestId}
          className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold uppercase tracking-wider text-[10px]">
              Test Account
            </span>
            <strong className="text-white break-all">{meta.testAccountEmail}</strong>
            {meta.testAccountUserId && (
              <span className="text-slate-400">
                • UID: <strong className="text-slate-200">{meta.testAccountUserId}</strong>
              </span>
            )}
          </div>
          {meta.testAccountEmail.includes('@') && (
            <button
              type="button"
              data-testid={copyEmailTestId}
              onClick={async () => {
                try {
                  await navigator.clipboard?.writeText(meta.testAccountEmail);
                  toast.success(`Copied test email: ${meta.testAccountEmail}`);
                } catch {
                  toast.error('Clipboard copy unavailable');
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-200 text-[11px] font-semibold transition cursor-pointer shrink-0"
            >
              <Copy className="h-3 w-3 text-amber-400" />
              <span>Copy Email</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="truncate">
            Route: <strong className="text-slate-200">{meta.fullTestUrl}</strong>
          </span>
          {r.fixedInCommitSha && (
            <span>
              Target Commit: <strong className="text-sky-300">{r.fixedInCommitSha}</strong>
            </span>
          )}
        </div>
      </div>

      {/* LANE A: STAGING DEV VERIFICATION & EVIDENCE ENGINE */}
      {!isInboxEmbed && (
        <div
          data-testid={`lane-a-dev-signoff-${r.reportId}`}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-950/30 border border-sky-500/25"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300">
              Lane A • DEV Sign-Off (Staging)
            </span>
            <span className="text-[11px] text-slate-400">
              {r.status === 'VERIFIED'
                ? 'DEV PASS certified — unlocked for Production'
                : 'Verify checks on Staging first before cutover'}
            </span>
          </div>
          <a
            href={meta.stagingTestUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`lane-a-launch-dev-${r.reportId}`}
            className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2"
          >
            <span>Test on DEV</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* SUPREME PER-CHECK VERIFICATION & EVIDENCE ENGINE */}
      <AdminVerificationCheckList
        scope="bugs"
        recordId={r.reportId}
        checks={meta.verificationChecks}
        checkResults={checkResults}
        legacyCheckedIndices={checkedIndices}
        cardTitle={meta.title}
        testAccountSummary={meta.testAccountSummary}
        routeUrl={meta.fullTestUrl}
        commitSha={r.fixedInCommitSha || liveCommitSha}
        saveStatus={autosaveStatus}
        checkboxTestIdPrefix={
          isInboxEmbed ? `inbox-bug-check-${r.reportId}` : `bug-assertion-check-${r.reportId}`
        }
        rowTestIdPrefix={
          isInboxEmbed ? `inbox-check-row-${r.reportId}` : `bug-check-row-${r.reportId}`
        }
        onChange={(nextResults, nextChecked, opts) => {
          setCheckResults(nextResults);
          setCheckedIndices(nextChecked);
          const anyRich = Object.values(nextResults).some(
            (v) =>
              v.status === 'FAIL' ||
              Boolean(v.note?.trim()) ||
              Boolean(v.consoleLog?.trim()) ||
              Boolean(v.telemetryTrace?.trim()) ||
              (v.attachments?.length || 0) > 0
          );
          if (anyRich) setHasRichCheckEdits(true);

          if (opts.immediate && anyRich) {
            // Immediate persist when attaching files or marking FAIL; debounced 800ms otherwise
            scheduleAutosave({
              checkResults: nextResults,
              checkedIndices: nextChecked,
            });
          } else {
            scheduleAutosave({
              checkResults: nextResults,
              checkedIndices: nextChecked,
            });
          }
        }}
      />

      {/* VERDICT BAR: PASS | FAIL | BACKLOG | Reset */}
      <div className="rounded-xl bg-slate-950/75 border border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
            Sign-Off Verdict:
          </span>

          <button
            type="button"
            onClick={() => setIsFeedbackOpen((prev) => !effectiveFeedbackOpen || !prev)}
            data-testid={`toggle-feedback-${r.reportId}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer ${
              hasRecordedFeedback
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
            <Paperclip className="h-3 w-3 text-sky-400" />
            <span>
              {cardAttachments.length > 0
                ? `Feedback & ${cardAttachments.length} File${cardAttachments.length > 1 ? 's' : ''}`
                : hasRecordedFeedback
                ? 'Feedback & Logs Recorded'
                : 'Card Feedback / Attachments'}
            </span>
            {effectiveFeedbackOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            data-all-checks-passed={allChecksReadyHighlight ? 'true' : 'false'}
            title={
              r.status === 'VERIFIED'
                ? 'Certified PASS — click again to unclick back to Ready for Sign-Off'
                : allChecksReadyHighlight
                ? `All ${checkSummary.total}/${checkSummary.total} Checks Passed — Click PASS to certify`
                : 'Click to mark PASS (VERIFIED)'
            }
            onClick={() => {
              cancelPendingAutosave();
              if (r.status === 'VERIFIED') {
                setCheckedIndices([]);
                setCheckResults({});
                void onUpdate(r.reportId, {
                  status: 'FIXED_ON_DEV',
                  checkedIndices: [],
                });
                return;
              }
              const allIndices = meta.verificationChecks.map((_, idx) => idx);
              setCheckedIndices(allIndices);
              const extras = buildFeedbackExtras();
              void onUpdate(r.reportId, {
                status: 'VERIFIED',
                ...extras,
              });
            }}
            data-testid={
              isInboxEmbed
                ? `inbox-signoff-verified-${r.reportId}`
                : isSignOffSection
                ? `signoff-verified-${r.reportId}`
                : `verdict-pass-${r.reportId}`
            }
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-mono font-bold border transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
              r.status === 'VERIFIED'
                ? 'bg-emerald-600 text-white border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                : allChecksReadyHighlight
                ? 'bg-slate-900 hover:bg-emerald-950/60 text-emerald-300 border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_18px_rgba(16,185,129,0.35)]'
                : 'bg-slate-900 hover:bg-emerald-950/40 text-emerald-400 border-slate-700 hover:border-emerald-500/50'
            }`}
          >
            {r.status === 'VERIFIED' && <CheckCircle2 className="h-3.5 w-3.5" />}
            <span>
              {allChecksReadyHighlight
                ? `PASS (${checkSummary.total}/${checkSummary.total} Ready)`
                : 'PASS'}
            </span>
          </button>

          <button
            type="button"
            disabled={saving}
            title="Click to mark FAIL (OPEN) and open feedback drawer"
            onClick={() => {
              cancelPendingAutosave();
              setIsFeedbackOpen(true);
              const extras = buildFeedbackExtras();
              void onUpdate(r.reportId, {
                status: 'OPEN',
                ...extras,
              });
            }}
            data-testid={
              isInboxEmbed
                ? `inbox-signoff-reopen-${r.reportId}`
                : isSignOffSection
                ? `signoff-reopen-${r.reportId}`
                : `verdict-fail-${r.reportId}`
            }
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-mono font-bold border transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
              r.status === 'OPEN'
                ? 'bg-rose-600 text-white border-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.4)]'
                : 'bg-slate-900 hover:bg-rose-950/40 text-rose-400 border-slate-700 hover:border-rose-500/50'
            }`}
          >
            {r.status === 'OPEN' && <XCircle className="h-3.5 w-3.5" />}
            <span>FAIL</span>
          </button>

          {!isInboxEmbed && (
            <>
              <button
                type="button"
                disabled={saving}
                title="Click to move to BACKLOG (TRIAGED)"
                onClick={() => {
                  cancelPendingAutosave();
                  const extras = buildFeedbackExtras();
                  void onUpdate(r.reportId, {
                    status: 'TRIAGED',
                    ...extras,
                  });
                }}
                data-testid={`verdict-backlog-${r.reportId}`}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-mono font-bold border transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 ${
                  r.status === 'TRIAGED'
                    ? 'bg-amber-600 text-white border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                    : 'bg-slate-900 hover:bg-amber-950/40 text-amber-400 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                {r.status === 'TRIAGED' && <Clock className="h-3.5 w-3.5" />}
                <span>BACKLOG</span>
              </button>

              <button
                type="button"
                disabled={
                  saving ||
                  (r.status === 'FIXED_ON_DEV' &&
                    checkedIndices.length === 0 &&
                    Object.keys(checkResults).length === 0)
                }
                title="Reset verdict & ticked checks back to Ready for Sign-Off"
                onClick={() => {
                  cancelPendingAutosave();
                  setCheckedIndices([]);
                  setCheckResults({});
                  if (
                    r.status !== 'FIXED_ON_DEV' ||
                    (Array.isArray(r.checkedIndices) && r.checkedIndices.length > 0) ||
                    (r.checkResults && Object.keys(r.checkResults).length > 0)
                  ) {
                    void onUpdate(r.reportId, {
                      status: 'FIXED_ON_DEV',
                      checkedIndices: [],
                      ...(r.checkResults && Object.keys(r.checkResults).length > 0
                        ? { checkResults: {} }
                        : {}),
                    });
                  }
                }}
                data-testid={`verdict-reset-${r.reportId}`}
                className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-mono border border-slate-700 bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 transition cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* LANE B: PRODUCTION LIVE SMOKE VERIFICATION (only for [PROD] / [ENV: BOTH] or already-tracked cards) */}
      {showProdSmokeLane && (
        <div
          data-testid={`lane-b-prod-smoke-${r.reportId}`}
          className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            r.prodVerifiedStatus === 'VERIFIED'
              ? 'bg-emerald-950/25 border-emerald-500/40'
              : r.prodVerifiedStatus === 'FAILED'
              ? 'bg-rose-950/30 border-rose-500/45'
              : r.status === 'VERIFIED'
              ? 'bg-violet-950/25 border-violet-400/45'
              : 'bg-slate-950/60 border-slate-800/80'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-violet-200">
                Lane B • PROD Live Smoke
              </span>
              <span
                data-testid={`prod-smoke-status-badge-${r.reportId}`}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                  r.prodVerifiedStatus === 'VERIFIED'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : r.prodVerifiedStatus === 'FAILED'
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : r.status === 'VERIFIED'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {r.prodVerifiedStatus === 'VERIFIED'
                  ? 'PROD VERIFIED'
                  : r.prodVerifiedStatus === 'FAILED'
                  ? 'REGRESSION REOPENED'
                  : r.status === 'VERIFIED'
                  ? 'PROD SMOKE PENDING'
                  : 'AWAITING DEV PASS'}
              </span>

              {/* INVARIANT (Dual-Lane Bug Sign-Off): Informative Prod SHA badge never hard-locks Verify Live on PROD once status === 'VERIFIED'. */}
              <span
                data-testid={`prod-sha-badge-${r.reportId}`}
                className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                  prodShaExactMatch
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : liveProdSha
                    ? 'bg-sky-500/15 border-sky-500/35 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {prodShaExactMatch
                  ? `Exact SHA Live (${r.fixedInCommitSha})`
                  : liveProdSha
                  ? `Prod at ${liveProdSha}`
                  : 'Prod SHA unavailable'}
              </span>
            </div>

            <p className="text-[11px] text-slate-400">
              {r.status !== 'VERIFIED'
                ? 'Certify Lane A (DEV PASS) and promote to master before verifying live on Production.'
                : r.prodVerifiedStatus === 'VERIFIED'
                ? `Live smoke certified on Production${
                    r.prodVerifiedSha ? ` (${r.prodVerifiedSha})` : ''
                  }.`
                : 'Confirm this fix behaves cleanly on live Production after master rollout.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={meta.prodTestUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`lane-b-launch-prod-${r.reportId}`}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-violet-400/50 bg-violet-500/15 hover:bg-violet-500/25 text-violet-100 inline-flex items-center gap-1.5 transition"
            >
              <span>Launch PROD</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              disabled={saving || r.status !== 'VERIFIED'}
              data-testid={`lane-b-verify-prod-${r.reportId}`}
              onClick={() => {
                cancelPendingAutosave();
                void onUpdate(r.reportId, {
                  prodVerifiedStatus: 'VERIFIED',
                  prodVerifiedSha: liveProdSha || r.fixedInCommitSha || null,
                  prodVerifiedAtIso: new Date().toISOString(),
                });
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 ${
                r.prodVerifiedStatus === 'VERIFIED'
                  ? 'bg-emerald-600 text-white border-emerald-400'
                  : 'bg-slate-900 hover:bg-emerald-950/50 text-emerald-300 border-emerald-500/40'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Verify Live on PROD</span>
            </button>

            <button
              type="button"
              disabled={saving || r.status !== 'VERIFIED'}
              data-testid={`lane-b-reopen-prod-${r.reportId}`}
              onClick={() => {
                cancelPendingAutosave();
                setIsFeedbackOpen(true);
                const extras = buildFeedbackExtras();
                void onUpdate(r.reportId, {
                  status: 'OPEN',
                  prodVerifiedStatus: 'FAILED',
                  prodVerifiedSha: liveProdSha || null,
                  prodVerifiedAtIso: new Date().toISOString(),
                  ...extras,
                });
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-rose-500/40 bg-slate-900 hover:bg-rose-950/50 text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Reopen Regression</span>
            </button>
          </div>
        </div>
      )}

      {/* INLINE CARD-LEVEL FEEDBACK + ATTACHMENTS + CONSOLE/TELEMETRY DRAWER */}
      {effectiveFeedbackOpen && (
        <div
          data-testid={`founder-feedback-drawer-${r.reportId}`}
          className="rounded-xl bg-slate-950/90 border border-amber-500/35 p-4 space-y-3"
        >
          <div>
            <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 mb-1.5">
              Founder Observations &amp; Sign-Off Feedback
            </label>
            <textarea
              rows={2}
              lang="en-GB"
              spellCheck={true}
              data-testid={`founder-feedback-input-${r.reportId}`}
              value={draftFeedback}
              onChange={(e) => {
                setDraftFeedback(e.target.value);
                scheduleAutosave();
              }}
              placeholder="Describe what looked off or any polish notes..."
              className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2.5 pr-10 text-xs text-white font-sans outline-none"
            />
          </div>

          <AdminEvidenceDropzone
            scope="bugs"
            recordId={r.reportId}
            itemKey="card"
            attachments={cardAttachments}
            onChange={(nextAttachments) => {
              setCardAttachments(nextAttachments);
              scheduleAutosave({
                attachments: nextAttachments,
                checkResults,
                checkedIndices,
                founderFeedback: draftFeedback.trim(),
                consoleLog: draftConsoleLog.trim(),
                telemetryTrace: draftTelemetry.trim(),
              });
            }}
            testIdPrefix={`bug-card-evidence-${r.reportId}`}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                Console Error &amp; Network Fault Log
              </label>
              <textarea
                rows={2}
                data-testid={`founder-console-input-${r.reportId}`}
                value={draftConsoleLog}
                onChange={(e) => {
                  setDraftConsoleLog(e.target.value);
                  scheduleAutosave();
                }}
                placeholder="Paste any console exceptions or network errors..."
                className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2.5 text-xs text-slate-200 font-mono outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                Telemetry Event Trace
              </label>
              <textarea
                rows={2}
                data-testid={`founder-telemetry-input-${r.reportId}`}
                value={draftTelemetry}
                onChange={(e) => {
                  setDraftTelemetry(e.target.value);
                  scheduleAutosave();
                }}
                placeholder="Paste traceId (e.g. mw_telemetry_...) or event payload..."
                className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2.5 text-xs text-slate-200 font-mono outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                cancelPendingAutosave();
                void onUpdate(r.reportId, {
                  founderFeedback: draftFeedback,
                  consoleLog: draftConsoleLog,
                  telemetryTrace: draftTelemetry,
                  checkedIndices,
                  checkResults,
                  attachments: cardAttachments,
                });
              }}
              data-testid={`save-feedback-btn-${r.reportId}`}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-mono font-semibold cursor-pointer"
            >
              Save Notes
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                cancelPendingAutosave();
                void onUpdate(r.reportId, {
                  status: 'OPEN',
                  founderFeedback: draftFeedback,
                  consoleLog: draftConsoleLog,
                  telemetryTrace: draftTelemetry,
                  checkedIndices,
                  checkResults,
                  attachments: cardAttachments,
                });
              }}
              data-testid={`save-and-fail-btn-${r.reportId}`}
              className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-bold cursor-pointer"
            >
              Save Feedback &amp; Mark FAIL (Reopen)
            </button>
          </div>
        </div>
      )}

      {/* COLLAPSED ENGINEERING METADATA ACCORDION */}
      {!isInboxEmbed && (
        <div className="pt-1 border-t border-slate-800/60">
          <button
            type="button"
            onClick={() => setIsEngMetaOpen((prev) => !prev)}
            data-testid={`toggle-eng-meta-${r.reportId}`}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 hover:text-slate-300 cursor-pointer"
          >
            <Settings2 className="h-3 w-3" />
            <span>
              Engineering Metadata ({r.reportId} • Trace: {r.traceId})
            </span>
            {isEngMetaOpen ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>

          {isEngMetaOpen && (
            <div
              data-testid={`eng-meta-panel-${r.reportId}`}
              className="mt-3 p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3"
            >
              <div className="text-[11px] text-slate-400 font-mono">
                Reporter: {r.userEmail} ({r.userId}) • Version: {r.appVersion}
                {r.viewport ? ` • Viewport: ${r.viewport}` : ''} • Logged:{' '}
                {r.createdAtIso}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                    Plane Ticket Ref
                  </label>
                  <input
                    type="text"
                    value={draftPlaneId}
                    onChange={(e) => setDraftPlaneId(e.target.value)}
                    placeholder="MW-..."
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                    Fixed In Commit SHA
                  </label>
                  <input
                    type="text"
                    value={draftCommitSha}
                    onChange={(e) => setDraftCommitSha(e.target.value)}
                    placeholder="e.g. 72a601b"
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-white"
                  />
                </div>
                <div className="md:col-span-2 flex gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                      Engineering Resolution Notes
                    </label>
                    <input
                      type="text"
                      lang="en-GB"
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder="Root cause & verified staging commit SHA..."
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      cancelPendingAutosave();
                      void onUpdate(r.reportId, {
                        planeIssueId: draftPlaneId || null,
                        fixedInCommitSha: draftCommitSha || null,
                        resolutionNotes: draftNotes || '',
                      });
                    }}
                    className="px-4 py-1.5 h-[34px] rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold font-mono cursor-pointer self-end"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

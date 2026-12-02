'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  MessageSquare,
  Paperclip,
  Terminal,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  deriveCheckSummaryCounts,
  resolveEffectiveCheckMap,
  syncCheckedIndicesFromResults,
  type AdminCheckItemResult,
  type AdminCheckResultsMap,
  type AdminCheckVerdict,
  type AdminEvidenceAttachment,
  type AdminVerificationScope,
} from '@/types/adminVerification';
import {
  AdminEvidenceDropzone,
  extractClipboardFiles,
  uploadAdminEvidenceFile,
} from './AdminEvidenceDropzone';

export interface AdminVerificationCheckListProps {
  scope: AdminVerificationScope;
  recordId: string;
  checks: string[];
  checkResults?: AdminCheckResultsMap | null;
  legacyCheckedIndices?: number[] | null;
  sectionTitle?: string;
  cardTitle?: string;
  testAccountSummary?: string;
  routeUrl?: string;
  commitSha?: string | null;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  checkboxTestIdPrefix?: string;
  rowTestIdPrefix: string;
  primaryPassLabel?: string;
  onChange: (
    nextResults: AdminCheckResultsMap,
    nextCheckedIndices: number[],
    options: { immediate: boolean }
  ) => void;
}

export function AdminVerificationCheckList({
  scope,
  recordId,
  checks,
  checkResults,
  legacyCheckedIndices,
  sectionTitle = 'Verification Steps & Assertions',
  cardTitle,
  testAccountSummary,
  routeUrl,
  commitSha,
  saveStatus = 'idle',
  checkboxTestIdPrefix,
  rowTestIdPrefix,
  primaryPassLabel = 'PASS',
  onChange,
}: AdminVerificationCheckListProps) {
  const [openDrawers, setOpenDrawers] = useState<Record<number, boolean>>({});
  const [openDiagnostics, setOpenDiagnostics] = useState<Record<number, boolean>>({});
  const [pastingIdx, setPastingIdx] = useState<number | null>(null);

  const effectiveMap = resolveEffectiveCheckMap(
    checks.length,
    checkResults,
    legacyCheckedIndices,
    checks
  );
  const summary = deriveCheckSummaryCounts(
    checks.length,
    checkResults,
    legacyCheckedIndices,
    checks
  );

  const updateItem = (
    idx: number,
    patch: Partial<AdminCheckItemResult>,
    immediate: boolean
  ) => {
    const key = String(idx);
    const current: AdminCheckItemResult = effectiveMap[key] || { status: 'PENDING' };
    const nextItem: AdminCheckItemResult = {
      ...current,
      ...patch,
      updatedAtIso: new Date().toISOString(),
    };
    const nextMap: AdminCheckResultsMap = {
      ...effectiveMap,
      [key]: nextItem,
    };
    const nextChecked = syncCheckedIndicesFromResults(checks.length, nextMap);
    onChange(nextMap, nextChecked, { immediate });
  };

  const handleVerdictToggle = (idx: number, target: 'PASS' | 'FAIL') => {
    const currentStatus: AdminCheckVerdict = effectiveMap[String(idx)]?.status || 'PENDING';
    const nextStatus: AdminCheckVerdict = currentStatus === target ? 'PENDING' : target;
    if (nextStatus === 'FAIL') {
      setOpenDrawers((prev) => ({ ...prev, [idx]: true }));
    }
    updateItem(idx, { status: nextStatus, retestRequested: false }, true);
  };

  const handleDrawerPaste = async (idx: number, e: React.ClipboardEvent) => {
    const files = extractClipboardFiles(e);
    if (!files.length) return;
    e.preventDefault();
    setPastingIdx(idx);
    const currentAttachments = effectiveMap[String(idx)]?.attachments || [];
    const uploaded: AdminEvidenceAttachment[] = [];

    for (const file of files) {
      try {
        const att = await uploadAdminEvidenceFile({
          scope,
          recordId,
          itemKey: `check_${idx}`,
          file,
        });
        uploaded.push(att);
      } catch (err: any) {
        toast.error('Clipboard Screenshot Upload Failed', {
          description: err?.message || 'Upload error',
        });
      }
    }
    setPastingIdx(null);
    if (uploaded.length > 0) {
      updateItem(idx, { attachments: [...currentAttachments, ...uploaded] }, true);
      toast.success(`Pasted screenshot into Check #${idx + 1}`, {
        description: 'Saved to Staging Cloud Storage',
      });
    }
  };

  const copySingleCheckReport = async (idx: number) => {
    const item = effectiveMap[String(idx)] || { status: 'PENDING' };
    const lines = [
      `### [${item.status}] ${cardTitle ? `${cardTitle} — ` : ''}Check #${idx + 1}`,
      `- **Assertion:** ${checks[idx]}`,
      ...(testAccountSummary ? [`- **Test Account:** ${testAccountSummary}`] : []),
      ...(routeUrl ? [`- **Route:** ${routeUrl}`] : []),
      ...(commitSha ? [`- **Target / Live SHA:** \`${commitSha}\``] : []),
      ...(item.note?.trim() ? [`- **Feedback:** ${item.note.trim()}`] : []),
      ...(item.consoleLog?.trim() ? [`- **Console Log:** \`${item.consoleLog.trim()}\``] : []),
      ...(item.telemetryTrace?.trim() ? [`- **Telemetry Trace:** \`${item.telemetryTrace.trim()}\``] : []),
      ...(item.attachments && item.attachments.length > 0
        ? [
            `- **Attachments (${item.attachments.length}):** ${item.attachments
              .map((a) => `\`${a.path}\``)
              .join(', ')}`,
          ]
        : []),
    ];
    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      toast.success(`Copied Check #${idx + 1} Report`);
    } catch {
      toast.error('Clipboard copy unavailable');
    }
  };

  if (checks.length === 0) return null;

  return (
    <div
      data-testid={`${rowTestIdPrefix}-section`}
      className="rounded-xl bg-[#0C0E14] border border-slate-800/90 p-4 space-y-3"
    >
      {/* Section Header + Roll-Up Counter + Autosave Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
          {sectionTitle}
        </span>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          {saveStatus === 'saving' && (
            <span
              data-testid={`${rowTestIdPrefix}-autosave-saving`}
              className="inline-flex items-center gap-1 text-amber-300"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Saving…</span>
            </span>
          )}
          {saveStatus === 'saved' && (
            <span
              data-testid={`${rowTestIdPrefix}-autosave-saved`}
              className="text-emerald-400 font-semibold"
            >
              Saved ✓
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="text-rose-400 font-semibold">Autosave retry needed</span>
          )}
          <span
            className={`font-semibold ${
              summary.failed > 0
                ? 'text-rose-400'
                : summary.passed > 0
                ? 'text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            {summary.passed}/{summary.total} Passed
            {summary.failed > 0 ? ` · ${summary.failed} Failed` : ''}
          </span>
        </div>
      </div>

      {/* Check Rows 1..N */}
      <div className="space-y-2">
        {checks.map((assertion, idx) => {
          const entry = effectiveMap[String(idx)];
          const status: AdminCheckVerdict = entry?.status || 'PENDING';
          const isPass = status === 'PASS';
          const isFail = status === 'FAIL';
          const attachmentCount = entry?.attachments?.length || 0;
          const hasNoteOrLogs = Boolean(
            entry?.note?.trim() || entry?.consoleLog?.trim() || entry?.telemetryTrace?.trim()
          );
          const hasAnyEvidence = hasNoteOrLogs || attachmentCount > 0;
          const isDrawerOpen = Boolean(openDrawers[idx]);
          const isDiagOpen = Boolean(
            openDiagnostics[idx] || entry?.consoleLog?.trim() || entry?.telemetryTrace?.trim()
          );

          return (
            <div
              key={idx}
              data-testid={`${rowTestIdPrefix}-item-${idx}`}
              className={`rounded-xl border transition ${
                isFail
                  ? 'border-rose-500/45 bg-rose-950/15'
                  : isPass
                  ? 'border-emerald-500/35 bg-emerald-950/10'
                  : 'border-slate-800/80 bg-slate-950/55'
              } p-3 space-y-2.5`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200 cursor-pointer select-none flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={isPass}
                    onChange={() => handleVerdictToggle(idx, 'PASS')}
                    data-testid={
                      checkboxTestIdPrefix
                        ? `${checkboxTestIdPrefix}-${idx}`
                        : `${rowTestIdPrefix}-checkbox-${idx}`
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500 cursor-pointer shrink-0"
                  />
                  <span
                    className={`leading-relaxed ${
                      isPass
                        ? 'text-emerald-100'
                        : isFail
                        ? 'text-rose-100'
                        : 'text-slate-200'
                    }`}
                  >
                    <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                      {idx + 1}.
                    </span>
                    {assertion}
                  </span>
                </label>

                {/* Per-Check Pass | Fail | Feedback/Attachment Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                  <button
                    type="button"
                    data-testid={`${rowTestIdPrefix}-pass-${idx}`}
                    onClick={() => handleVerdictToggle(idx, 'PASS')}
                    title={isPass ? 'Passed — click again to reset to Pending' : 'Mark check Pass'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer ${
                      isPass
                        ? 'bg-emerald-600 text-white border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                        : 'bg-slate-900 hover:bg-emerald-950/40 text-emerald-400 border-slate-700 hover:border-emerald-500/50'
                    }`}
                  >
                    {isPass && <CheckCircle2 className="h-3 w-3" />}
                    <span>Pass</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`${rowTestIdPrefix}-fail-${idx}`}
                    onClick={() => handleVerdictToggle(idx, 'FAIL')}
                    title={
                      isFail
                        ? 'Failed — click again to reset to Pending'
                        : 'Mark check Fail & open feedback/screenshot drawer'
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition cursor-pointer ${
                      isFail
                        ? 'bg-rose-600 text-white border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.3)]'
                        : 'bg-slate-900 hover:bg-rose-950/40 text-rose-400 border-slate-700 hover:border-rose-500/50'
                    }`}
                  >
                    {isFail && <XCircle className="h-3 w-3" />}
                    <span>Fail</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`${rowTestIdPrefix}-drawer-btn-${idx}`}
                    onClick={() =>
                      setOpenDrawers((prev) => ({ ...prev, [idx]: !isDrawerOpen }))
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition cursor-pointer ${
                      hasAnyEvidence
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <MessageSquare className="h-3 w-3 text-amber-400" />
                    <Paperclip className="h-3 w-3 text-sky-400" />
                    <span>
                      {attachmentCount > 0
                        ? `Notes / ${attachmentCount}`
                        : hasNoteOrLogs
                        ? 'Edited'
                        : 'Feedback / Attach'}
                    </span>
                    {isDrawerOpen ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>

              {/* Standard Retest Provenance Banner (shown when a previously FAILed check is fixed & ready to retest) */}
              {entry?.retestRequested && (
                <div
                  data-testid={`${rowTestIdPrefix}-retest-banner-${idx}`}
                  className="rounded-lg border border-sky-500/45 bg-sky-950/35 px-3 py-2 text-[11px] font-mono text-sky-200 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-sky-300 uppercase tracking-wider">
                      🔧 Fix Applied{entry.fixAppliedAtIso ? ` (${new Date(entry.fixAppliedAtIso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })})` : ''}:
                    </span>{' '}
                    <span className="text-slate-100">
                      {entry.fixDetails || 'Ready to retest — please verify and click Pass or Fail.'}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-bold uppercase shrink-0">
                    Please Retest
                  </span>
                </div>
              )}

              {/* Inline Per-Check Feedback & Screenshot/Clip/Log Drawer */}
              {isDrawerOpen && (
                <div
                  data-testid={`${rowTestIdPrefix}-drawer-${idx}`}
                  onPaste={(e) => void handleDrawerPaste(idx, e)}
                  className="mt-2 pt-2.5 border-t border-slate-800/80 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
                      Check #{idx + 1} Feedback &amp; Observations
                      {pastingIdx === idx && ' • Uploading pasted screenshot…'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`${rowTestIdPrefix}-diag-toggle-${idx}`}
                        onClick={() =>
                          setOpenDiagnostics((prev) => ({ ...prev, [idx]: !isDiagOpen }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300 cursor-pointer"
                      >
                        <Terminal className="h-2.5 w-2.5 text-sky-400" />
                        <span>{isDiagOpen ? 'Hide Console/Trace' : '+ Console / Trace'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`${rowTestIdPrefix}-copy-${idx}`}
                        onClick={() => void copySingleCheckReport(idx)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Copy className="h-2.5 w-2.5" />
                        <span>Copy Check #{idx + 1}</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    lang="en-GB"
                    spellCheck={true}
                    data-testid={`${rowTestIdPrefix}-note-${idx}`}
                    value={entry?.note ?? ''}
                    onChange={(e) => updateItem(idx, { note: e.target.value }, false)}
                    placeholder={`Add notes for Check #${idx + 1} (or press Ctrl+V to paste a screenshot right here)...`}
                    className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2.5 pr-10 text-xs text-white font-sans outline-none"
                  />

                  {isDiagOpen && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                          Console / Network Log
                        </label>
                        <textarea
                          rows={2}
                          data-testid={`${rowTestIdPrefix}-console-${idx}`}
                          value={entry?.consoleLog ?? ''}
                          onChange={(e) =>
                            updateItem(idx, { consoleLog: e.target.value }, false)
                          }
                          placeholder="Paste console error or network status..."
                          className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2 text-xs text-slate-200 font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                          Telemetry Trace ID
                        </label>
                        <textarea
                          rows={2}
                          data-testid={`${rowTestIdPrefix}-telemetry-${idx}`}
                          value={entry?.telemetryTrace ?? ''}
                          onChange={(e) =>
                            updateItem(idx, { telemetryTrace: e.target.value }, false)
                          }
                          placeholder="e.g. mw_telemetry_..."
                          className="w-full rounded-lg bg-[#07090E] border border-slate-800 focus:border-amber-500/60 p-2 text-xs text-slate-200 font-mono outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <AdminEvidenceDropzone
                    scope={scope}
                    recordId={recordId}
                    itemKey={`check_${idx}`}
                    attachments={entry?.attachments || []}
                    onChange={(nextAttachments) =>
                      updateItem(idx, { attachments: nextAttachments }, true)
                    }
                    compact
                    testIdPrefix={`${rowTestIdPrefix}-evidence-${idx}`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Decision 1/4 Option 1: Keep card open & highlight main PASS CTA when all N/N checks pass */}
      {summary.allPassed && (
        <div
          data-testid={`${rowTestIdPrefix}-all-passed-banner`}
          className="rounded-lg border border-emerald-500/45 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>
              All {summary.total}/{summary.total} Checks Passed — Click {primaryPassLabel} below when ready to certify
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

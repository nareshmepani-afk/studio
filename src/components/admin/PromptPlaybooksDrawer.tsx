'use client';

import React, { useMemo, useRef, useState } from 'react';
import { BookOpenCheck, Check, Copy, X } from 'lucide-react';
import { toast } from 'sonner';
import { deriveBugCardPresentation, type BugReportRecord } from '@/lib/bugReports';
import {
  PROMPT_PLAYBOOKS,
  interpolatePromptPlaybook,
  type PromptPlaybookId,
} from '@/config/promptPlaybooks';

interface PromptPlaybooksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  reports: BugReportRecord[];
  isLiveProduction: boolean;
}

/**
 * Staging-only zero-side-effect Prompt Playbooks drawer for 1-click copying of
 * canonical Antigravity workflows, optionally interpolated with a selected bug card.
 */
export function PromptPlaybooksDrawer({
  isOpen,
  onClose,
  reports,
  isLiveProduction,
}: PromptPlaybooksDrawerProps) {
  const [selectedPlaybookId, setSelectedPlaybookId] =
    useState<PromptPlaybookId>('bug-intake-prod');
  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedPlaybook = useMemo(
    () => PROMPT_PLAYBOOKS.find((p) => p.id === selectedPlaybookId) || PROMPT_PLAYBOOKS[0],
    [selectedPlaybookId]
  );

  const selectedBug = useMemo(
    () => reports.find((r) => r.reportId === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const renderedPrompt = useMemo(
    () => interpolatePromptPlaybook(selectedPlaybook, selectedBug),
    [selectedPlaybook, selectedBug]
  );

  // Strict Staging-only guard: never render engineering prompt playbooks on LIVE-PRODUCTION.
  if (isLiveProduction || !isOpen) {
    return null;
  }

  const handleCopyPrompt = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(renderedPrompt);
      } else if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
        document.execCommand?.('copy');
      }
      setCopied(true);
      toast.success(`Copied ${selectedPlaybook.title}`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
        try {
          document.execCommand?.('copy');
          setCopied(true);
          toast.success(`Copied ${selectedPlaybook.title}`);
          setTimeout(() => setCopied(false), 2000);
          return;
        } catch {
          // Fall through to manual select prompt
        }
      }
      toast.error('Clipboard API unavailable — select & copy directly from the box below');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Staging Prompt Playbooks"
      data-testid="PROMPT_PLAYBOOKS_DRAWER"
      className="fixed inset-0 z-[90] flex justify-end bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-2xl h-full bg-slate-950 border-l border-slate-800 shadow-2xl flex flex-col">
        <header className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Staging Prompt Playbooks
              </h2>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                Zero-side-effect SSOT templates (docs/PROMPT_TEMPLATES.md)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-testid="CLOSE_PROMPT_PLAYBOOKS_BTN"
            aria-label="Close Prompt Playbooks"
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* Playbook Selector */}
          <div className="space-y-2">
            <label className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
              Select Workflow Playbook
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PROMPT_PLAYBOOKS.map((pb) => {
                const active = pb.id === selectedPlaybook.id;
                return (
                  <button
                    key={pb.id}
                    type="button"
                    data-testid={`PLAYBOOK_TAB_${pb.id}`}
                    onClick={() => setSelectedPlaybookId(pb.id)}
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{pb.title}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-slate-300 shrink-0">
                        {pb.operationalMode}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{pb.purpose}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Bug Card Interpolation Dropdown */}
          <div className="space-y-1.5">
            <label
              htmlFor="prompt-playbook-bug-select"
              className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block"
            >
              Interpolate Loaded Bug Report (Optional)
            </label>
            <select
              id="prompt-playbook-bug-select"
              data-testid="PLAYBOOK_BUG_SELECT"
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500/50"
            >
              <option value="">Generic Template (Blank Placeholders)</option>
              {reports.map((r) => {
                const meta = deriveBugCardPresentation(r);
                const idTag = r.planeIssueId || r.reportId;
                return (
                  <option key={r.reportId} value={r.reportId}>
                    {idTag} [{r.status}] — {meta.title.slice(0, 72)}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Selectable Fallback & Preview Box */}
          <div className="space-y-2 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Ready-to-Paste Prompt
              </span>
              <button
                type="button"
                data-testid="COPY_PLAYBOOK_PROMPT_BTN"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-mono font-bold transition cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Prompt'}</span>
              </button>
            </div>

            <textarea
              ref={textareaRef}
              readOnly
              value={renderedPrompt}
              data-testid="PLAYBOOK_PROMPT_TEXTAREA"
              onFocus={(e) => e.currentTarget.select()}
              rows={14}
              aria-label="Generated prompt playbook text"
              className="w-full rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 text-xs font-mono text-slate-100 leading-relaxed resize-y focus:outline-none focus:border-amber-500/50"
            />
          </div>
        </div>
      </aside>
    </div>
  );
}

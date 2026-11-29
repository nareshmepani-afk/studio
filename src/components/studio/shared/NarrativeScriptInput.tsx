"use client";

import React, {
  useRef,
  useState,
  useMemo,
  useEffect,
  useLayoutEffect,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import { Sparkles, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DetectedAnchor } from '@/utils/sensoryAnchors';
import { useSensoryHighlight } from '@/hooks/studio/useSensoryHighlight';
import {
  useScriptCadence,
  type CadenceMetrics,
  type ScribeSuggestion,
} from '@/hooks/studio/useScriptCadence';
import { ScribesMargin } from './ScribesMargin';
import { resolveSceneFromPromptId } from '@/lib/curriculum/masterStoryStructure';
import { splitSentenceAtHinge, clearCadenceMarkers } from '@/utils/scriptFormatter';

export type InputTypography = 'typewriter' | 'serif';
export type ScriptLanguage = 'en-GB' | 'gu' | 'pa' | 'hi';

export interface ScriptSyncMessage {
  sceneId: string;
  docId?: string;
  prose: string;
  sourceInstanceId: string;
  timestamp: number;
  isExplicitSave?: boolean;
}

export function clearDraftScratchpad(sceneId: string, userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = userId ? `mw_draft_${userId}_${sceneId}` : `mw_draft_${sceneId}`;
    localStorage.removeItem(key);
  } catch {}
}

export interface NarrativeScriptInputProps {
  value: string;
  onChange: (value: string) => void;
  syncSceneId?: string;
  userId?: string;
  enableLocalScratchpad?: boolean;
  enableBroadcastSync?: boolean;
  typography?: InputTypography;
  language?: ScriptLanguage | string;
  placeholder?: string;
  readOnly?: boolean;
  disabled?: boolean;
  minRows?: number;
  rows?: number;
  minHeight?: string;
  showScribesMargin?: boolean;
  marginVariant?: 'dock' | 'drawer' | 'card';
  onSensoryMatchCountChange?: (counts: { soundscape: number; visual: number; aroma: number }) => void;
  onCadenceChange?: (metrics: CadenceMetrics) => void;
  onDetectedAnchorsChange?: (anchors: DetectedAnchor[]) => void;
  onFocus?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  className?: string;
  textareaClassName?: string;
  containerClassName?: string;
  dataTestId?: string;
  ariaLabel?: string;
  hideAnchors?: boolean;
}

export interface NarrativeScriptInputRef {
  pulseAndSelectWord: (word: string, modality?: 'soundscape' | 'visual' | 'aroma') => void;
  applySuggestion: (suggestion: ScribeSuggestion) => void;
  insertCadenceMarker: (marker: '/' | '//') => void;
  splitBreathRun?: (runIndex?: number) => void;
  clearCadenceMarkers?: () => void;
  focus: (options?: FocusOptions) => void;
  getTextarea: () => HTMLTextAreaElement | null;
}

/**
 * Shared typography styles guaranteeing 1:1 character geometry parity
 * between the interactive transparent <textarea> and the underlying sensory underline layer.
 */
const SERIF_STYLES: React.CSSProperties = {
  fontFamily: 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  fontSize: '1.125rem', // 18px (text-lg)
  lineHeight: '1.625', // leading-relaxed
  letterSpacing: 'normal',
  wordSpacing: 'normal',
  fontWeight: 400,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
  padding: '0.875rem 2.5rem 1rem 0.875rem', // p-3.5 pr-10 pb-4
  margin: '0px',
  border: 'none',
  outline: 'none',
  boxSizing: 'border-box',
};

const TYPEWRITER_STYLES: React.CSSProperties = {
  fontFamily: '"Courier Prime", monospace',
  fontSize: '1.125rem', // 18px
  lineHeight: '1.6',
  letterSpacing: '0.025em',
  wordSpacing: 'normal',
  fontWeight: 400,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
  padding: '0.875rem 1rem',
  margin: '0px',
  border: 'none',
  outline: 'none',
  boxSizing: 'border-box',
};

export const NarrativeScriptInput = forwardRef<NarrativeScriptInputRef, NarrativeScriptInputProps>(
  (
    {
      value,
      onChange,
      placeholder,
      typography = 'serif',
      language = 'en-GB',
      rows = 5,
      minHeight = '140px',
      disabled = false,
      readOnly = false,
      showScribesMargin = false,
      marginVariant = 'dock',
      onSensoryMatchCountChange,
      onCadenceChange,
      syncSceneId,
      userId,
      enableLocalScratchpad = true,
      enableBroadcastSync = true,
      onDetectedAnchorsChange,
      onFocus,
      onBlur,
      onKeyDown,
      className,
      textareaClassName,
      containerClassName,
      dataTestId = 'narrative-script-input-textarea',
      ariaLabel = 'Edit story script',
      hideAnchors = false,
    },
    ref
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const highlightLayerRef = useRef<HTMLDivElement | null>(null);

    const [pulsedWord, setPulsedWord] = useState<string | null>(null);
    const [pulsedModality, setPulsedModality] = useState<'soundscape' | 'visual' | 'aroma' | null>(null);
    const [isMarginOpen, setIsMarginOpen] = useState(showScribesMargin);
    const pulseTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Ephemeral Local Scratchpad Key (ARCH-MW-136: 0ms Keystroke Buffer)
    const scratchpadKey = useMemo(() => {
      if (!enableLocalScratchpad || !syncSceneId) return null;
      if (typeof window !== 'undefined') {
        try {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get('clean_slate') === 'true') return null;
          const qaSeed = sp.get('qa_seed');
          if (qaSeed) {
            return `mw_draft_qa_${qaSeed}_${syncSceneId}`;
          }
        } catch {}
      }
      return userId ? `mw_draft_${userId}_${syncSceneId}` : `mw_draft_${syncSceneId}`;
    }, [enableLocalScratchpad, syncSceneId, userId]);

    // Unique per window/tab instance ID for BroadcastChannel origin tagging
    const instanceIdRef = useRef<string>(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `inst_${crypto.randomUUID()}`
        : `inst_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`
    );

    const isFocusedRef = useRef(false);
    const channelRef = useRef<BroadcastChannel | null>(null);
    const hasRehydratedRef = useRef(false);

    // Rehydrate scratchpad on mount if local draft exists and is newer/fuller (never overwrite deterministic QA seeds or clean_slate)
    useEffect(() => {
      if (!scratchpadKey || hasRehydratedRef.current || typeof window === 'undefined') return;
      try {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('clean_slate') === 'true' || sp.get('qa_seed')) {
          return;
        }
        const saved = localStorage.getItem(scratchpadKey);
        if (saved && saved.trim().length > 0 && saved !== value) {
          const isDefault = !value || value.trim().length === 0 ||
            value.includes("Your birthplace, family roots") ||
            value.includes("Enter the core of your memory") ||
            value.includes("Select a prompt to begin");
          
          if (isDefault || saved.length > value.length) {
            hasRehydratedRef.current = true;
            onChange(saved);
          }
        }
      } catch {}
    }, [scratchpadKey, value, onChange]);

    // Local BroadcastChannel Bridge for sub-5ms cross-tab sync
    useEffect(() => {
      if (!enableBroadcastSync || !syncSceneId || typeof window === 'undefined' || !('BroadcastChannel' in window)) {
        return;
      }

      let channel: BroadcastChannel | null = null;
      try {
        channel = new BroadcastChannel('mw_script_sync');
        channelRef.current = channel;

        channel.onmessage = (event: MessageEvent<ScriptSyncMessage>) => {
          const msg = event.data;
          if (!msg || msg.sourceInstanceId === instanceIdRef.current) {
            return;
          }
          const syncCanonical = resolveSceneFromPromptId(syncSceneId)?.id || syncSceneId;
          const msgCanonical = resolveSceneFromPromptId(msg.sceneId)?.id || msg.sceneId;
          const isMatch =
            msg.sceneId === syncSceneId ||
            msgCanonical === syncCanonical ||
            Boolean(msg.docId && msg.docId === syncSceneId);
          if (!isMatch) {
            return;
          }

          // Origin Tagging Shield: If currently focused on this editor, protect active typing caret!
          if (isFocusedRef.current && !msg.isExplicitSave) {
            return;
          }

          if (msg.prose !== value) {
            onChange(msg.prose);
            if (scratchpadKey) {
              try {
                localStorage.setItem(scratchpadKey, msg.prose);
              } catch {}
            }
          }
        };
      } catch {}

      return () => {
        try {
          channel?.close();
        } catch {}
        channelRef.current = null;
      };
    }, [enableBroadcastSync, syncSceneId, scratchpadKey, value, onChange]);

    const broadcastLocalUpdate = useCallback((nextProse: string) => {
      if (!channelRef.current || !syncSceneId) return;
      try {
        channelRef.current.postMessage({
          sceneId: syncSceneId,
          prose: nextProse,
          sourceInstanceId: instanceIdRef.current,
          timestamp: Date.now(),
        });
      } catch {}
    }, [syncSceneId]);

    const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextVal = e.target.value;
      onChange(nextVal);

      if (scratchpadKey) {
        try {
          localStorage.setItem(scratchpadKey, nextVal);
        } catch {}
      }

      broadcastLocalUpdate(nextVal);
    };

    const handleFocus = (e: React.FocusEvent<HTMLTextAreaElement>) => {
      isFocusedRef.current = true;
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
      isFocusedRef.current = false;
      onBlur?.(e);
    };

    const resolvedStyles = typography === 'serif' ? SERIF_STYLES : TYPEWRITER_STYLES;
    const caretColor = typography === 'serif' ? '#f59e0b' : '#10b981';

    // 1. Sensory Highlight Hook (Single Source of Truth)
    const { dominantAnchors, tokens, modalityCounts } = useSensoryHighlight({
      value,
      hideAnchors,
      language,
      onDetectedAnchorsChange,
    });

    useEffect(() => {
      onSensoryMatchCountChange?.(modalityCounts);
    }, [modalityCounts, onSensoryMatchCountChange]);

    // 2. Script Cadence Hook (120 WPM Elder Pacing & Breathability)
    const { metrics, suggestions } = useScriptCadence(value);

    useEffect(() => {
      onCadenceChange?.(metrics);
    }, [metrics, onCadenceChange]);

    // 3. Cadence Marker Insertion Helper
    const insertCadenceMarker = useCallback(
      (marker: '/' | '//') => {
        const textarea = textareaRef.current;
        if (!textarea) {
          onChange(value ? `${value} ${marker} ` : `${marker} `);
          return;
        }

        const start = textarea.selectionStart ?? value.length;
        const end = textarea.selectionEnd ?? value.length;
        const before = value.substring(0, start);
        const after = value.substring(end);

        const spacerBefore = before.length > 0 && !before.endsWith(' ') ? ' ' : '';
        const spacerAfter = after.length > 0 && !after.startsWith(' ') ? ' ' : '';
        const insertion = `${spacerBefore}${marker}${spacerAfter}`;

        const newValue = `${before}${insertion}${after}`;
        onChange(newValue);

        // Position cursor right after insertion
        setTimeout(() => {
          const newPos = start + insertion.length;
          textarea.focus();
          textarea.setSelectionRange(newPos, newPos);
        }, 0);
      },
      [value, onChange]
    );

    // 3b. Midpoint Clause Splitter Helper (SPEC-MW-178)
    const splitBreathRun = useCallback(
      (runIndex?: number) => {
        const updated = splitSentenceAtHinge(value, runIndex, '/');
        if (updated !== value) {
          onChange(updated);
        }
      },
      [value, onChange]
    );

    // 3c. Clear Cadence Markers Helper (FEAT-MW-176)
    const clearMarkers = useCallback(() => {
      const updated = clearCadenceMarkers(value);
      if (updated !== value) {
        onChange(updated);
      }
    }, [value, onChange]);

    // 4. Suggestion Replacement Helper
    const applySuggestion = useCallback(
      (suggestion: ScribeSuggestion) => {
        if (!suggestion.replacement) return;

        if (suggestion.range) {
          const [start, end] = suggestion.range;
          const before = value.substring(0, start);
          const after = value.substring(end);
          onChange(`${before}${suggestion.replacement}${after}`);
        } else {
          // Fallback replacement via word match
          const rx = new RegExp(`\\b${suggestion.original}\\b`, 'i');
          const replaced = value.replace(rx, suggestion.replacement);
          onChange(replaced);
        }
      },
      [value, onChange]
    );

    // 5. Imperative Ref Contract (Rule 48.2 & SPEC-MW-134)
    useImperativeHandle(
      ref,
      () => ({
        pulseAndSelectWord: (targetWord: string, modality?: 'soundscape' | 'visual' | 'aroma') => {
          if (!targetWord) return;
          const cleanWord = targetWord.toLowerCase().trim();

          const matchedAnchor = dominantAnchors.find((a) => a.word.toLowerCase() === cleanWord);
          const resolvedModality = modality || (matchedAnchor?.type as 'soundscape' | 'visual' | 'aroma') || 'soundscape';

          setPulsedWord(cleanWord);
          setPulsedModality(resolvedModality);

          const textarea = textareaRef.current;
          if (textarea) {
            const idx = textarea.value.toLowerCase().indexOf(cleanWord);
            if (idx !== -1) {
              textarea.focus();
              textarea.setSelectionRange(idx, idx + cleanWord.length);
            }
          }

          if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
          pulseTimerRef.current = setTimeout(() => {
            setPulsedWord(null);
            setPulsedModality(null);
          }, 2200);
        },
        applySuggestion,
        insertCadenceMarker,
        splitBreathRun,
        clearCadenceMarkers: clearMarkers,
        focus: (options?: FocusOptions) => {
          textareaRef.current?.focus(options);
        },
        getTextarea: () => textareaRef.current,
      }),
      [dominantAnchors, applySuggestion, insertCadenceMarker, splitBreathRun, clearMarkers]
    );

    useEffect(() => {
      return () => {
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      };
    }, []);

    // Sync textarea height smoothly without resetting window scroll or leaving Hi-DPI sub-pixel overflow
    useLayoutEffect(() => {
      if (textareaRef.current) {
        const prevWindowScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = `${Math.max(
          textareaRef.current.scrollHeight + 2,
          parseInt(minHeight, 10) || 140
        )}px`;
        if (typeof window !== 'undefined' && prevWindowScrollY > 0 && window.scrollY !== prevWindowScrollY) {
          window.scrollTo(0, prevWindowScrollY);
        }
      }
    }, [value, minHeight]);

    return (
      <div
        className={cn(
          'w-full flex flex-col',
          marginVariant === 'dock' ? 'lg:flex-row items-start gap-4' : 'items-stretch gap-3',
          className
        )}
      >
        {/* MAIN DUAL-LAYER ZERO-DRIFT CANVAS */}
        <div className="flex-1 w-full space-y-2">
          <div
            ref={containerRef}
            data-testid="narrative-script-input-container"
            style={{ minHeight, overflow: 'clip' }}
            className={cn(
              'relative grid w-full rounded-xl bg-[#111111] border border-amber-500/35 transition-all overflow-clip',
              'focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-500/30',
              containerClassName
            )}
          >
            {/* UNDERLYING HIGHLIGHT LAYER (Pointer-events-none, strictly synced typography, overflow: clip avoids dead ScrollNode) */}
            <div
              ref={highlightLayerRef}
              aria-hidden="true"
              data-testid="narrative-script-input-highlight-layer"
              style={{
                ...resolvedStyles,
                gridArea: '1 / 1 / 2 / 2',
                overflow: 'clip',
              }}
              className="z-10 pointer-events-none text-white w-full select-none overflow-clip"
            >
              {tokens.length === 0 ? null : (
                tokens.map((token: string, idx: number) => {
                  const clean = token.toLowerCase();
                  const matchingAnchor = !hideAnchors
                    ? dominantAnchors.find((a) => a.word.toLowerCase() === clean)
                    : null;
                  const isAnchor = Boolean(matchingAnchor);
                  const anchorModality = matchingAnchor?.type;
                  const isPulsed =
                    isAnchor &&
                    pulsedWord !== null &&
                    matchingAnchor?.word.toLowerCase() === pulsedWord;

                  return (
                    <span
                      key={`${token}-${idx}`}
                      data-token-index={idx}
                      data-anchor-word={isAnchor ? clean : undefined}
                      data-anchor-modality={anchorModality}
                      className={cn(
                        'px-0 mx-0 font-normal',
                        isAnchor && 'border-b-2 transition-colors duration-300',
                        isAnchor &&
                          anchorModality === 'soundscape' &&
                          'border-sky-400/80 bg-sky-500/15 text-sky-100',
                        isAnchor &&
                          anchorModality === 'visual' &&
                          'border-emerald-400/80 bg-emerald-500/15 text-emerald-100',
                        isAnchor &&
                          anchorModality === 'aroma' &&
                          'border-amber-400/80 bg-amber-500/15 text-amber-100',
                        isPulsed && 'z-30 ring-2 ring-offset-0 transition-all duration-200',
                        isPulsed &&
                          pulsedModality === 'soundscape' &&
                          'ring-sky-400 bg-sky-400/30 text-white shadow-[0_0_20px_rgba(56,189,248,0.8)]',
                        isPulsed &&
                          pulsedModality === 'visual' &&
                          'ring-emerald-400 bg-emerald-400/30 text-white shadow-[0_0_20px_rgba(16,185,129,0.8)]',
                        isPulsed &&
                          pulsedModality === 'aroma' &&
                          'ring-amber-400 bg-amber-400/30 text-white shadow-[0_0_20px_rgba(245,158,11,0.8)]'
                      )}
                    >
                      {token}
                    </span>
                  );
                })
              )}
            </div>

            {/* TOP INTERACTIVE TEXTAREA (Guardrail 2: iOS inertial scroll & Extension Shields) */}
            <textarea
              ref={textareaRef}
              data-testid={dataTestId}
              value={value}
              onChange={handleTextareaChange}
              placeholder={placeholder}
              spellCheck={true}
              autoCorrect="on"
              autoCapitalize="sentences"
              lang={language}
              rows={rows}
              disabled={disabled}
              readOnly={readOnly}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onKeyDown={onKeyDown}
              data-enable-grammarly="false"
              data-gramm="false"
              data-gramm_editor="false"
              onScroll={(e) => {
                if (highlightLayerRef.current) {
                  highlightLayerRef.current.scrollTop = e.currentTarget.scrollTop;
                  highlightLayerRef.current.scrollLeft = e.currentTarget.scrollLeft;
                }
              }}
              aria-label={ariaLabel}
              style={{
                ...resolvedStyles,
                gridArea: '1 / 1 / 2 / 2',
                color: value ? 'transparent' : 'inherit',
                caretColor,
                overflow: 'clip',
                overscrollBehavior: 'auto',
                touchAction: 'pan-y',
              }}
              className={cn(
                'relative z-20 w-full resize-none bg-transparent outline-none focus:outline-none select-text touch-pan-y overflow-clip',
                'selection:bg-amber-500/30 selection:text-amber-200',
                'placeholder:text-stone-500 placeholder:italic',
                disabled && 'opacity-50 cursor-not-allowed',
                textareaClassName
              )}
            />
          </div>

          {/* Collapsible Mobile Scribe Badge */}
          {marginVariant === 'drawer' && (
            <div className="flex items-center justify-between text-xs font-mono pt-1">
              <button
                type="button"
                data-testid="toggle-scribes-margin-btn"
                onClick={() => setIsMarginOpen(!isMarginOpen)}
                title={isMarginOpen ? "Close Scribe's Margin drawer" : "Open Scribe's Margin & Cadence HUD drawer"}
                className={cn(
                  "px-2.5 py-1 rounded-xl border flex items-center gap-1.5 transition cursor-pointer font-bold",
                  isMarginOpen
                    ? "bg-purple-500/25 text-purple-200 border-purple-400/80 shadow-sm shadow-purple-500/20"
                    : "bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border-purple-500/30"
                )}
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                <span>
                  {suggestions.length > 0
                    ? `✨ ${suggestions.length} Scribe Note${suggestions.length > 1 ? 's' : ''}`
                    : '✨ Scribe Clean'}
                </span>
                <span className="text-[10px] text-purple-400/80 font-normal ml-0.5">
                  {isMarginOpen ? '▲ Close' : '▼ Open Margin'}
                </span>
              </button>

              <span className="text-[11px] text-stone-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>~{Math.max(metrics.estimatedSpokenSeconds, 0)}s spoken</span>
              </span>
            </div>
          )}
        </div>

        {/* SCRIBE'S MARGIN (Desktop Dock or Collapsible Full-Width Drawer) */}
        {(showScribesMargin || (marginVariant === 'drawer' && isMarginOpen)) && (
          <div
            className={cn(
              marginVariant === 'drawer'
                ? 'w-full pt-1'
                : 'w-full lg:w-[280px] shrink-0'
            )}
          >
            <ScribesMargin
              metrics={metrics}
              suggestions={suggestions}
              scriptText={value}
              onApplySuggestion={applySuggestion}
              onInsertCadenceMarker={insertCadenceMarker}
              onSplitBreathRun={splitBreathRun}
              onClearCadenceMarkers={clearMarkers}
              variant={marginVariant}
              isOpen={isMarginOpen}
              onClose={marginVariant === 'drawer' ? () => setIsMarginOpen(false) : undefined}
            />
          </div>
        )}
      </div>
    );
  }
);

NarrativeScriptInput.displayName = 'NarrativeScriptInput';

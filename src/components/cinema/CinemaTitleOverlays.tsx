'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Film, MapPin, CalendarDays, Sparkles, SkipForward } from 'lucide-react';

export interface RawCinemaSlateInput {
  title?: string | null;
  chapterTitle?: string | null;
  sceneNumber?: number | null;
  location?: string | null;
  country?: string | null;
  year?: string | number | null;
  age?: number | string | null;
  narratorName?: string | null;
  backdropUrl?: string | null;
  hasBurnedInTitleSlate?: boolean;
}

export interface NormalisedCinemaSlateMeta {
  title: string;
  chapterOverline: string;
  locationLabel: string | null;
  yearLabel: string | null;
  ageLabel: string | null;
  coordinatesLine: string | null;
  narratorName: string | null;
  narratorAttribution: string | null;
  backdropImageUrl: string | null;
  hasBurnedInTitleSlate: boolean;
}

const INVALID_META_TOKENS = new Set([
  '',
  'none',
  '-',
  '--',
  'undefined',
  'null',
  'n/a',
  'unknown',
  'date unknown',
]);

export function cleanSlateToken(value?: string | number | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (INVALID_META_TOKENS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

export function isStaticImageBackdropUrl(url?: string | null): boolean {
  const cleaned = cleanSlateToken(url);
  if (!cleaned) return false;
  const pathPart = cleaned.split('?')[0].toLowerCase();
  if (/\.(webm|mp4|mov|ogg|mp3|wav|m4a)$/.test(pathPart)) return false;
  return true;
}

export function normaliseCinemaSlateMeta(input: RawCinemaSlateInput): NormalisedCinemaSlateMeta {
  const title = cleanSlateToken(input.title) || 'Family Memory';
  const rawChapter = cleanSlateToken(input.chapterTitle);
  const sceneNum =
    typeof input.sceneNumber === 'number' && Number.isFinite(input.sceneNumber) && input.sceneNumber > 0
      ? input.sceneNumber
      : null;

  const chapterOverline = rawChapter
    ? sceneNum && !/scene\s+\d+/i.test(rawChapter)
      ? `${rawChapter} • Scene ${sceneNum}`
      : rawChapter
    : sceneNum
    ? `Scene ${sceneNum} • Family Memoir`
    : 'A Memory Weaver Heirloom Film';

  const loc = cleanSlateToken(input.location);
  const country = cleanSlateToken(input.country);
  const locationParts: string[] = [];
  if (loc) locationParts.push(loc);
  if (country && (!loc || !loc.toLowerCase().includes(country.toLowerCase()))) {
    locationParts.push(country);
  }
  const locationLabel = locationParts.length > 0 ? locationParts.join(', ') : null;

  const yearLabel = cleanSlateToken(input.year);
  const rawAge = cleanSlateToken(input.age);
  const numericAge = rawAge !== null ? Number(rawAge) : NaN;
  const ageLabel =
    Number.isFinite(numericAge) && numericAge > 0
      ? `Age ${Math.round(numericAge)}`
      : rawAge && /^age\s+\d+/i.test(rawAge)
      ? rawAge
      : null;

  const coordSegments = [locationLabel, yearLabel, ageLabel].filter(Boolean) as string[];
  const coordinatesLine = coordSegments.length > 0 ? coordSegments.join(' · ') : null;

  const narratorName = cleanSlateToken(input.narratorName);
  const narratorAttribution = narratorName ? `Told by ${narratorName}` : null;

  const backdropImageUrl = isStaticImageBackdropUrl(input.backdropUrl)
    ? cleanSlateToken(input.backdropUrl)
    : null;

  return {
    title,
    chapterOverline,
    locationLabel,
    yearLabel,
    ageLabel,
    coordinatesLine,
    narratorName,
    narratorAttribution,
    backdropImageUrl,
    hasBurnedInTitleSlate: Boolean(input.hasBurnedInTitleSlate),
  };
}

export function formatSpokenSlateCueText(input: RawCinemaSlateInput): string {
  const meta = normaliseCinemaSlateMeta(input);
  const contextParts = [meta.locationLabel, meta.yearLabel].filter(Boolean);
  if (contextParts.length > 0) {
    return `${meta.title} — ${contextParts.join(', ')}.`;
  }
  return `${meta.title}.`;
}

export type CinemaPreRollPhase = 'idle' | 'preroll' | 'dissolving' | 'playing';

export interface UseCinemaPreRollOptions {
  sessionKey: string;
  isOpen?: boolean;
  hasBurnedInTitleSlate?: boolean;
  preRollDurationMs?: number;
  crossDissolveMs?: number;
  getMediaElement: () => HTMLMediaElement | null;
  onPlaybackStateChange?: (isPlaying: boolean) => void;
}

export function useCinemaPreRollController({
  sessionKey,
  isOpen = true,
  hasBurnedInTitleSlate = false,
  preRollDurationMs = 3000,
  crossDissolveMs = 400,
  getMediaElement,
  onPlaybackStateChange,
}: UseCinemaPreRollOptions) {
  const [phase, setPhase] = useState<CinemaPreRollPhase>('idle');
  const phaseRef = useRef<CinemaPreRollPhase>('idle');
  const hasShownPreRollRef = useRef<boolean>(false);
  const dissolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedMutedRef = useRef<boolean | null>(null);

  const updatePhase = useCallback((next: CinemaPreRollPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (dissolveTimerRef.current) {
      clearTimeout(dissolveTimerRef.current);
      dissolveTimerRef.current = null;
    }
    if (endTimerRef.current) {
      clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
    }
  }, []);

  const restoreMutedIfNeeded = useCallback((media: HTMLMediaElement | null) => {
    if (media && savedMutedRef.current !== null) {
      media.muted = savedMutedRef.current;
      savedMutedRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimers();
    hasShownPreRollRef.current = false;
    savedMutedRef.current = null;
    updatePhase('idle');
  }, [sessionKey, isOpen, clearTimers, updatePhase]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const startActualMedia = useCallback(() => {
    const media = getMediaElement();
    restoreMutedIfNeeded(media);
    if (media) {
      const playPromise = media.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          updatePhase('idle');
          onPlaybackStateChange?.(false);
        });
      }
    }
    onPlaybackStateChange?.(true);
  }, [getMediaElement, onPlaybackStateChange, restoreMutedIfNeeded, updatePhase]);

  const skipPreRoll = useCallback(() => {
    clearTimers();
    hasShownPreRollRef.current = true;
    updatePhase('playing');
    startActualMedia();
  }, [clearTimers, startActualMedia, updatePhase]);

  const triggerPlay = useCallback(() => {
    const media = getMediaElement();
    const isNearStart = !media || !(media.currentTime > 0.5);
    const shouldRunPreRoll =
      !hasShownPreRollRef.current && !hasBurnedInTitleSlate && isNearStart;

    if (!shouldRunPreRoll) {
      clearTimers();
      updatePhase('playing');
      startActualMedia();
      return;
    }

    hasShownPreRollRef.current = true;
    clearTimers();
    updatePhase('preroll');
    onPlaybackStateChange?.(true);

    // Synchronous mobile gesture unlock: prime the media element muted at t=0ms so
    // iOS Safari / Android Chrome retain user-gesture playback authority across the 3.0s slate.
    if (media) {
      savedMutedRef.current = media.muted;
      media.muted = true;
      try {
        const unlockPromise = media.play();
        if (unlockPromise && typeof unlockPromise.then === 'function') {
          unlockPromise
            .then(() => {
              if (phaseRef.current === 'preroll') {
                media.pause();
                try {
                  media.currentTime = 0;
                } catch {}
              }
              restoreMutedIfNeeded(media);
            })
            .catch(() => {
              restoreMutedIfNeeded(media);
            });
        } else {
          media.pause();
          restoreMutedIfNeeded(media);
        }
      } catch {
        restoreMutedIfNeeded(media);
      }
    }

    const dissolveDelay = Math.max(0, preRollDurationMs - crossDissolveMs);
    dissolveTimerRef.current = setTimeout(() => {
      updatePhase('dissolving');
      startActualMedia();
    }, dissolveDelay);

    endTimerRef.current = setTimeout(() => {
      updatePhase('playing');
    }, preRollDurationMs);
  }, [
    clearTimers,
    crossDissolveMs,
    getMediaElement,
    hasBurnedInTitleSlate,
    onPlaybackStateChange,
    preRollDurationMs,
    restoreMutedIfNeeded,
    startActualMedia,
    updatePhase,
  ]);

  const pausePlayback = useCallback(() => {
    clearTimers();
    const media = getMediaElement();
    restoreMutedIfNeeded(media);
    if (media) {
      media.pause();
    }
    updatePhase('idle');
    onPlaybackStateChange?.(false);
  }, [clearTimers, getMediaElement, onPlaybackStateChange, restoreMutedIfNeeded, updatePhase]);

  const resetSessionForReplay = useCallback(() => {
    clearTimers();
    hasShownPreRollRef.current = false;
    updatePhase('idle');
  }, [clearTimers, updatePhase]);

  return {
    phase,
    isPreRollVisible: phase === 'preroll' || phase === 'dissolving',
    triggerPlay,
    skipPreRoll,
    pausePlayback,
    resetSessionForReplay,
  };
}

export function toggleStageFullscreen(
  stageEl: HTMLElement | null,
  fallbackVideoEl?: HTMLVideoElement | null
): void {
  if (typeof document === 'undefined') return;
  const docAny = document as any;
  const activeFs = document.fullscreenElement || docAny.webkitFullscreenElement;

  if (activeFs) {
    if (typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    } else if (typeof docAny.webkitExitFullscreen === 'function') {
      docAny.webkitExitFullscreen();
    }
    return;
  }

  if (stageEl && typeof stageEl.requestFullscreen === 'function') {
    const req = stageEl.requestFullscreen();
    if (req && typeof req.catch === 'function') {
      req.catch(() => {
        if (fallbackVideoEl && typeof (fallbackVideoEl as any).webkitEnterFullscreen === 'function') {
          (fallbackVideoEl as any).webkitEnterFullscreen();
        }
      });
    }
    return;
  }

  if (stageEl && typeof (stageEl as any).webkitRequestFullscreen === 'function') {
    (stageEl as any).webkitRequestFullscreen();
    return;
  }

  if (fallbackVideoEl && typeof (fallbackVideoEl as any).webkitEnterFullscreen === 'function') {
    (fallbackVideoEl as any).webkitEnterFullscreen();
  }
}

export interface CinemaTitleOverlaysProps {
  meta: RawCinemaSlateInput;
  phase: CinemaPreRollPhase;
  isPlaying: boolean;
  currentTime: number;
  onSkipPreRoll: () => void;
  showTopMarquee?: boolean;
  marqueeClassName?: string;
  lowerThirdClassName?: string;
  skipIntroClassName?: string;
}

export const CinemaTitleOverlays: React.FC<CinemaTitleOverlaysProps> = ({
  meta: rawMeta,
  phase,
  isPlaying,
  currentTime,
  onSkipPreRoll,
  showTopMarquee = true,
  marqueeClassName = 'top-5 inset-x-16 sm:inset-x-40',
  lowerThirdClassName = 'bottom-40 left-5 sm:left-8',
  skipIntroClassName = 'top-3 right-3 sm:top-5 sm:right-5',
}) => {
  const meta = useMemo(() => normaliseCinemaSlateMeta(rawMeta), [rawMeta]);

  const showPreRoll = phase === 'preroll' || phase === 'dissolving';
  const showLowerThird =
    !showPreRoll &&
    isPlaying &&
    currentTime >= 1.2 &&
    currentTime <= 6.2;

  const dimMarquee = isPlaying && !showPreRoll && currentTime > 7;

  return (
    <>
      {/* 1. Top Cinema Stage Marquee (Eliminates bare dark void & preserves title context) */}
      {showTopMarquee && !showPreRoll && (
        <div
          data-testid="HS_CINEMA_TOP_MARQUEE"
          data-hotspot-id="HS_CINEMA_TOP_MARQUEE"
          className={`absolute ${marqueeClassName} z-30 pointer-events-none flex flex-col items-center text-center transition-opacity duration-700 ${
            dimMarquee ? 'opacity-35 group-hover:opacity-95' : 'opacity-95'
          }`}
        >
          <div className="inline-flex flex-col items-center px-4 py-2 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-amber-500/25 shadow-[0_8px_32px_rgba(0,0,0,0.55)] max-w-full">
            <span className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.28em] text-amber-300/90 truncate max-w-[72vw] sm:max-w-lg">
              {meta.chapterOverline}
            </span>
            <h3 className="text-sm sm:text-lg font-serif italic text-white leading-snug truncate max-w-[76vw] sm:max-w-xl">
              {meta.title}
            </h3>
            {(meta.coordinatesLine || meta.narratorAttribution) && (
              <p className="text-[10px] font-mono text-stone-300/85 truncate max-w-[74vw] sm:max-w-lg mt-0.5">
                {[meta.coordinatesLine, meta.narratorAttribution].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 2. 3.0s Heirloom Pre-Roll Opening Title Slate */}
      {showPreRoll && (
        <div
          data-testid="HS_CINEMA_PREROLL_SLATE"
          data-hotspot-id="HS_CINEMA_PREROLL_SLATE"
          role="region"
          aria-label={`Opening title card: ${meta.title}`}
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-0 z-40 flex flex-col items-center justify-center p-6 sm:p-10 text-center overflow-hidden select-none transition-opacity duration-500 ${
            phase === 'dissolving' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Blurred Archival Photo / Poster Backdrop with Solid Base & Obsidian Fallback */}
          <div className="absolute inset-0 bg-slate-950 pointer-events-none" />
          {meta.backdropImageUrl ? (
            <>
              <img
                src={meta.backdropImageUrl}
                alt=""
                aria-hidden="true"
                data-testid="HS_CINEMA_PREROLL_BACKDROP_IMG"
                className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-40 pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/75 to-slate-950/95 pointer-events-none" />
            </>
          ) : (
            <div
              data-testid="HS_CINEMA_PREROLL_OBSIDIAN_FALLBACK"
              className="absolute inset-0 bg-gradient-to-br from-slate-950 via-stone-950 to-amber-950/35 pointer-events-none"
            />
          )}

          {/* Subtle Radial Candlelight Glow & Filmic Hairline Frame */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-500/15 via-transparent to-transparent pointer-events-none" />
          <div className="absolute inset-2.5 sm:inset-6 rounded-2xl border border-amber-400/20 pointer-events-none" />

          {/* Centre Heirloom Typography Stack */}
          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center space-y-1.5 sm:space-y-4 px-2">
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[8px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.22em] sm:tracking-[0.3em] max-w-full">
              <Film className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">{meta.chapterOverline}</span>
            </div>

            <h2 className="text-xl sm:text-4xl md:text-5xl font-serif italic text-white tracking-wide leading-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]">
              {meta.title}
            </h2>

            <div className="h-px w-12 sm:w-16 bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />

            {meta.coordinatesLine && (
              <p className="text-[10px] sm:text-sm font-mono font-semibold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-amber-200/95 flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
                {meta.locationLabel && <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />}
                {!meta.locationLabel && meta.yearLabel && (
                  <CalendarDays className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />
                )}
                <span>{meta.coordinatesLine}</span>
              </p>
            )}

            {meta.narratorAttribution && (
              <p className="text-[11px] sm:text-sm font-serif italic text-stone-300">
                {meta.narratorAttribution}
              </p>
            )}
          </div>

          {/* Skip Intro Trigger (Top-Right clear of centre credits & bottom stage controls) */}
          <button
            type="button"
            data-testid="HS_CINEMA_SKIP_INTRO_BTN"
            data-hotspot-id="HS_CINEMA_SKIP_INTRO_BTN"
            onClick={(e) => {
              e.stopPropagation();
              onSkipPreRoll();
            }}
            className={`absolute ${skipIntroClassName} z-20 min-h-[34px] sm:min-h-[40px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-slate-950/90 hover:bg-slate-900 border border-amber-400/45 text-amber-200 hover:text-white text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-lg`}
          >
            <span>Skip Intro</span>
            <SkipForward className="w-3.5 h-3.5 text-amber-400" />
          </button>
        </div>
      )}

      {/* 3. 5.0s Documentary Lower-Third Chyron */}
      {showLowerThird && (
        <div
          data-testid="HS_CINEMA_LOWER_THIRD"
          data-hotspot-id="HS_CINEMA_LOWER_THIRD"
          className={`absolute ${lowerThirdClassName} z-30 max-w-[82%] sm:max-w-md pointer-events-none animate-in fade-in slide-in-from-left-4 duration-500`}
        >
          <div className="flex items-stretch rounded-xl bg-slate-950/80 backdrop-blur-md border border-amber-500/30 shadow-2xl overflow-hidden">
            <div className="w-1 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-600 shrink-0" />
            <div className="px-3.5 py-2.5 text-left space-y-0.5 min-w-0">
              <p className="text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.22em] text-amber-300 truncate">
                {meta.narratorName || meta.chapterOverline}
              </p>
              <p className="text-xs sm:text-sm font-serif italic text-white truncate">
                {meta.title}
              </p>
              {meta.coordinatesLine && (
                <p className="text-[10px] font-mono text-stone-300/90 truncate">
                  {meta.coordinatesLine}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export interface SpokenSlatePrompterCueProps {
  meta: RawCinemaSlateInput;
  enabled: boolean;
  onToggle: (nextEnabled: boolean) => void;
  isLeadInHolding?: boolean;
  compact?: boolean;
}

export const SpokenSlatePrompterCue: React.FC<SpokenSlatePrompterCueProps> = ({
  meta,
  enabled,
  onToggle,
  isLeadInHolding = false,
  compact = false,
}) => {
  const normalisedMeta = useMemo(() => normaliseCinemaSlateMeta(meta), [meta]);
  const spokenLine = useMemo(() => formatSpokenSlateCueText(meta), [meta]);
  const [isPopoutOpen, setIsPopoutOpen] = useState(false);

  useEffect(() => {
    if (!isPopoutOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsPopoutOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPopoutOpen]);

  return (
    <>
      <div
        data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_HEADER"
        data-hotspot-id="HS_TELEPROMPTER_SPOKEN_SLATE_HEADER"
        className={`not-italic font-sans rounded-xl border transition-all select-none ${
          enabled
            ? isLeadInHolding
              ? 'bg-amber-950/65 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.28)]'
              : 'bg-amber-950/30 border-amber-500/35'
            : 'bg-zinc-950/50 border-white/10 opacity-80'
        } ${compact ? 'px-2.5 py-1.5 mb-2.5' : 'px-3 py-2 mb-3'}`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300 shrink-0">
              <span aria-hidden="true" className="text-amber-400 text-xs">🎬</span>
              <span>{isLeadInHolding ? 'Speak Now (2.5s):' : 'Slate:'}</span>
            </span>

            {enabled ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPopoutOpen(true);
                }}
                title={`${spokenLine} — Click to pop out full Opening Slate cue card`}
                className="min-w-0 flex-1 text-left truncate bg-transparent border-0 p-0 cursor-pointer group/slate-line"
              >
                <span
                  data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_LINE"
                  className={`${
                    compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                  } font-serif italic text-amber-100 group-hover/slate-line:text-white leading-snug truncate block transition-colors`}
                >
                  &ldquo;{spokenLine}&rdquo;
                </span>
              </button>
            ) : (
              <span className="text-[11px] font-mono text-zinc-400 truncate">
                Optional Spoken Opening Slate (Muted)
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_BTN"
              data-hotspot-id="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_BTN"
              aria-expanded={isPopoutOpen}
              onClick={(e) => {
                e.stopPropagation();
                setIsPopoutOpen(true);
              }}
              title="Open full Spoken Opening Slate in a Pop-Out cue box"
              className="min-h-[30px] px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider border border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/25 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3 h-3 text-amber-300 shrink-0"
              >
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
              <span>Pop Out</span>
            </button>

            <button
              type="button"
              data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_TOGGLE"
              data-hotspot-id="HS_TELEPROMPTER_SPOKEN_SLATE_TOGGLE"
              onClick={(e) => {
                e.stopPropagation();
                onToggle(!enabled);
              }}
              aria-pressed={enabled}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                enabled
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 hover:bg-amber-400/30'
                  : 'bg-white/5 border-white/15 text-zinc-400 hover:text-white'
              }`}
            >
              {enabled ? 'Speak Title: ON' : 'Speak Title: OFF'}
            </button>
          </div>
        </div>
      </div>

      {isPopoutOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_BACKDROP"
            onClick={() => setIsPopoutOpen(false)}
            className="fixed inset-0 z-[10045] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Optional Spoken Opening Slate"
              data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CARD"
              onClick={(e) => e.stopPropagation()}
              className="w-[92vw] max-w-xl max-h-[calc(100vh-48px)] overflow-y-auto rounded-3xl bg-slate-950/95 backdrop-blur-2xl border border-amber-400/40 shadow-[0_24px_80px_rgba(0,0,0,0.9)] p-5 sm:p-6 text-left not-italic font-sans space-y-4 select-none"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-3">
                <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-amber-300">
                  <Film className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Optional Spoken Opening Slate</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggle(!enabled)}
                    aria-pressed={enabled}
                    className={`min-h-[32px] px-3 py-1 rounded-xl text-[10px] font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 hover:bg-amber-400/30'
                        : 'bg-white/5 border-white/15 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {enabled ? 'Speak Title: ON' : 'Speak Title: OFF'}
                  </button>

                  <button
                    type="button"
                    data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_CLOSE"
                    onClick={() => setIsPopoutOpen(false)}
                    aria-label="Close Opening Slate Pop-Out"
                    className="min-h-[32px] px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-zinc-300 hover:text-white text-[10px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3.5 h-3.5"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                    <span>Close</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-gradient-to-br from-amber-950/45 via-slate-950 to-stone-950 border border-amber-500/30 p-4 sm:p-5 space-y-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-widest max-w-full">
                  <span className="truncate">{normalisedMeta.chapterOverline}</span>
                </div>

                <p
                  data-testid="HS_TELEPROMPTER_SPOKEN_SLATE_POPOUT_TEXT"
                  className="text-xl sm:text-2xl font-serif italic text-amber-50 leading-relaxed break-words"
                >
                  &ldquo;{spokenLine}&rdquo;
                </p>

                {(normalisedMeta.coordinatesLine || normalisedMeta.narratorAttribution) && (
                  <p className="text-xs font-mono text-amber-200/85 flex items-center gap-1.5 flex-wrap pt-1 border-t border-amber-400/15">
                    {normalisedMeta.locationLabel && (
                      <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span>
                      {[normalisedMeta.coordinatesLine, normalisedMeta.narratorAttribution]
                        .filter(Boolean)
                        .join(' • ')}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs text-zinc-300 leading-relaxed">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p>
                  {enabled
                    ? 'When you start recording, speak this opening line calmly, pause for one gentle breath, and then begin reading your memoir story below. This spoken cue never alters your printed memoir prose.'
                    : 'Spoken Opening Slate is currently muted. Toggle "Speak Title: ON" above if you would like a 2.5-second lead-in pause to introduce your scene aloud.'}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

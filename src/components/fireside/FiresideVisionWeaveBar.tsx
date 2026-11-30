'use client';

/**
 * 🎬 Fireside Act II: 5-Vision Sync Pill Strip & 1-Tap Crown Weave Bar (MW-446)
 *
 * Brings Desktop Soundstage's 5-Vision Synthesis Ceremony (`SelectionDeck` / `ProductionDeck`)
 * to Mobile Fireside (`Act II: Weave`) as an ergonomic thumb-friendly horizontal pill strip:
 *   - 1-tap `✨ Weave Story` (`generateDraftOptions`) auto-applies `05 The Memory Weave ★` in-place
 *   - 0ms instant switching across `[↺ Original] [01 Polished] [02 Soul-Print] [03 Atmospheric] [04 Flow] [05 Memory Weave ★]`
 *   - 100% bidirectional lockstep with Desktop Soundstage (`productionTakes`, `aiTakes`, `activeVision`, `activeVisionLabel`, `structuredScript`)
 *   - Rule 11 (`stripScreenplayCues`), Rule 12 (0ms optimistic UI), Rule 20 (British English orthography)
 */

import React from 'react';
import { Loader2, RotateCcw, Sparkles, Crown, Check } from 'lucide-react';
import { stripScreenplayCues } from '@/lib/sanitizer';
import { enforceBritishEnglish } from '@/lib/dictionary/diasporaVoiceShield';

export type SoundstageVisionKey = 'original' | 'soul' | 'sensory' | 'cinematic' | 'master';

export interface FiresideVisionTake {
  visionType: string;
  visionFocus: string;
  cleanScript: string;
  stageDirections: Array<{
    type: 'visual' | 'audio' | 'beat';
    content: string;
    timecode?: string;
  }>;
  beatSheet: string[];
  preFlightBrief: {
    sensoryAnchors: string[];
    vocalInstructions: string[];
    heroMoment: string;
  };
  temporalSummary?: string;
  soundtrackUrl?: string;
}

export interface FiresideSceneVisionDeck {
  productionTakes: FiresideVisionTake[];
  aiTakes?: {
    poetic: string;
    direct: string;
    nostalgic: string;
    master: string;
  };
  preWeaveOriginalDraft?: string;
  originalHook?: string;
  activeVision?: string;
  activeVisionLabel?: string;
  structuredScript?: FiresideVisionTake | null;
}

export interface PersistVisionSelectionPayload {
  prose: string;
  originalHook: string;
  preWeaveOriginalDraft: string;
  activeVision: string;
  activeVisionLabel: string;
  structuredScript: FiresideVisionTake | null;
  productionTakes: FiresideVisionTake[];
  aiTakes: {
    poetic: string;
    direct: string;
    nostalgic: string;
    master: string;
  };
  isProductionLocked: boolean;
}

export interface CanonicalVisionPillMeta {
  key: SoundstageVisionKey;
  indexBadge: string;
  shortLabel: string;
  canonicalTitle: string;
  defaultFocus: string;
  activeClass: string;
  idleClass: string;
}

export const CANONICAL_VISION_PILLS: CanonicalVisionPillMeta[] = [
  {
    key: 'original',
    indexBadge: '01',
    shortLabel: 'Polished',
    canonicalTitle: 'Original Polished',
    defaultFocus: 'Your authentic voice, preserved and polished.',
    activeClass:
      'bg-purple-500/25 border-purple-400 text-purple-100 ring-1 ring-purple-400/50 shadow-[0_0_14px_rgba(168,85,247,0.28)]',
    idleClass:
      'bg-stone-900/90 border-purple-500/30 text-purple-200/90 hover:border-purple-400/60 hover:text-white',
  },
  {
    key: 'soul',
    indexBadge: '02',
    shortLabel: 'Soul-Print',
    canonicalTitle: 'The Soul-Print',
    defaultFocus: 'Internal resonance, emotional truth, and family values.',
    activeClass:
      'bg-amber-500/25 border-amber-400 text-amber-100 ring-1 ring-amber-400/50 shadow-[0_0_14px_rgba(245,158,11,0.28)]',
    idleClass:
      'bg-stone-900/90 border-amber-500/30 text-amber-200/90 hover:border-amber-400/60 hover:text-white',
  },
  {
    key: 'sensory',
    indexBadge: '03',
    shortLabel: 'Atmospheric',
    canonicalTitle: 'The Atmospheric Weave',
    defaultFocus: 'Tactile texture, soundscape, and physical contrast.',
    activeClass:
      'bg-sky-500/25 border-sky-400 text-sky-100 ring-1 ring-sky-400/50 shadow-[0_0_14px_rgba(56,189,248,0.28)]',
    idleClass:
      'bg-stone-900/90 border-sky-500/30 text-sky-200/90 hover:border-sky-400/60 hover:text-white',
  },
  {
    key: 'cinematic',
    indexBadge: '04',
    shortLabel: 'Flow',
    canonicalTitle: 'The Flow',
    defaultFocus: 'Effortless spoken momentum and teleprompter cadence.',
    activeClass:
      'bg-emerald-500/25 border-emerald-400 text-emerald-100 ring-1 ring-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.28)]',
    idleClass:
      'bg-stone-900/90 border-emerald-500/30 text-emerald-200/90 hover:border-emerald-400/60 hover:text-white',
  },
  {
    key: 'master',
    indexBadge: '05',
    shortLabel: 'Memory Weave',
    canonicalTitle: 'The Memory Weave',
    defaultFocus: 'Crown master synthesis uniting soul, atmosphere, and cadence.',
    activeClass:
      'bg-gradient-to-r from-amber-500/35 to-yellow-500/25 border-amber-300 text-amber-50 ring-1 ring-amber-300/60 shadow-[0_0_18px_rgba(245,158,11,0.35)]',
    idleClass:
      'bg-amber-950/45 border-amber-400/45 text-amber-200 hover:border-amber-300 hover:text-amber-50',
  },
];

/**
 * Maps any Soundstage `visionType` or legacy key to the canonical 5-Vision key.
 * Matches `SelectionDeck.tsx:getVisionId` 1-for-1.
 */
export function mapVisionTypeToSoundstageKey(typeOrKey?: string | null): SoundstageVisionKey | null {
  if (!typeOrKey) return null;
  const raw = typeOrKey.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  if (lower === 'master' || raw.includes('Memory Weave') || raw.includes('Master') || raw.includes('Crown') || raw.includes('Fusion')) {
    return 'master';
  }
  if (lower === 'original' || raw.includes('Original') || raw.includes('Committed')) {
    return 'original';
  }
  if (lower === 'soul' || lower === 'poetic' || raw.includes('Soul') || raw.includes('Poetic')) {
    return 'soul';
  }
  if (lower === 'sensory' || lower === 'direct' || raw.includes('Atmospheric') || raw.includes('Direct')) {
    return 'sensory';
  }
  if (
    lower === 'cinematic' ||
    lower === 'nostalgic' ||
    raw.includes('Flow') ||
    raw.includes('Cadence') ||
    raw.includes('Cinematic') ||
    raw.includes('Generational')
  ) {
    return 'cinematic';
  }
  return null;
}

/**
 * Sanitises a vision script per Rule 11 (`stripScreenplayCues`) and Rule 20 (`enforceBritishEnglish`).
 */
export function sanitiseSpokenVisionScript(script?: string | null): string {
  if (!script) return '';
  return enforceBritishEnglish(stripScreenplayCues(script)).trim();
}

/**
 * Builds the Soundstage-identical 5-Vision `productionTakes` + `aiTakes` bundle from `generateDraftOptions`.
 */
export function buildCompleteFiveVisions(
  rawOriginalDraft: string,
  synthesisResult: {
    polishedOriginalHook: string;
    visions: FiresideVisionTake[];
    temporalSummary: string;
  }
): {
  productionTakes: FiresideVisionTake[];
  aiTakes: {
    poetic: string;
    direct: string;
    nostalgic: string;
    master: string;
  };
  crownTake: FiresideVisionTake;
} {
  const { polishedOriginalHook, visions, temporalSummary } = synthesisResult;

  const polishedSource =
    sanitiseSpokenVisionScript(polishedOriginalHook) ||
    sanitiseSpokenVisionScript(rawOriginalDraft);

  const originalVision: FiresideVisionTake = {
    visionType: 'Original Polished',
    visionFocus: 'Your authentic voice, preserved and polished.',
    cleanScript: polishedSource,
    stageDirections: [],
    beatSheet: ['Original Dictation'],
    preFlightBrief: {
      sensoryAnchors: ['Your Voice'],
      vocalInstructions: ['Speak naturally'],
      heroMoment: 'Your authentic memory',
    },
    temporalSummary,
  };

  const sanitisedVisions: FiresideVisionTake[] = (visions || []).map((v) => ({
    ...v,
    cleanScript: sanitiseSpokenVisionScript(v.cleanScript),
    temporalSummary,
  }));

  const completeDrafts: FiresideVisionTake[] = [originalVision, ...sanitisedVisions];

  const findByKey = (targetKey: SoundstageVisionKey): FiresideVisionTake | undefined =>
    completeDrafts.find((v) => mapVisionTypeToSoundstageKey(v.visionType) === targetKey);

  const aiTakes = {
    poetic: findByKey('soul')?.cleanScript || '',
    direct: findByKey('sensory')?.cleanScript || '',
    nostalgic: findByKey('cinematic')?.cleanScript || '',
    master: findByKey('master')?.cleanScript || '',
  };

  const crownTake =
    findByKey('master') ||
    sanitisedVisions[sanitisedVisions.length - 1] ||
    originalVision;

  return {
    productionTakes: completeDrafts,
    aiTakes,
    crownTake,
  };
}

/**
 * Resolves the raw pre-weave original draft for `↺ Original`, even if a scene was originally
 * woven on Desktop Soundstage where `MemoryForm` may have written the vision script into `originalHook`.
 */
export function resolveRevertibleOriginalDraft(
  deck?: FiresideSceneVisionDeck | null,
  fallbackOriginalHook?: string
): string {
  const explicitPreWeave = deck?.preWeaveOriginalDraft?.trim();
  if (explicitPreWeave) return explicitPreWeave;

  const candidateHook = (deck?.originalHook || fallbackOriginalHook || '').trim();
  const takes = deck?.productionTakes || [];

  if (candidateHook) {
    const matchesSyntheticVision = takes.some((t) => {
      const k = mapVisionTypeToSoundstageKey(t.visionType);
      return k && k !== 'original' && t.cleanScript?.trim() === candidateHook;
    });
    if (!matchesSyntheticVision) {
      return candidateHook;
    }
  }

  const originalPolishedTake = takes.find(
    (t) => mapVisionTypeToSoundstageKey(t.visionType) === 'original'
  );
  return originalPolishedTake?.cleanScript?.trim() || candidateHook;
}

export interface FiresideVisionWeaveBarProps {
  activeProse: string;
  visionDeck?: FiresideSceneVisionDeck | null;
  isWeaving: boolean;
  weavingElapsedSec?: number;
  weaveError?: string | null;
  onWeaveStory: () => void;
  onSelectVision: (key: SoundstageVisionKey, take: FiresideVisionTake) => void;
  onRevertOriginal: () => void;
}

export const FiresideVisionWeaveBar: React.FC<FiresideVisionWeaveBarProps> = ({
  activeProse,
  visionDeck,
  isWeaving,
  weavingElapsedSec = 0,
  weaveError,
  onWeaveStory,
  onSelectVision,
  onRevertOriginal,
}) => {
  const takes = visionDeck?.productionTakes || [];
  const hasVisions = takes.length > 0;
  const trimmedActive = activeProse.trim();
  const canWeave = trimmedActive.length >= 10 && !isWeaving;

  const revertibleOriginal = resolveRevertibleOriginalDraft(visionDeck);

  // Determine which pill (if any) matches the active script / activeVision
  const resolvedActiveKey: SoundstageVisionKey | 'raw_original' | null = React.useMemo(() => {
    if (!hasVisions) return null;

    // 1. If activeVision is explicitly empty/raw and prose matches revertibleOriginal, highlight ↺ Original
    const rawVisionField = (visionDeck?.activeVision || '').trim();
    if (!rawVisionField && revertibleOriginal && trimmedActive === revertibleOriginal) {
      return 'raw_original';
    }

    // 2. Match explicit activeVision key/label when prose still matches that take
    const mappedExplicit =
      mapVisionTypeToSoundstageKey(rawVisionField) ||
      mapVisionTypeToSoundstageKey(visionDeck?.activeVisionLabel);

    if (mappedExplicit) {
      const matchingTake = takes.find(
        (t) => mapVisionTypeToSoundstageKey(t.visionType) === mappedExplicit
      );
      if (matchingTake && (!trimmedActive || matchingTake.cleanScript?.trim() === trimmedActive)) {
        return mappedExplicit;
      }
    }

    // 3. Fallback exact script text match (e.g. if user tapped ↺ Original or switched on Desktop Soundstage)
    const byProseMatch = takes.find(
      (t) => t.cleanScript && t.cleanScript.trim() === trimmedActive
    );
    if (byProseMatch) {
      return mapVisionTypeToSoundstageKey(byProseMatch.visionType);
    }

    if (revertibleOriginal && trimmedActive === revertibleOriginal) {
      return 'raw_original';
    }

    return mappedExplicit;
  }, [hasVisions, takes, trimmedActive, revertibleOriginal, visionDeck?.activeVision, visionDeck?.activeVisionLabel]);

  const activePillMeta = CANONICAL_VISION_PILLS.find((p) => p.key === resolvedActiveKey);
  const activeTakeObj = takes.find(
    (t) => mapVisionTypeToSoundstageKey(t.visionType) === resolvedActiveKey
  );

  return (
    <div
      data-testid="fireside-weave-helper-cue"
      className="mb-3 p-3.5 rounded-2xl bg-gradient-to-b from-amber-500/12 via-stone-950/85 to-stone-950/90 border border-amber-500/35 text-xs text-amber-100 font-sans space-y-2.5 shadow-lg"
    >
      {/* Top Header Strip: Full-width single-line Act II label + 5 Visions Ready pill (zero multi-line wrap) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300 whitespace-nowrap shrink-0">
            Act II: Weave
          </span>
          {hasVisions && (
            <span
              data-testid="fireside-visions-synced-badge"
              className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-mono font-semibold text-emerald-300 whitespace-nowrap shrink-0"
            >
              5 Visions Ready
            </span>
          )}
        </div>

        {/* Description + 1-Tap Weave / Re-Weave Trigger */}
        <div className="flex items-center justify-between gap-2.5">
          <p className="min-w-0 flex-1 text-[11px] text-stone-300 leading-snug">
            {hasVisions
              ? activePillMeta
                ? `${activePillMeta.indexBadge} ${activePillMeta.canonicalTitle} — ${activeTakeObj?.visionFocus || activePillMeta.defaultFocus}`
                : resolvedActiveKey === 'raw_original'
                ? 'Original Draft active — tap any Vision below to compare in-place.'
                : 'Custom edited script — tap any Vision below or Re-Weave from your edits.'
              : 'Weave 5 Soundstage visions in one tap — auto-applies The Memory Weave with instant 1-tap Original revert.'}
          </p>

          <button
            type="button"
            data-testid="HS_FIRESIDE_WEAVE_STORY_BTN"
            data-hotspot-id="HS_FIRESIDE_WEAVE_STORY_BTN"
            disabled={!canWeave}
            onClick={onWeaveStory}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-stone-950 font-mono font-black text-xs inline-flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer transition-all active:scale-98 whitespace-nowrap shrink-0"
            title={
              trimmedActive.length < 10
                ? 'Write or dictate at least a sentence in Act I before weaving.'
                : hasVisions
                ? 'Synthesise a fresh set of 5 Soundstage Visions'
                : 'Synthesise 5 Soundstage Visions and apply The Memory Weave in-place'
            }
          >
            {isWeaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-stone-950 shrink-0" />
                <span>
                  Weaving…{weavingElapsedSec > 0 ? ` ${weavingElapsedSec}s` : ''}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-stone-950 shrink-0" />
                <span>{hasVisions ? 'Re-Weave' : 'Weave Story'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error Shield Notice (Non-destructive) */}
      {weaveError && (
        <div
          data-testid="fireside-weave-error-banner"
          className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[11px] font-mono text-rose-200"
        >
          {weaveError}
        </div>
      )}

      {/* Horizontal 5-Vision Pill Strip + 0ms ↺ Original Revert (Locked against accidental Act swipe via data-no-act-swipe) */}
      {hasVisions && (
        <div
          data-testid="fireside-five-vision-strip"
          data-no-act-swipe="true"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 touch-pan-x scrollbar-thin scrollbar-thumb-stone-700"
        >
          {revertibleOriginal && (
            <button
              type="button"
              data-testid="HS_FIRESIDE_VISION_REVERT_ORIGINAL"
              onClick={onRevertOriginal}
              disabled={isWeaving}
              title="Instant 0ms revert to your un-woven raw draft"
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-98 ${
                resolvedActiveKey === 'raw_original'
                  ? 'bg-stone-800 border-stone-300 text-white ring-1 ring-white/40 shadow-sm'
                  : 'bg-stone-900/90 border-stone-700 text-stone-300 hover:border-stone-500 hover:text-white'
              }`}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Original</span>
              {resolvedActiveKey === 'raw_original' && (
                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
              )}
            </button>
          )}

          {CANONICAL_VISION_PILLS.map((pill) => {
            const matchingTake = takes.find(
              (t) => mapVisionTypeToSoundstageKey(t.visionType) === pill.key
            );
            if (!matchingTake || !matchingTake.cleanScript) return null;

            const isSelected = resolvedActiveKey === pill.key;
            const isMaster = pill.key === 'master';

            return (
              <button
                key={pill.key}
                type="button"
                data-testid={`HS_FIRESIDE_VISION_PILL_${pill.key}`}
                onClick={() => onSelectVision(pill.key, matchingTake)}
                disabled={isWeaving}
                title={`${pill.indexBadge} ${pill.canonicalTitle} — ${matchingTake.visionFocus || pill.defaultFocus}`}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-98 ${
                  isSelected ? pill.activeClass : pill.idleClass
                }`}
              >
                <span className="opacity-75 text-[10px]">{pill.indexBadge}</span>
                <span>{pill.shortLabel}</span>
                {isMaster && (
                  <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                )}
                {isSelected && (
                  <Check className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Persistent Sensory Anchor Helper Cue (Preserves fireside_sync.test.ts contract & guides anchor pills below) */}
      <div className="pt-1 border-t border-amber-500/15 flex items-center justify-between gap-2 text-[11px] text-amber-200/85">
        <span>Tap a sensory pill to highlight anchor cues in your script.</span>
        {hasVisions && (
          <span className="text-[10px] font-mono text-stone-400 shrink-0">
            Synced with Soundstage
          </span>
        )}
      </div>
    </div>
  );
};

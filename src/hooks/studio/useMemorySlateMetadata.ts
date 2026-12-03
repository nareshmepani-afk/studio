'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import {
  getPartForScene,
  getSceneById,
  resolveSceneFromPromptId,
} from '@/lib/curriculum/masterStoryStructure';
import type { RawCinemaSlateInput } from '@/components/cinema/CinemaTitleOverlays';

export const PROMPTER_SLATE_STORAGE_PREFIX = 'mw_prompter_slate_';
export const PROMPTER_SLATE_PREF_KEY = 'mw_prompter_spoken_slate_enabled';

export interface PersistedPrompterSlatePayload {
  showSpokenSlate: boolean;
  slateMetadata: RawCinemaSlateInput;
}

const RESERVED_STUDIO_SEGMENTS = new Set([
  'default',
  'production',
  'fireside',
  'teleprompter-popout',
  'remote-camera',
  'new',
]);

/**
 * Resolves the authoritative memory/session identifier across `/studio/production/[id]`,
 * `?sessionId=...`, and standalone pop-out windows so `sessionId === 'default'` never
 * masks real Firestore scene titles with generic `'Family Memory'`.
 */
export function resolveEffectiveStudioSessionId(
  sessionId?: string | null,
  explicitMemoryId?: string | null
): string | null {
  const cleanExplicit = explicitMemoryId?.trim();
  if (cleanExplicit && cleanExplicit !== 'default') {
    return cleanExplicit;
  }

  const cleanSession = sessionId?.trim();
  if (cleanSession && cleanSession !== 'default') {
    return cleanSession;
  }

  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const queryCandidate =
        params.get('editMemoryId') ||
        params.get('memoryId') ||
        params.get('id') ||
        params.get('promptId') ||
        params.get('sessionId');
      if (queryCandidate && queryCandidate.trim() && queryCandidate.trim() !== 'default') {
        return queryCandidate.trim();
      }

      const prodMatch = window.location.pathname.match(/^\/studio\/production\/([^/?#]+)/i);
      if (prodMatch?.[1] && !RESERVED_STUDIO_SEGMENTS.has(prodMatch[1].toLowerCase())) {
        return decodeURIComponent(prodMatch[1]);
      }
    } catch {}
  }

  return cleanSession || null;
}

export function readPrompterSlateFromStorage(
  sessionId?: string | null
): PersistedPrompterSlatePayload | null {
  if (typeof window === 'undefined') return null;
  const resolvedId = resolveEffectiveStudioSessionId(sessionId);
  try {
    if (resolvedId) {
      const raw = window.localStorage.getItem(`${PROMPTER_SLATE_STORAGE_PREFIX}${resolvedId}`);
      if (raw) {
        return JSON.parse(raw) as PersistedPrompterSlatePayload;
      }
    }
    const pref = window.localStorage.getItem(PROMPTER_SLATE_PREF_KEY);
    if (pref !== null) {
      return {
        showSpokenSlate: pref !== 'false',
        slateMetadata: {},
      };
    }
  } catch {}
  return null;
}

export function writePrompterSlateToStorage(
  sessionId: string | null | undefined,
  payload: PersistedPrompterSlatePayload
): void {
  if (typeof window === 'undefined') return;
  const resolvedId = resolveEffectiveStudioSessionId(sessionId);
  try {
    window.localStorage.setItem(PROMPTER_SLATE_PREF_KEY, String(payload.showSpokenSlate));
    if (resolvedId) {
      window.localStorage.setItem(
        `${PROMPTER_SLATE_STORAGE_PREFIX}${resolvedId}`,
        JSON.stringify(payload)
      );
    }
  } catch {}
}

function mergeDefinedSlateFields(
  base: RawCinemaSlateInput,
  override?: RawCinemaSlateInput | null
): RawCinemaSlateInput {
  if (!override) return base;
  return {
    ...base,
    ...(override.title ? { title: override.title } : {}),
    ...(override.chapterTitle ? { chapterTitle: override.chapterTitle } : {}),
    ...(override.sceneNumber !== undefined && override.sceneNumber !== null
      ? { sceneNumber: override.sceneNumber }
      : {}),
    ...(override.location ? { location: override.location } : {}),
    ...(override.country ? { country: override.country } : {}),
    ...(override.year !== undefined && override.year !== null && String(override.year).trim() !== ''
      ? { year: override.year }
      : {}),
    ...(override.age !== undefined && override.age !== null && Number(override.age) > 0
      ? { age: override.age }
      : {}),
    ...(override.narratorName ? { narratorName: override.narratorName } : {}),
  };
}

function buildFallbackCurriculumMeta(
  sessionId?: string | null,
  fallbackAge?: number
): RawCinemaSlateInput {
  const candidateId = resolveEffectiveStudioSessionId(sessionId);

  if (candidateId === 'first_flight_rehearsal') {
    return {
      title: 'First-Flight Studio Rehearsal',
      chapterTitle: 'Soundstage Warm-Up Sandbox',
      age: fallbackAge && fallbackAge > 0 ? fallbackAge : null,
    };
  }

  if (candidateId && /einstein/i.test(candidateId)) {
    return {
      title: 'The Pocket Compass',
      chapterTitle: 'Historical Experiments (Demo)',
      location: 'Ulm, Germany',
      year: '1884',
      age: 5,
    };
  }

  const matchedScene = candidateId
    ? resolveSceneFromPromptId(candidateId) || getSceneById(candidateId)
    : undefined;
  const matchedPart = matchedScene ? getPartForScene(matchedScene.id) : undefined;

  return {
    title: matchedScene?.title || 'Family Memory',
    chapterTitle: matchedPart?.title || matchedScene?.partTitle || null,
    sceneNumber: matchedScene?.sceneNumber ?? null,
    age: fallbackAge && fallbackAge > 0 ? fallbackAge : null,
  };
}

/**
 * Read-only metadata hook for Soundstage & Popout Teleprompters.
 * Safely uses optional AuthContext (never throws in isolated unit tests without AuthProvider)
 * and resolves `/studio/production/[id]` path IDs so real scene titles, locations, and years render.
 */
export function useMemorySlateMetadata(
  sessionId?: string | null,
  fallbackAge?: number,
  explicitMeta?: RawCinemaSlateInput | null
): RawCinemaSlateInput {
  const authState = useAuth();
  const uid = authState?.user?.uid || auth?.currentUser?.uid || null;
  const narratorDisplayName = authState?.user?.displayName || null;
  const effectiveSessionId = resolveEffectiveStudioSessionId(sessionId);

  const [meta, setMeta] = useState<RawCinemaSlateInput>(() => {
    const base = buildFallbackCurriculumMeta(effectiveSessionId, fallbackAge);
    const cached = readPrompterSlateFromStorage(effectiveSessionId);
    const withCache =
      cached?.slateMetadata?.title && cached.slateMetadata.title !== 'Family Memory'
        ? mergeDefinedSlateFields(base, cached.slateMetadata)
        : base;
    return mergeDefinedSlateFields(withCache, explicitMeta);
  });

  useEffect(() => {
    const baseFallback = mergeDefinedSlateFields(
      buildFallbackCurriculumMeta(effectiveSessionId, fallbackAge),
      explicitMeta
    );

    if (
      !uid ||
      !effectiveSessionId ||
      effectiveSessionId === 'default' ||
      effectiveSessionId === 'first_flight_rehearsal'
    ) {
      setMeta((prev) => {
        const merged = mergeDefinedSlateFields(prev, baseFallback);
        const nextTitle =
          baseFallback.title && baseFallback.title !== 'Family Memory'
            ? baseFallback.title
            : prev.title || baseFallback.title;
        const nextAge = merged.age ?? baseFallback.age;
        const nextNarrator = merged.narratorName || narratorDisplayName || undefined;
        if (
          prev.title === nextTitle &&
          prev.chapterTitle === merged.chapterTitle &&
          prev.location === merged.location &&
          prev.year === merged.year &&
          prev.age === nextAge &&
          prev.narratorName === nextNarrator
        ) {
          return prev;
        }
        return {
          ...baseFallback,
          ...merged,
          title: nextTitle,
          age: nextAge,
          narratorName: nextNarrator,
        };
      });
      return;
    }

    try {
      const memRef = doc(db, 'users', uid, 'memories', effectiveSessionId);
      const unsubscribe = onSnapshot(
        memRef,
        (snap) => {
          if (!snap.exists()) {
            setMeta(
              mergeDefinedSlateFields(
                {
                  ...baseFallback,
                  narratorName: narratorDisplayName,
                },
                explicitMeta
              )
            );
            return;
          }
          const data = snap.data() as Record<string, any>;
          const promptKey = data.promptId || data.sceneId || effectiveSessionId;
          const scene =
            resolveSceneFromPromptId(promptKey) || getSceneById(promptKey);
          const part = scene ? getPartForScene(scene.id) : undefined;

          const year =
            data.dateComponents?.year ||
            data.year ||
            (typeof data.date === 'string' && /^\d{4}/.test(data.date.trim())
              ? data.date.trim().slice(0, 4)
              : null);

          const resolved: RawCinemaSlateInput = mergeDefinedSlateFields(
            {
              title: data.title || data.sceneTitle || scene?.title || baseFallback.title,
              chapterTitle:
                data.chapterTitle || part?.title || scene?.partTitle || baseFallback.chapterTitle,
              sceneNumber: scene?.sceneNumber ?? baseFallback.sceneNumber ?? null,
              location:
                data.narratorLocationAtEvent ||
                data.location ||
                data.coordinates?.location ||
                null,
              country: data.country || null,
              year,
              age:
                data.narratorAgeAtTime ||
                data.coordinates?.ageAtTime ||
                (fallbackAge && fallbackAge > 0 ? fallbackAge : null),
              narratorName:
                data.credits?.director ||
                data.credits?.starring ||
                narratorDisplayName ||
                null,
            },
            explicitMeta
          );

          setMeta(resolved);
        },
        () => {
          setMeta(
            mergeDefinedSlateFields(
              {
                ...baseFallback,
                narratorName: narratorDisplayName,
              },
              explicitMeta
            )
          );
        }
      );
      return () => unsubscribe();
    } catch {
      setMeta(
        mergeDefinedSlateFields(
          {
            ...baseFallback,
            narratorName: narratorDisplayName,
          },
          explicitMeta
        )
      );
    }
  }, [
    uid,
    effectiveSessionId,
    fallbackAge,
    narratorDisplayName,
    explicitMeta?.title,
    explicitMeta?.chapterTitle,
    explicitMeta?.sceneNumber,
    explicitMeta?.location,
    explicitMeta?.country,
    explicitMeta?.year,
    explicitMeta?.age,
    explicitMeta?.narratorName,
  ]);

  return meta;
}

/**
 * 🕰️ Scene Activity, UK Timestamp Formatter & Auto-Resume Resolver (MW-447)
 *
 * Single source of truth across Fireside Mobile (`/studio/fireside`) and Desktop Soundstage (`/studio`):
 *   1. Deterministic UK date + 24h time labels:
 *      - `Edited today, 12:21`
 *      - `Edited yesterday, 20:53`
 *      - `Edited 28 Nov, 14:10`
 *      - `Edited 14 Oct 2025, 09:15`
 *   2. Identifies genuine user-touched scenes (never empty synthetic `memoir_*` shells).
 *   3. Resolves the user's "Currently Working On" scene (prioritising most recently edited
 *      unfinished scenes over already-published Cinema scenes, falling back to `Part I · Scene 1`)
 *      and restores the exact Act (`1`–`5`) where they left off.
 */

import { MASTER_STORY_STRUCTURE, getSceneById, getPartForScene } from '@/lib/curriculum/masterStoryStructure';
import { isSceneCompleted, stripHtmlWrapper, resolveSceneDefaultScriptText } from '@/types/curriculum';
import type { UnifiedCurriculumMemory } from '@/types/curriculum';
import type { SceneAccessEvaluation } from '@/lib/curriculum/entitlements';

const UK_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const FIRESIDE_LAST_ACT_STORAGE_PREFIX = 'mw_fireside_last_act_';

/**
 * Parses a Firestore Timestamp, epoch milliseconds/seconds number, or ISO string into epoch ms.
 */
export function parseSceneTimestampMs(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    // Distinguish Unix seconds vs milliseconds
    return raw < 10_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric < 10_000_000_000 ? Math.round(numeric * 1000) : Math.round(numeric);
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  if (typeof raw === 'object') {
    const obj = raw as Record<string, any>;
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds) && obj.seconds > 0) {
      const nanosMs = typeof obj.nanoseconds === 'number' ? Math.floor(obj.nanoseconds / 1_000_000) : 0;
      return obj.seconds * 1000 + nanosMs;
    }
  }

  return null;
}

/**
 * Determines whether a memory record represents genuine user activity (persisted in Firestore
 * or edited in session) rather than an untouched synthetic `memoir_*` shell.
 */
export function hasAuthenticUserSceneActivity(mem?: Record<string, any> | null): boolean {
  if (!mem) return false;
  const id = typeof mem.id === 'string' ? mem.id : '';
  if (id.startsWith('qa_fixture_') || mem.isQATestFixture || mem.isTestFixture) {
    return false;
  }

  if (isSceneCompleted(mem as Partial<UnifiedCurriculumMemory>)) {
    return true;
  }
  if (mem.status === 'published' || mem.currentStatus === 'published') {
    return true;
  }
  if (Array.isArray(mem.productionTakes) && mem.productionTakes.length > 0) {
    return true;
  }
  if (typeof mem.activeVision === 'string' && mem.activeVision.trim().length > 0) {
    return true;
  }
  if (Array.isArray(mem.bonusNotes) && mem.bonusNotes.length > 0) {
    return true;
  }
  if (Array.isArray(mem.photos) && mem.photos.length > 0) {
    return true;
  }

  // Synthetic empty shells created by createEmptyCurriculumMemory have id 'memoir_*' and no updatedAt / lastEditedSurface
  if (id.startsWith('memoir_') && !mem.updatedAt && !mem.lastEditedSurface) {
    const sceneId = typeof mem.sceneId === 'string' ? mem.sceneId : id.replace(/^memoir_/, '');
    const defaultProse = resolveSceneDefaultScriptText(sceneId).trim();
    const cleanProse =
      stripHtmlWrapper(mem.prose) ||
      stripHtmlWrapper(mem.originalHook) ||
      stripHtmlWrapper(mem.description) ||
      '';
    if (!cleanProse || cleanProse === defaultProse) {
      return false;
    }
  }

  const cleanText =
    stripHtmlWrapper(mem.prose) ||
    stripHtmlWrapper(mem.originalHook) ||
    stripHtmlWrapper(mem.description) ||
    '';

  if (cleanText.length > 0) {
    return true;
  }

  return Boolean(!id.startsWith('memoir_') && (mem.updatedAt || mem.lastModified));
}

/**
 * Resolves the last-edited epoch ms for a user-touched memory, or null if untouched.
 */
export function resolveMemoryLastEditedMs(mem?: Record<string, any> | null): number | null {
  if (!hasAuthenticUserSceneActivity(mem)) return null;
  return (
    parseSceneTimestampMs(mem?.updatedAt) ??
    parseSceneTimestampMs(mem?.lastModified) ??
    parseSceneTimestampMs(mem?.elevatedAt) ??
    parseSceneTimestampMs(mem?.createdAt) ??
    null
  );
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Formats an epoch timestamp in clean UK 24-hour style:
 *   - `Edited today, 12:21`
 *   - `Edited yesterday, 20:53`
 *   - `Edited 28 Nov, 14:10`
 *   - `Edited 14 Oct 2025, 09:15` (when in an earlier year)
 */
export function formatUkEditedTimestamp(
  epochMs: number | null | undefined,
  nowMs: number = Date.now()
): string | null {
  if (!epochMs || !Number.isFinite(epochMs) || epochMs <= 0) return null;

  const target = new Date(epochMs);
  const now = new Date(nowMs);

  const timePart = `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;

  const targetDayStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1
  ).getTime();

  if (targetDayStart === todayStart) {
    return `Edited today, ${timePart}`;
  }
  if (targetDayStart === yesterdayStart) {
    return `Edited yesterday, ${timePart}`;
  }

  const dayNum = target.getDate();
  const monthShort = UK_MONTHS_SHORT[target.getMonth()] || 'Jan';

  if (target.getFullYear() === now.getFullYear()) {
    return `Edited ${dayNum} ${monthShort}, ${timePart}`;
  }

  return `Edited ${dayNum} ${monthShort} ${target.getFullYear()}, ${timePart}`;
}

/**
 * Convenience helper: formats a memory object's last-edited UK label directly, or null if untouched.
 */
export function formatMemoryUkEditedLabel(
  mem?: Record<string, any> | null,
  nowMs: number = Date.now()
): string | null {
  const ms = resolveMemoryLastEditedMs(mem);
  return formatUkEditedTimestamp(ms, nowMs);
}

/**
 * Persists and reads the user's last active Act (`1`–`5`) for a specific scene on Fireside.
 */
export function writeLastVisitedSceneAct(sceneId: string, actStage: 1 | 2 | 3 | 4 | 5): void {
  if (typeof window === 'undefined' || !sceneId) return;
  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('clean_slate') === 'true') return;
    localStorage.setItem(`${FIRESIDE_LAST_ACT_STORAGE_PREFIX}${sceneId}`, String(actStage));
  } catch {}
}

export function readLastVisitedSceneAct(sceneId: string): 1 | 2 | 3 | 4 | 5 | null {
  if (typeof window === 'undefined' || !sceneId) return null;
  try {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('clean_slate') === 'true' || sp.get('qa_seed')) return null;
    const raw = localStorage.getItem(`${FIRESIDE_LAST_ACT_STORAGE_PREFIX}${sceneId}`);
    const parsed = Number(raw);
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4 || parsed === 5) {
      return parsed;
    }
  } catch {}
  return null;
}

/**
 * Resolves the exact Act (`1`–`5`) where a narrator left off for a given scene.
 */
export function resolveResumeActForMemory(
  sceneId: string,
  mem?: Record<string, any> | null
): 1 | 2 | 3 | 4 | 5 {
  const storedAct = readLastVisitedSceneAct(sceneId);
  const isPublished = mem?.status === 'published' || mem?.currentStatus === 'published';
  const hasReel = isSceneCompleted(mem as Partial<UnifiedCurriculumMemory>);

  if (storedAct) {
    // Guard against restoring Act 4/5 if no reel exists yet
    if ((storedAct === 4 || storedAct === 5) && !hasReel && !isPublished) {
      return 2;
    }
    return storedAct;
  }

  if (isPublished) return 5;
  if (hasReel) return 4;
  const stage = typeof mem?.productionStage === 'number' ? mem.productionStage : 1;
  if (stage >= 3) return 3;
  if (stage === 2 || Boolean(mem?.activeVision)) return 2;
  return 1;
}

export function formatActShortLabel(actStage: 1 | 2 | 3 | 4 | 5): string {
  switch (actStage) {
    case 1:
      return 'Act I: Script';
    case 2:
      return 'Act II: Weave';
    case 3:
      return 'Act III: Record';
    case 4:
      return 'Act IV: Cut';
    case 5:
      return 'Act V: Premiere';
  }
}

export function resolveSceneActivityStatusLabel(mem?: Record<string, any> | null): string {
  if (!mem) return '✍️ Draft';
  if (mem.status === 'published' || mem.currentStatus === 'published') {
    return '🚀 In Cinema';
  }
  if (isSceneCompleted(mem as Partial<UnifiedCurriculumMemory>)) {
    return '🎬 Recorded';
  }
  if (
    (typeof mem.activeVision === 'string' && mem.activeVision.trim().length > 0) ||
    (Array.isArray(mem.productionTakes) && mem.productionTakes.length > 0) ||
    (typeof mem.productionStage === 'number' && mem.productionStage >= 2)
  ) {
    return '✨ Woven';
  }
  return '✍️ Draft';
}

export function resolveSceneCompactStatusBadge(
  mem?: Record<string, any> | null
): 'IN CINEMA' | 'RECORDED' | 'WOVEN' | 'DRAFT' {
  if (!mem) return 'DRAFT';
  if (mem.status === 'published' || mem.currentStatus === 'published') {
    return 'IN CINEMA';
  }
  if (isSceneCompleted(mem as Partial<UnifiedCurriculumMemory>)) {
    return 'RECORDED';
  }
  if (
    (typeof mem.activeVision === 'string' && mem.activeVision.trim().length > 0) ||
    (Array.isArray(mem.productionTakes) && mem.productionTakes.length > 0) ||
    (typeof mem.productionStage === 'number' && mem.productionStage >= 2)
  ) {
    return 'WOVEN';
  }
  return 'DRAFT';
}

export interface NextToTellSceneInfo {
  sceneId: string;
  sceneTitle: string;
  partRoman: string;
  sceneNumber: number;
}

export interface CurrentlyWorkingSceneInfo {
  sceneId: string;
  sceneTitle: string;
  sceneNumber: number;
  partRoman: string;
  partTitle: string;
  lastEditedMs: number;
  editedLabel: string;
  statusLabel: string;
  resumeAct: 1 | 2 | 3 | 4 | 5;
  resumeActLabel: string;
  isUnfinished: boolean;
  nextToTellScene?: NextToTellSceneInfo | null;
}

/**
 * Finds the next unlocked unfinished scene to tell after `afterSceneId` (wrapping around if needed).
 */
export function resolveNextToTellScene(
  scenesMap: Record<string, Partial<UnifiedCurriculumMemory> | undefined> | undefined | null,
  afterSceneId?: string,
  getSceneAccess?: (sceneId: string) => SceneAccessEvaluation | undefined
): NextToTellSceneInfo | null {
  const orderedScenes: Array<{
    sceneId: string;
    sceneTitle: string;
    partRoman: string;
    sceneNumber: number;
  }> = [];

  for (const part of MASTER_STORY_STRUCTURE) {
    if (part.isDemo) continue;
    const partRoman = part.title.split(':')[0]?.trim() || part.title;
    for (const scene of part.scenes) {
      orderedScenes.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        partRoman,
        sceneNumber: scene.sceneNumber,
      });
    }
  }

  if (orderedScenes.length === 0) return null;

  const startIndex = afterSceneId
    ? Math.max(0, orderedScenes.findIndex((s) => s.sceneId === afterSceneId) + 1)
    : 0;

  for (let offset = 0; offset < orderedScenes.length; offset++) {
    const candidate = orderedScenes[(startIndex + offset) % orderedScenes.length];
    if (candidate.sceneId === afterSceneId) continue;

    const access = getSceneAccess?.(candidate.sceneId);
    if (access?.isLockedPreview) continue;

    const sceneDef = getSceneById(candidate.sceneId);
    const mem = scenesMap
      ? scenesMap[candidate.sceneId] ||
        (sceneDef?.promptId ? scenesMap[sceneDef.promptId] : undefined)
      : undefined;

    const isPublished =
      mem?.status === 'published' || (mem as any)?.currentStatus === 'published';
    const hasReel = isSceneCompleted(mem as Partial<UnifiedCurriculumMemory>);
    if (!isPublished && !hasReel) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves the user's most recently worked scene across all 30 memoir scenes in pure
 * chronological `lastEditedMs` order, pairing it with its explicit status badge
 * (`✍️ Draft`, `✨ Woven`, `🎬 Recorded`, or `🚀 In Cinema`) and subtle `nextToTellScene`
 * pointer when the latest scene is already `🚀 In Cinema`.
 */
export function resolveCurrentlyWorkingScene(
  scenesMap: Record<string, Partial<UnifiedCurriculumMemory> | undefined> | undefined | null,
  getSceneAccess?: (sceneId: string) => SceneAccessEvaluation | undefined,
  nowMs: number = Date.now()
): CurrentlyWorkingSceneInfo | null {
  if (!scenesMap) return null;

  const candidates: CurrentlyWorkingSceneInfo[] = [];

  for (const part of MASTER_STORY_STRUCTURE) {
    if (part.isDemo) continue;
    for (const scene of part.scenes) {
      const mem = scenesMap[scene.id] || (scene.promptId ? scenesMap[scene.promptId] : undefined);
      if (!mem || !hasAuthenticUserSceneActivity(mem)) continue;

      const access = getSceneAccess?.(scene.id);
      if (access?.isLockedPreview) continue;

      const lastEditedMs = resolveMemoryLastEditedMs(mem);
      if (!lastEditedMs) continue;

      const editedLabel = formatUkEditedTimestamp(lastEditedMs, nowMs);
      if (!editedLabel) continue;

      const isPublished =
        mem.status === 'published' || (mem as any).currentStatus === 'published';
      const resumeAct = resolveResumeActForMemory(scene.id, mem);
      const partMeta = getPartForScene(scene.id);
      const partRoman = partMeta?.title.split(':')[0]?.trim() || `Part ${scene.partNumber}`;

      candidates.push({
        sceneId: scene.id,
        sceneTitle: getSceneById(scene.id)?.title || scene.title,
        sceneNumber: scene.sceneNumber,
        partRoman,
        partTitle: part.title,
        lastEditedMs,
        editedLabel,
        statusLabel: resolveSceneActivityStatusLabel(mem),
        resumeAct,
        resumeActLabel: formatActShortLabel(resumeAct),
        isUnfinished: !isPublished,
      });
    }
  }

  candidates.sort((a, b) => b.lastEditedMs - a.lastEditedMs);
  if (candidates.length === 0) return null;

  const top = candidates[0];
  if (!top.isUnfinished) {
    top.nextToTellScene = resolveNextToTellScene(scenesMap, top.sceneId, getSceneAccess);
  }
  return top;
}

/**
 * 🏛️ Unified Curriculum & Multi-Take Memory Contracts
 *
 * Milestone: MW-88 The Bi-Directional Memory Bridge ("Armchair Capture, Cinema Polish")
 * Canonical Anchor: C:\Users\home\studio\src\lib\curriculum\masterStoryStructure.ts
 * Constitutional Governance: C:\Users\home\studio\.agents\AGENTS.md
 * (Rule 7 Universal Non-Degradation, Rule 20 British English Orthography, Rule 26 Elder Ergonomics)
 */

import { HeirloomPhotoAttachment } from './fireside';
import { SceneCaptureStatus, getSceneById, resolveSceneFromPromptId } from '@/lib/curriculum/masterStoryStructure';
import { storyScripts } from '@/lib/storyScripts';

// ---------------------------------------------------------------------------
// 1. Origin Surfaces & Take Sources (MW-88-T7 Responsive Ergonomic Specialisation)
// ---------------------------------------------------------------------------

/**
 * Cross-Surface Provenance Metadata (MW-88-T7 Responsive Ergonomic Specialisation)
 * - 'fireside_flexible': Originated on Fireside mobile surface.
 * - 'desktop_locked': Originated or elevated on Desktop Studio Soundstage. Under MW-88-T7,
 *   this serves as informational provenance metadata while permitting universal cross-device
 *   prose editing, multi-take recording, and take discard.
 */
export type EditingAuthority = 'fireside_flexible' | 'desktop_locked';

export type SurfaceOrigin = 'fireside_mobile' | 'desktop_soundstage';

export type OriginSurface = 'fireside_mobile' | 'soundstage_desktop' | 'desktop_soundstage';

export type MemoirTakeSource = 'fireside_mobile' | 'soundstage_desktop' | 'desktop_soundstage';

export type ActIdentifier = 'act1' | 'act2' | 'act3' | 'act4';

/**
 * Emotional resonance taxonomy for storytelling scenes
 */
export type StoryMoodTag = 'joyful' | 'reflective' | 'nostalgic';

// ---------------------------------------------------------------------------
// 2. Directorial Polish & Cinema Presentation Metadata
// ---------------------------------------------------------------------------

export type ColourGradePreset =
  | 'natural'
  | 'warm_amber'
  | 'vintage_sepia'
  | 'cinematic_teal'
  | 'monochrome_noir';

export type KenBurnsIntensity = 'subtle' | 'standard' | 'dramatic';

export type VocalClarityLevel = 'natural' | 'studio_boost' | 'broadcast';

export interface DirectorialPolishMetadata {
  /** Applied musical score ID from acoustic library */
  orchestralScoreId?: string;
  /** Human-readable score title (e.g. "528Hz Solfeggio Strings") */
  orchestralScoreTitle?: string;
  /** Score background ducking volume (0.0 to 1.0) */
  orchestralScoreVolume: number;
  /** Applied colour grading filter */
  colourGradePreset: ColourGradePreset;
  /** Ken Burns pan/zoom on vintage photo attachments */
  kenBurnsEnabled: boolean;
  /** Motion intensity for photo animations */
  kenBurnsIntensity: KenBurnsIntensity;
  /** Server-side or Web Audio dynamic noise cancellation */
  audioNoiseReductionEnabled: boolean;
  /** Spoken monologue vocal EQ enhancement */
  vocalClarityLevel: VocalClarityLevel;
  /** Cloud Storage URL of the rendered 2.39:1 master reel */
  masterReelUrl?: string;
  /** Duration in seconds of the rendered master reel */
  masterReelDuration?: number;
  /** ISO timestamp when master reel was rendered and verified */
  masteredAt?: string;
}

// ---------------------------------------------------------------------------
// 3. Multi-Take Architecture
// ---------------------------------------------------------------------------

/**
 * Universal Take Lifecycle Status (MW-107)
 * - 'master': Exactly one active master reel per scene; mirrored to videoUrl/audioUrl.
 * - 'alternate': Live auxiliary take in active reel stack.
 * - 'outtake': Soft-discarded take; excluded from active reels, preserved in Cutting Room Floor.
 * - 'purged': Permanently unlinked/deleted take.
 */
export type MemoirTakeStatus = 'master' | 'alternate' | 'outtake' | 'purged';

export interface MemoirTake {
  id: string; // e.g. "take_mobile_01", "take_desktop_02"
  takeNumber: number;
  source: MemoirTakeSource;
  mediaMode: 'audio' | 'video';
  mediaUrl: string;
  storagePath?: string;
  durationSeconds: number;
  createdAt: string; // ISO 8601 string
  waveformRms?: number[];
  resolution?: string; // "720p", "1080p", "4k"
  codec?: string;
  label: string; // e.g. "Take 1 (Fireside Mobile)", "Take 2 (4K Soundstage)"
  /** Indicates whether this take is the designated master audio/video stream */
  isPreferred: boolean;
  /** Universal Take Lifecycle Status (MW-107) */
  status?: MemoirTakeStatus;
  /** Visual sequence order in selection room */
  order?: number;
  /** Directorial role designation */
  role?: 'master_cut' | 'alternate' | 'b_roll' | 'rehearsal';
  /** URL alias for backward-compatibility with legacy payloads */
  url?: string;
  /** ISO timestamp when moved to outtakes (MW-107) */
  discardedAt?: string;
}

// ---------------------------------------------------------------------------
// 4. Additive Bonus Notes & Album Attachments
// ---------------------------------------------------------------------------

export interface BonusMemoryNote {
  id: string;
  authorName: string;
  authorRole: 'storyteller' | 'producer' | 'family_member';
  text?: string;
  audioUrl?: string;
  photoUrl?: string;
  createdAt: string; // ISO 8601 string
}

// ---------------------------------------------------------------------------
// 5. Unified Curriculum Memory Contract (The Shared Cloud Spine)
// ---------------------------------------------------------------------------

export interface UnifiedCurriculumMemory {
  /** Firestore Document ID (e.g. memoir draft UUID) */
  id: string;
  /** User UID owning the memoir */
  userId: string;
  /** Canonical curriculum scene ID (e.g. "part-1-scene-2") */
  sceneId: string;
  /** Curriculum Part number (1 to 6) */
  partNumber: number;
  /** Scene index within part */
  sceneNumber: number;
  /** Human-readable scene title (e.g. "The House I Grew Up In") */
  sceneTitle: string;
  /** Primary origin surface where initial capture occurred */
  originSurface: OriginSurface;
  /** Canonical surface origin ('fireside_mobile' | 'desktop_soundstage') */
  surfaceOrigin?: SurfaceOrigin;
  /** Cross-surface editing authority ratchet ('fireside_flexible' | 'desktop_locked') */
  editingAuthority?: EditingAuthority;
  /** Epoch ms timestamp when promoted to Studio Master on Desktop Soundstage */
  elevatedAt?: number;
  /** Current state machine status in the curriculum */
  currentStatus: SceneCaptureStatus;
  /** Primary Firestore memoir lifecycle status ('draft' | 'pre-release' | 'published') */
  status?: 'draft' | 'in_progress' | 'pre-release' | 'completed' | 'published' | string;
  /** List of soundstage acts that have been visited or completed */
  actsCompleted: ActIdentifier[];
  /** Intelligent routing target when opening in Desktop Soundstage */
  smartLandingTarget: ActIdentifier;
  /** User or AI-polished prose text from Act I Scriptorium */
  prose: string;
  /** Emotional resonance mood tag ('joyful' | 'reflective' | 'nostalgic') */
  moodTag?: StoryMoodTag;
  /** Original user spoken prompt or hook (alias) */
  /** Original user spoken prompt or hook */
  originalHook?: string;
  /** Sensory catalysts extracted during speech synthesis */
  sensorySparks?: string[];
  /** Raw or edited speech-to-text transcript */
  transcriptionText?: string;
  /** Stack of all recorded takes across mobile and desktop */
  takes: MemoirTake[];
  /** Pointer to currently selected active take ID (null when all takes discarded) */
  activeTakeId: string | null;
  /** Optional direct video stream URL synced with active preferred take */
  videoUrl?: string | null;
  /** Optional direct audio stream URL synced with active preferred take */
  audioUrl?: string | null;
  /** Optional legacy/Firestore title alias */
  title?: string;
  /** Optional legacy/Firestore description alias (synchronised with prose per Rule 14) */
  description?: string;
  /** Memory coordinates: City / Venue (parity with Desktop Soundstage) */
  location?: string;
  /** Memory coordinates: Full narrator location at event */
  narratorLocationAtEvent?: string;
  /** Memory coordinates: Country / Region (parity with Desktop Soundstage) */
  country?: string;
  /** Memory mark: Year of event (parity with Desktop Soundstage) */
  year?: number | string;
  /** Memory mark: Date components (day, month, year) */
  dateComponents?: { day?: string; month?: string; year?: string };
  /** Memory mark: Narrator age at time ("I WAS") */
  narratorAgeAtTime?: number;
  /** Legacy narrator age alias */
  age?: number;
  /** Optional sensory anchors metadata */
  sensoryAnchors?: any;
  /** Optional production stage integer (1..4) */
  productionStage?: number;
  /** Optional active cinematic weave vision ID (e.g. 'memory-weave') */
  activeVision?: string;
  /** Optional active cinematic weave vision label (e.g. 'The Memory Weave') */
  activeVisionLabel?: string;
  /** Surface that performed the most recent mutation */
  lastEditedSurface?: string;
  /** Epoch ms or ISO timestamp of most recent update */
  updatedAt?: number | string;
  /** Digitised vintage photo attachments from physical album scanner */
  photos: HeirloomPhotoAttachment[];
  /** Cinema-grade directorial finishing parameters */
  directorialPolish: DirectorialPolishMetadata;
  /** Non-destructive additive notes added from mobile after soundstage master */
  bonusNotes: BonusMemoryNote[];
  /** ISO 8601 creation timestamp */
  createdAt: string;
  /** ISO 8601 last modification timestamp */
  lastModified: string;
}

export type MemoirReel = UnifiedCurriculumMemory;

// ---------------------------------------------------------------------------
// 6. Default Fallback Constructors & Helpers
// ---------------------------------------------------------------------------

export const DEFAULT_DIRECTORIAL_POLISH: DirectorialPolishMetadata = {
  orchestralScoreVolume: 0.25,
  colourGradePreset: 'warm_amber',
  kenBurnsEnabled: true,
  kenBurnsIntensity: 'standard',
  audioNoiseReductionEnabled: true,
  vocalClarityLevel: 'studio_boost',
};

export const DEFAULT_MEMORY_LOCATION = '';
export const DEFAULT_MEMORY_COUNTRY = '';
export const DEFAULT_MEMORY_YEAR: number | undefined = undefined;
export const DEFAULT_MEMORY_AGE = 0;

/**
 * Strips empty HTML wrapper tags (e.g. "<p></p>", "<p><br></p>") and normalises paragraph tags to plain text
 */
export function stripHtmlWrapper(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '<p></p>' || trimmed === '<p><br></p>') return '';
  return trimmed
    .replace(/<\/p>\s*<p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?p[^>]*>/gi, '')
    .trim();
}

/**
 * Resolves the canonical default script text for a scene/prompt so Fireside never opens blank when Soundstage has defaults.
 */
export function resolveSceneDefaultScriptText(sceneIdOrPromptId?: string | null): string {
  if (!sceneIdOrPromptId) return '';
  const normalized = sceneIdOrPromptId.trim();
  const sceneDef = resolveSceneFromPromptId(normalized) || getSceneById(normalized);
  const canonicalSceneId = sceneDef?.id || normalized;
  const promptId = sceneDef?.promptId || normalized;

  if (
    canonicalSceneId === 'part-6-scene-4' ||
    normalized === 'p23' ||
    normalized === 'p24_1' ||
    normalized === 'p24' ||
    normalized === 'part-6-scene-5'
  ) {
    return 'The importance of reflection, revisiting older entries, and looking back.';
  }

  const fromScripts = storyScripts[promptId] || storyScripts[normalized];
  if (fromScripts && fromScripts.trim()) {
    return stripHtmlWrapper(fromScripts);
  }

  if (sceneDef?.subtitle && sceneDef.subtitle.trim()) {
    return sceneDef.subtitle.trim();
  }

  return '';
}

const _unusedEndDefault = {
  _keep: true,
};

/**
 * Resolves the cross-surface EditingAuthority for a curriculum memory or legacy record.
 * - Fireside captures start as 'fireside_flexible'.
 * - Desktop editing or mastered status promotes authority to 'desktop_locked'.
 */
export function resolveEditingAuthority(
  memory?: Partial<UnifiedCurriculumMemory> | Record<string, any> | null
): EditingAuthority {
  if (!memory) {
    return 'fireside_flexible';
  }

  const rec = memory as Record<string, any>;

  // 1. Explicit editingAuthority takes highest precedence
  if (rec.editingAuthority === 'desktop_locked') {
    return 'desktop_locked';
  }
  if (rec.editingAuthority === 'fireside_flexible') {
    return 'fireside_flexible';
  }

  // 2. Explicit elevation timestamp or mastered/published/locked lifecycle flags
  if (
    typeof rec.elevatedAt === 'number' ||
    Boolean(rec.elevatedAt) ||
    rec.currentStatus === 'mastered' ||
    rec.status === 'published' ||
    rec.status === 'pre-release' ||
    rec.isProductionLocked === true ||
    Boolean(rec.directorialPolish?.masterReelUrl)
  ) {
    return 'desktop_locked';
  }

  // 3. Soundstage Act III / Act IV completion milestones
  if (
    Array.isArray(memory.actsCompleted) &&
    (memory.actsCompleted.includes('act3') || memory.actsCompleted.includes('act4'))
  ) {
    return 'desktop_locked';
  }

  // 4. Legacy surfaceOrigin / originSurface / desktop take source checks
  if (
    memory.surfaceOrigin === 'desktop_soundstage' ||
    memory.originSurface === 'soundstage_desktop' ||
    memory.originSurface === 'desktop_soundstage'
  ) {
    return 'desktop_locked';
  }

  if (
    Array.isArray(memory.takes) &&
    memory.takes.some((t: any) => t?.source === 'soundstage_desktop')
  ) {
    return 'desktop_locked';
  }

  return 'fireside_flexible';
}

/**
 * Creates an empty initial UnifiedCurriculumMemory skeleton
 */
export function createEmptyCurriculumMemory(params: {
  id: string;
  userId: string;
  sceneId: string;
  partNumber: number;
  sceneNumber: number;
  sceneTitle: string;
  originSurface: OriginSurface;
  moodTag?: StoryMoodTag;
  /** Original user spoken prompt or hook (alias) */
  prose?: string;
  description?: string;
  originalHook?: string;
  location?: string;
  narratorLocationAtEvent?: string;
  country?: string;
  year?: number | string;
  dateComponents?: { day?: string; month?: string; year?: string };
  narratorAgeAtTime?: number;
  age?: number;
}): UnifiedCurriculumMemory {
  const now = new Date().toISOString();
  const isFireside = params.originSurface === 'fireside_mobile';
  return {
    id: params.id,
    userId: params.userId,
    sceneId: params.sceneId,
    partNumber: params.partNumber,
    sceneNumber: params.sceneNumber,
    sceneTitle: params.sceneTitle,
    originSurface: params.originSurface,
    surfaceOrigin: isFireside ? 'fireside_mobile' : 'desktop_soundstage',
    editingAuthority: isFireside ? 'fireside_flexible' : 'desktop_locked',
    currentStatus: 'ready_for_action',
    actsCompleted: [],
    smartLandingTarget: 'act1',
    prose: params.prose ?? '',
    description: params.description ?? params.prose ?? '',
    originalHook: params.originalHook ?? params.description ?? params.prose ?? '',
    location: params.narratorLocationAtEvent || params.location || DEFAULT_MEMORY_LOCATION,
    narratorLocationAtEvent: params.narratorLocationAtEvent || params.location || DEFAULT_MEMORY_LOCATION,
    country: params.country && params.country !== 'none' ? params.country : DEFAULT_MEMORY_COUNTRY,
    year: params.year ?? DEFAULT_MEMORY_YEAR,
    dateComponents: params.dateComponents || (params.year ? { day: 'none', month: 'none', year: String(params.year) } : { day: 'none', month: 'none', year: 'none' }),
    narratorAgeAtTime: params.narratorAgeAtTime ?? params.age ?? DEFAULT_MEMORY_AGE,
    age: params.age ?? params.narratorAgeAtTime ?? DEFAULT_MEMORY_AGE,
    moodTag: params.moodTag,
    takes: [],
    activeTakeId: '',
    photos: [],
    directorialPolish: { ...DEFAULT_DIRECTORIAL_POLISH },
    bonusNotes: [],
    createdAt: now,
    lastModified: now,
  };
}

/**
 * Determines whether a scene has a completed media reel (MW-88-T6).
 * A reel is ONLY complete if media takes or media stream URLs actually exist.
 */
export function isSceneCompleted(memory?: Partial<UnifiedCurriculumMemory> | null): boolean {
  if (!memory) return false;
  const activeTakes = Array.isArray(memory.takes)
    ? memory.takes.filter(
        (t) =>
          t &&
          t.status !== 'outtake' &&
          t.status !== 'purged' &&
          Boolean(
            (typeof t.mediaUrl === 'string' && t.mediaUrl.trim().length > 0) ||
              (typeof (t as any).url === 'string' && (t as any).url.trim().length > 0) ||
              (typeof (t as any).videoUrl === 'string' && (t as any).videoUrl.trim().length > 0) ||
              (typeof (t as any).audioUrl === 'string' && (t as any).audioUrl.trim().length > 0)
          )
      )
    : [];
  const hasTakes = activeTakes.length > 0;
  const hasMediaUrls = Boolean(
    (typeof memory.videoUrl === 'string' && memory.videoUrl.trim().length > 0) ||
      (typeof memory.audioUrl === 'string' && memory.audioUrl.trim().length > 0)
  );
  return hasTakes || hasMediaUrls;
}


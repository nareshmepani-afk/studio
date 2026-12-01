'use client';

/**
 * 🎙️ Fireside Voice Studio — Single-Card Prompt Carousel
 *
 * Armchair-first, mobile-optimised storytelling surface designed for elderly narrators.
 * Presents one memory spark at a time, supports instant bilingual switching (English,
 * Gujarati, Punjabi, Hindi), Framer Motion swipe gestures, high-contrast typography,
 * expandable follow-up inquiry drawer, and physical album photo digitisation cues.
 *
 * Milestone: MW-87 (Ticket #245 / MW-244)
 * Target Route: /studio/fireside
 * Constitutional Governance: C:\\Users\\home\\studio\\.agents\\AGENTS.md
 * (Rule 7 Non-Degradation, Rule 20 British English, Rule 26 Elder Ergonomics, Rule 8 Mobile Viewport)
 */

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Sparkles,
  Camera,
  Shuffle,
  Mic,
  Video,
  BookOpen,
  Heart,
  Globe,
  Compass,
  Award,
  Calendar,
  Smile,
  Crown,
  Headphones,
  Eye,
  Coffee,
  Loader2,
  RotateCcw,
  Check,
  Lock,
  MapPin,
  Rocket,
  Film,
  Play,
  Share2,
  PencilLine,
  AlertTriangle,
  PlusCircle,
  CheckCircle2,
} from 'lucide-react';
import type {
  FiresidePromptSpark,
  FiresideLanguage,
  PromptCategory,
  FiresideMediaMode,
} from '@/types/fireside';
import { FIRESIDE_LANGUAGE_LABELS, FIRESIDE_TOUCH_TARGETS } from '@/types/fireside';
import {
  FIRESIDE_PROMPT_SPARKS,
  getRandomPrompt,
  getSensorySeedsForSpark,
  type FiresideSensorySeed,
} from '@/lib/firesidePrompts';
import { getSceneById, getPartForScene } from '@/lib/curriculum/masterStoryStructure';
import type { EditingAuthority, UnifiedCurriculumMemory } from '@/types/curriculum';
import {
  isSceneCompleted,
  DEFAULT_MEMORY_LOCATION,
  DEFAULT_MEMORY_COUNTRY,
  DEFAULT_MEMORY_YEAR,
  DEFAULT_MEMORY_AGE,
  stripHtmlWrapper,
  resolveSceneDefaultScriptText,
} from '@/types/curriculum';
import { detectSensoryAnchors, filterDominantSensoryAnchors } from '@/utils/sensoryAnchors';
import { FiresideWarmupModal } from '@/components/fireside/FiresideWarmupModal';
import { FiresideWalkthroughCard } from '@/components/fireside/FiresideWalkthroughCard';
import { OrientationSoundcheckDock } from '@/components/fireside/OrientationSoundcheckDock';
import { ChapterSpineRail, type ChapterSpineScene } from '@/components/navigation/ChapterSpineRail';
import { HeirloomFolioSpine } from '@/components/navigation/folio/HeirloomFolioSpine';
import { checkAndPolishGrammar, generateDraftOptions } from '@/actions/aiWeaver';
import {
  FiresideVisionWeaveBar,
  buildCompleteFiveVisions,
  resolveRevertibleOriginalDraft,
  type FiresideSceneVisionDeck,
  type FiresideVisionTake,
  type SoundstageVisionKey,
  type PersistVisionSelectionPayload,
} from '@/components/fireside/FiresideVisionWeaveBar';
import { FiresideModeSwitch } from '@/components/fireside/FiresideModeSwitch';
import {
  NarrativeScriptInput,
  type NarrativeScriptInputRef,
} from '@/components/studio/shared/NarrativeScriptInput';
import { SensoryModalityKey } from '@/components/studio/shared/SensoryModalityKey';
import { useScriptCadence } from '@/hooks/studio/useScriptCadence';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { MemoryCoordinatesBar } from '@/components/studio/MemoryCoordinatesBar';
import { FiresideAct5PremierePanel } from '@/components/fireside/FiresideAct5PremierePanel';
import { SpokenSlatePrompterCue } from '@/components/cinema/CinemaTitleOverlays';
import {
  readPrompterSlateFromStorage,
  writePrompterSlateToStorage,
} from '@/hooks/studio/useMemorySlateMetadata';
import { FiresideCoordinatesSheet } from '@/components/fireside/FiresideMobileSheets';
import type { SceneAccessEvaluation } from '@/lib/curriculum/entitlements';
import {
  formatMemoryUkEditedLabel,
  formatUkEditedTimestamp,
  resolveSceneActivityStatusLabel,
  writeLastVisitedSceneAct,
} from '@/utils/sceneActivityFormatter';

export interface SingleCardPromptCarouselProps {
  prompts?: FiresidePromptSpark[];
  initialPromptId?: string;
  activePromptId?: string;
  hideInlineOrientationDock?: boolean;
  hideInlineHeaderStepper?: boolean;
  hideBottomRibbon?: boolean;
  hideCompletedDuplicateActions?: boolean;
  activeLanguage?: FiresideLanguage;
  isHybrid?: boolean;
  onToggleHybrid?: (nextHybrid: boolean) => void;
  mediaMode?: FiresideMediaMode;
  onMediaModeChange?: (mode: FiresideMediaMode) => void;
  editingAuthority?: EditingAuthority;
  resolveSceneAuthority?: (sceneId?: string) => EditingAuthority;
  activeSceneMemory?: Partial<UnifiedCurriculumMemory> | null;
  getSceneMemory?: (sceneId?: string) => Partial<UnifiedCurriculumMemory> | undefined;
  onSaveProse?: (sceneId: string, updatedProseText: string) => void | Promise<void>;
  onAutosaveProse?: (sceneId: string, updatedProseText: string) => void | Promise<void>;
  onSaveCoordinates?: (
    sceneId: string,
    coordinates: {
      location?: string;
      country?: string;
      day?: string;
      month?: string;
      year?: string | number;
      narratorAgeAtTime?: number;
    }
  ) => void | Promise<void>;
  pinnedPrompterQuestion?: string | null;
  onPinQuestionToPrompter?: (question: string) => void;
  onAnswerFollowUpNote?: (question: string) => void;
  onSelectPrompt?: (spark: FiresidePromptSpark, language: FiresideLanguage) => void;
  onActivePromptChange?: (spark: FiresidePromptSpark) => void;
  onLanguageChange?: (language: FiresideLanguage) => void;
  onPhotoPromptClick?: (photoPrompt: string) => void;
  onWarmupComplete?: () => void;
  selectedActStage?: 1 | 2 | 3 | 4 | 5;
  onSelectActStage?: (stage: 1 | 2 | 3 | 4 | 5) => void;
  onOpenScreeningRoom?: () => void;
  fireside2MobileMode?: boolean;
  isRecordingActive?: boolean;
  sceneAccess?: SceneAccessEvaluation;
  resolveSceneAccess?: (sceneId?: string) => SceneAccessEvaluation | undefined;
  onOpenUpgradeSheet?: () => void;
  onPublishToCinema?: (sceneId: string) => Promise<boolean> | void;
  onOpenFiresideCinema?: () => void;
  resolveDocIdForScene?: (sceneId: string) => string;
  inlineAct3RecorderNode?: React.ReactNode;
  forceRecordMode?: boolean;
  editIntentRequested?: boolean;
  onEditIntentChange?: (requested: boolean) => void;
  onDoneEditing?: () => void;
  onOpenBonusDrawer?: () => void;
  isVaultLoading?: boolean;
  sceneVisionDeck?: FiresideSceneVisionDeck | null;
  onPersistVisionSelection?: (
    sceneId: string,
    payload: PersistVisionSelectionPayload
  ) => void | Promise<void>;
  rawSceneMemory?: Partial<UnifiedCurriculumMemory> | null;
  onInlineEditStateChange?: (editing: boolean) => void;
  className?: string;
}

const CATEGORY_META: Record<
  PromptCategory,
  { label: string; icon: React.ElementType; colour: string; tooltip: string }
> = {
  childhood: {
    label: 'Childhood & Home',
    icon: BookOpen,
    colour: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    tooltip: 'Story Theme: Childhood & Home — Early memories of household warmth, neighbours, and growing up.',
  },
  roots: {
    label: 'Origins & Roots',
    icon: Compass,
    colour: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    tooltip: 'Story Theme: Origins & Roots — Exploring ancestral homeland, family foundations, and heritage.',
  },
  love: {
    label: 'Courtship & Love',
    icon: Heart,
    colour: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    tooltip: 'Story Theme: Courtship & Love — Cherished moments of companionship, partnership, and devotion.',
  },
  wisdom: {
    label: 'Wisdom & Courage',
    icon: Award,
    colour: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
    tooltip: 'Story Theme: Wisdom & Courage — Turning points, resilience, and life-shaping guidance.',
  },
  traditions: {
    label: 'Festive Traditions',
    icon: Calendar,
    colour: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    tooltip: 'Story Theme: Festive Traditions — Celebrations, recipes, songs, and seasonal family rituals.',
  },
  lessons: {
    label: 'Honest Labour',
    icon: Crown,
    colour: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    tooltip: 'Story Theme: Honest Labour — Work ethic, craft, perseverance, and building a livelihood.',
  },
  humour: {
    label: 'Family Humour',
    icon: Smile,
    colour: 'text-amber-300 bg-amber-400/10 border-amber-400/20',
    tooltip: 'Story Theme: Family Humour — Light-hearted mischief, shared laughter, and unforgettable stories.',
  },
  legacy: {
    label: 'Blessing & Legacy',
    icon: Sparkles,
    colour: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    tooltip: 'Story Theme: Blessing & Legacy — Enduring messages, values, and blessings for future generations.',
  },
};

const LANGUAGES: FiresideLanguage[] = ['en', 'gu', 'pa', 'hi'];

export function SingleCardPromptCarousel({
  prompts = FIRESIDE_PROMPT_SPARKS,
  initialPromptId,
  activePromptId,
  hideInlineOrientationDock = false,
  hideInlineHeaderStepper = false,
  hideBottomRibbon = false,
  hideCompletedDuplicateActions = false,
  activeLanguage: controlledLanguage,
  isHybrid: controlledHybrid,
  onToggleHybrid,
  mediaMode,
  onMediaModeChange,
  editingAuthority,
  resolveSceneAuthority,
  activeSceneMemory,
  getSceneMemory,
  onSaveProse,
  onAutosaveProse,
  onSaveCoordinates,
  pinnedPrompterQuestion,
  onPinQuestionToPrompter,
  onAnswerFollowUpNote,
  onSelectPrompt,
  onActivePromptChange,
  onLanguageChange,
  onPhotoPromptClick,
  onWarmupComplete,
  selectedActStage,
  onSelectActStage,
  onOpenScreeningRoom,
  fireside2MobileMode = false,
  isRecordingActive = false,
  sceneAccess,
  resolveSceneAccess,
  onOpenUpgradeSheet,
  onPublishToCinema,
  onOpenFiresideCinema,
  resolveDocIdForScene,
  inlineAct3RecorderNode,
  forceRecordMode = false,
  editIntentRequested,
  onEditIntentChange,
  onDoneEditing,
  onOpenBonusDrawer,
  isVaultLoading = false,
  sceneVisionDeck,
  onPersistVisionSelection,
  rawSceneMemory,
  onInlineEditStateChange,
  className = '',
}: SingleCardPromptCarouselProps) {
  const sparkDeck = useMemo(() => {
    return prompts.length > 0 ? prompts : FIRESIDE_PROMPT_SPARKS;
  }, [prompts]);

  const initialIndex = useMemo(() => {
    const targetId = activePromptId || initialPromptId;
    if (!targetId) return 0;
    const found = sparkDeck.findIndex((p) => p.id === targetId || p.linkedSceneId === targetId);
    return found !== -1 ? found : 0;
  }, [activePromptId, initialPromptId, sparkDeck]);

  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [internalLanguage, setInternalLanguage] = useState<FiresideLanguage>('en');
  const [internalHybrid, setInternalHybrid] = useState<boolean>(false);
  const [isLanguageMenuOpen, setIsLanguageMenuOpen] = useState<boolean>(false);
  const languageMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLanguageMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (languageMenuRef.current && !languageMenuRef.current.contains(event.target as Node)) {
        setIsLanguageMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isLanguageMenuOpen]);
  const [direction, setDirection] = useState<number>(0);
  const [showFollowUps, setShowFollowUps] = useState<boolean>(false);
  const [isWarmupOpen, setIsWarmupOpen] = useState<boolean>(false);
  const [warmupCompleted, setWarmupCompleted] = useState<boolean>(false);

  useEffect(() => {
    if (!activePromptId) return;
    const found = sparkDeck.findIndex((p) => p.id === activePromptId || p.linkedSceneId === activePromptId);
    if (found !== -1) {
      setCurrentIndex(found);
    }
  }, [activePromptId, sparkDeck]);
  const [viewMode, setViewMode] = useState<'script' | 'spark'>('script');
  const [isEditingScript, setIsEditingScript] = useState<boolean>(false);
  const [draftProse, setDraftProse] = useState<string>('');
  const [isPolishingScript, setIsPolishingScript] = useState<boolean>(false);
  const [originalScriptDraft, setOriginalScriptDraft] = useState<string | null>(null);
  const [isScriptPolished, setIsScriptPolished] = useState<boolean>(false);
  const [localProseOverride, setLocalProseOverride] = useState<string | null>(null);
  const [selectedActTab, setSelectedActTab] = useState<'act1' | 'act2' | 'act3' | 'act4' | 'act5'>('act1');
  const [isCoordsSheetOpen, setIsCoordsSheetOpen] = useState<boolean>(false);
  const [internalEditIntent, setInternalEditIntent] = useState<boolean>(false);
  const [confirmedEditSceneId, setConfirmedEditSceneId] = useState<string | null>(null);
  const [pendingEditTargetTab, setPendingEditTargetTab] = useState<'act1' | 'act2' | 'act3' | 'act5' | null>(null);
  const [pendingCoordsSheetAfterConfirm, setPendingCoordsSheetAfterConfirm] = useState<boolean>(false);
  const [showShowcasePremierePanel, setShowShowcasePremierePanel] = useState<boolean>(false);
  const [showAct2SoftChoicePrompt, setShowAct2SoftChoicePrompt] = useState<boolean>(false);
  const [rawDraftAct3ConfirmedByScene, setRawDraftAct3ConfirmedByScene] = useState<
    Record<string, boolean>
  >({});
  const [showFiresideSpokenSlate, setShowFiresideSpokenSlate] = useState<boolean>(() => {
    const cached = readPrompterSlateFromStorage(null);
    return cached ? cached.showSpokenSlate : true;
  });
  const actSwipeTouchRef = useRef<{ x: number; y: number; blocked: boolean } | null>(null);
  const [highlightedSensoryType, setHighlightedSensoryType] = useState<
    'soundscape' | 'visual' | 'aroma' | null
  >(null);
  const sensoryEditorRef = useRef<NarrativeScriptInputRef | null>(null);

  const currentLanguage = controlledLanguage || internalLanguage;
  const effectiveHybrid = typeof controlledHybrid === 'boolean' ? controlledHybrid : internalHybrid;
  const showSecondarySubtitle = effectiveHybrid || currentLanguage !== 'en';
  const effectiveIndex = useMemo(() => {
    if (activePromptId) {
      const found = sparkDeck.findIndex((p) => p.id === activePromptId || p.linkedSceneId === activePromptId);
      if (found !== -1) return found;
    }
    return currentIndex;
  }, [activePromptId, sparkDeck, currentIndex]);

  const currentSpark = sparkDeck[effectiveIndex] || sparkDeck[0];
  const onActivePromptChangeRef = React.useRef(onActivePromptChange);
  onActivePromptChangeRef.current = onActivePromptChange;

  useEffect(() => {
    onActivePromptChangeRef.current?.(currentSpark);
  }, [currentSpark]);
  const categoryMeta = CATEGORY_META[currentSpark.category] || CATEGORY_META.childhood;
  const CategoryIcon = categoryMeta.icon;

  const effectiveMediaMode: FiresideMediaMode = mediaMode || currentSpark.suggestedMediaMode || 'audio';
  const linkedScene = currentSpark.linkedSceneId ? getSceneById(currentSpark.linkedSceneId) : undefined;
  const cardEditingAuthority: EditingAuthority =
    editingAuthority ?? (resolveSceneAuthority ? resolveSceneAuthority(currentSpark.linkedSceneId) : 'fireside_flexible');

  // Resolve active scene memory and live Act I prose (Rule 14 Story Hook Fallback Hierarchy)
  const currentSceneMemory = useMemo(() => {
    if (getSceneMemory && currentSpark.linkedSceneId) {
      const mem = getSceneMemory(currentSpark.linkedSceneId);
      if (mem) return mem;
    }
    // Only fall back to activeSceneMemory if its sceneId or promptId actually matches this spark!
    if (
      activeSceneMemory &&
      (activeSceneMemory.sceneId === currentSpark.linkedSceneId ||
        (activeSceneMemory as any).promptId === currentSpark.id)
    ) {
      return activeSceneMemory;
    }
    return undefined;
  }, [getSceneMemory, currentSpark.linkedSceneId, currentSpark.id, activeSceneMemory]);

  // Reset editing mode and local overrides ONLY when navigating to a different spark card (BUG-MW-143 / Item 56.4)
  useEffect(() => {
    setLocalProseOverride(null);
    setIsEditingScript(false);
    setHighlightedSensoryType(null);
    setInternalEditIntent(false);
    setConfirmedEditSceneId(null);
    setPendingEditTargetTab(null);
    setPendingCoordsSheetAfterConfirm(false);
    setShowShowcasePremierePanel(false);
    setShowAct2SoftChoicePrompt(false);
  }, [currentSpark.id]);

  useEffect(() => {
    onInlineEditStateChange?.(isEditingScript);
  }, [isEditingScript, onInlineEditStateChange]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExitInlineEdit = () => {
      setIsEditingScript(false);
    };
    window.addEventListener('mw:fireside-exit-inline-edit', handleExitInlineEdit);
    return () => {
      window.removeEventListener('mw:fireside-exit-inline-edit', handleExitInlineEdit);
    };
  }, []);

  // Cleanly release local optimistic override once server prose catches up
  useEffect(() => {
    if (localProseOverride !== null && currentSceneMemory?.prose?.trim() === localProseOverride) {
      setLocalProseOverride(null);
    }
  }, [currentSceneMemory?.prose, localProseOverride]);

  const rawSceneProse =
    stripHtmlWrapper(currentSceneMemory?.prose) ||
    stripHtmlWrapper(currentSceneMemory?.originalHook) ||
    stripHtmlWrapper(currentSceneMemory?.description) ||
    (currentSceneMemory && currentSceneMemory.prose === undefined
      ? resolveSceneDefaultScriptText(currentSpark.linkedSceneId || currentSceneMemory?.sceneId || 'part-1-scene-1')
      : '');
  const resolvedLocation = (
    currentSceneMemory?.narratorLocationAtEvent ||
    currentSceneMemory?.location ||
    DEFAULT_MEMORY_LOCATION
  ).toUpperCase();
  const resolvedCountry = (
    currentSceneMemory?.country && currentSceneMemory.country !== 'none'
      ? currentSceneMemory.country
      : DEFAULT_MEMORY_COUNTRY
  ).toUpperCase();
  const resolvedYear = String(
    currentSceneMemory?.dateComponents?.year && currentSceneMemory.dateComponents.year !== 'none'
      ? currentSceneMemory.dateComponents.year
      : currentSceneMemory?.year && String(currentSceneMemory.year) !== 'none'
      ? currentSceneMemory.year
      : DEFAULT_MEMORY_YEAR
  );
  const resolvedAge =
    currentSceneMemory?.narratorAgeAtTime ??
    currentSceneMemory?.age ??
    DEFAULT_MEMORY_AGE;
  const activeProse =
    localProseOverride !== null ? localProseOverride.trim() : rawSceneProse;
  const hasSceneCompletedReel = isSceneCompleted(currentSceneMemory);
  const isPublishedInCinema =
    currentSceneMemory?.status === 'published' ||
    (currentSceneMemory as any)?.currentStatus === 'published';
  const isMasteredScene =
    Boolean(currentSceneMemory?.directorialPolish?.masterReelUrl) ||
    Boolean(hasSceneCompletedReel && currentSceneMemory?.currentStatus === 'mastered');

  const activeProductionStage = useMemo(() => {
    if (fireside2MobileMode) {
      if (isPublishedInCinema) return 5;
      if (hasSceneCompletedReel) return 4;
    }
    const stage = currentSceneMemory?.productionStage;
    if ((stage === 4 && hasSceneCompletedReel) || isMasteredScene) return 4;
    if ((typeof stage === 'number' && stage >= 3) || hasSceneCompletedReel) return 3;
    if (stage === 2) return 2;
    return 1;
  }, [fireside2MobileMode, isPublishedInCinema, currentSceneMemory?.productionStage, isMasteredScene, hasSceneCompletedReel]);

  const targetSceneId =
    currentSpark.linkedSceneId || currentSceneMemory?.sceneId || 'part-1-scene-1';

  const effectiveEditIntent =
    typeof editIntentRequested === 'boolean' ? editIntentRequested : internalEditIntent;
  const setEffectiveEditIntent = useCallback(
    (next: boolean) => {
      setInternalEditIntent(next);
      onEditIntentChange?.(next);
    },
    [onEditIntentChange]
  );
  const isContinuityGateRequired = Boolean(
    fireside2MobileMode &&
      (isPublishedInCinema || (hasSceneCompletedReel && cardEditingAuthority === 'desktop_locked'))
  );
  const isContinuityConfirmed = confirmedEditSceneId === targetSceneId;
  const isContinuityModalOpen = Boolean(
    effectiveEditIntent && isContinuityGateRequired && !isContinuityConfirmed
  );
  const effectiveEditExpanded = Boolean(
    effectiveEditIntent &&
      (!isContinuityGateRequired || isContinuityConfirmed) &&
      !(isVaultLoading && !currentSceneMemory && fireside2MobileMode)
  );
  const isShowcaseMode = Boolean(
    fireside2MobileMode && hasSceneCompletedReel && !effectiveEditExpanded && !forceRecordMode
  );

  const [localCoordinatesOverride, setLocalCoordinatesOverride] = useState<{
    location?: string;
    country?: string;
    day?: string;
    month?: string;
    year?: string;
    narratorAgeAtTime?: number;
  }>({});

  useEffect(() => {
    setLocalCoordinatesOverride({});
  }, [currentSpark.id]);

  const activeCoordinateLocation =
    localCoordinatesOverride.location ??
    currentSceneMemory?.narratorLocationAtEvent ??
    currentSceneMemory?.location ??
    DEFAULT_MEMORY_LOCATION;

  const activeCoordinateCountry =
    localCoordinatesOverride.country ??
    (currentSceneMemory?.country && currentSceneMemory.country !== 'none'
      ? currentSceneMemory.country
      : DEFAULT_MEMORY_COUNTRY);

  const activeCoordinateDay =
    localCoordinatesOverride.day ??
    currentSceneMemory?.dateComponents?.day ??
    'none';

  const activeCoordinateMonth =
    localCoordinatesOverride.month ??
    currentSceneMemory?.dateComponents?.month ??
    'none';

  const activeCoordinateYear =
    localCoordinatesOverride.year ??
    (currentSceneMemory?.dateComponents?.year && currentSceneMemory.dateComponents.year !== 'none'
      ? currentSceneMemory.dateComponents.year
      : currentSceneMemory?.year && String(currentSceneMemory.year) !== 'none' && String(currentSceneMemory.year) !== 'undefined'
      ? String(currentSceneMemory.year)
      : (DEFAULT_MEMORY_YEAR ? String(DEFAULT_MEMORY_YEAR) : 'none'));

  const activeCoordinateAge =
    localCoordinatesOverride.narratorAgeAtTime ??
    currentSceneMemory?.narratorAgeAtTime ??
    currentSceneMemory?.age ??
    DEFAULT_MEMORY_AGE;

  const handleUpdateCoordinate = useCallback(
    (field: string, value: any) => {
      if (isContinuityGateRequired && !isContinuityConfirmed) {
        setPendingEditTargetTab('act1');
        setEffectiveEditIntent(true);
        return;
      }
      const updated = {
        location: activeCoordinateLocation,
        country: activeCoordinateCountry,
        day: activeCoordinateDay,
        month: activeCoordinateMonth,
        year: activeCoordinateYear,
        narratorAgeAtTime: activeCoordinateAge,
        [field]: value,
      };
      setLocalCoordinatesOverride((prev) => ({ ...prev, [field]: value }));

      if (typeof window !== 'undefined') {
        const syncMsg = {
          sceneId: targetSceneId,
          docId: currentSceneMemory?.id,
          coordinates: updated,
          sourceInstanceId: 'fireside_coordinates_change',
          timestamp: Date.now(),
          isExplicitSave: true,
        };
        try {
          if ('BroadcastChannel' in window) {
            const ch = new BroadcastChannel('mw_script_sync');
            ch.postMessage(syncMsg);
            ch.close();
          }
        } catch {}
        try {
          window.dispatchEvent(new CustomEvent('mw:script-sync', { detail: syncMsg }));
        } catch {}
      }

      onSaveCoordinates?.(targetSceneId, updated);
    },
    [
      isContinuityGateRequired,
      isContinuityConfirmed,
      setEffectiveEditIntent,
      activeCoordinateLocation,
      activeCoordinateCountry,
      activeCoordinateDay,
      activeCoordinateMonth,
      activeCoordinateYear,
      activeCoordinateAge,
      targetSceneId,
      currentSceneMemory?.id,
      onSaveCoordinates,
    ]
  );

  // Synchronise selectedActTab when selectedActStage prop changes or when active spark/scene changes
  useEffect(() => {
    if (selectedActStage && selectedActStage !== 1) {
      setIsEditingScript(false);
    }
    if (selectedActStage === 5) {
      setSelectedActTab('act5');
    } else if (selectedActStage === 4) {
      setSelectedActTab('act4');
    } else if (selectedActStage === 3) {
      setSelectedActTab('act3');
    } else if (selectedActStage === 2) {
      setSelectedActTab('act2');
    } else if (selectedActStage === 1) {
      setSelectedActTab('act1');
    } else {
      // When selectedActStage is undefined (e.g. on spark/scene switch),
      // default selectedActTab to the current scene's actual production stage
      if (activeProductionStage >= 5) setSelectedActTab('act5');
      else if (activeProductionStage === 4) setSelectedActTab('act4');
      else if (activeProductionStage === 3) setSelectedActTab('act3');
      else if (activeProductionStage === 2) setSelectedActTab('act2');
      else setSelectedActTab('act1');
    }
  }, [selectedActStage, activeProductionStage, currentSpark.id]);

  const applyActTabSelection = useCallback(
    (tab: 'act1' | 'act2' | 'act3' | 'act4' | 'act5') => {
      setSelectedActTab(tab);
      setShowAct2SoftChoicePrompt(false);
      if (tab !== 'act1') {
        setIsEditingScript(false);
      }
      const stageMap: Record<'act1' | 'act2' | 'act3' | 'act4' | 'act5', 1 | 2 | 3 | 4 | 5> = {
        act1: 1,
        act2: 2,
        act3: 3,
        act4: 4,
        act5: 5,
      };
      writeLastVisitedSceneAct(targetSceneId, stageMap[tab]);
      onSelectActStage?.(stageMap[tab]);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('mw:fireside-act-changed', {
            detail: { stage: stageMap[tab], tab },
          })
        );
      }
    },
    [onSelectActStage, targetSceneId]
  );

  const handleSelectActTab = useCallback(
    (tab: 'act1' | 'act2' | 'act3' | 'act4' | 'act5') => {
      if (isShowcaseMode) {
        if (tab === 'act4') {
          onOpenScreeningRoom?.();
          return;
        }
        if (tab === 'act5') {
          applyActTabSelection('act5');
          setShowShowcasePremierePanel((prev) => !prev);
          return;
        }
        if (isContinuityGateRequired && !isContinuityConfirmed) {
          setPendingEditTargetTab(tab);
          setEffectiveEditIntent(true);
          return;
        }
        setEffectiveEditIntent(true);
      }
      applyActTabSelection(tab);
    },
    [
      isShowcaseMode,
      isContinuityGateRequired,
      isContinuityConfirmed,
      onOpenScreeningRoom,
      applyActTabSelection,
      setEffectiveEditIntent,
    ]
  );

  const ACT_SEQUENCE: Array<'act1' | 'act2' | 'act3' | 'act4' | 'act5'> = useMemo(
    () => ['act1', 'act2', 'act3', 'act4', 'act5'],
    []
  );

  const canSwipeActs = !isRecordingActive && !isEditingScript && !isShowcaseMode;

  const stepActBySwipe = useCallback(
    (delta: 1 | -1) => {
      if (!canSwipeActs) return;
      const idx = ACT_SEQUENCE.indexOf(selectedActTab);
      const nextIdx = idx + delta;
      if (nextIdx >= 0 && nextIdx < ACT_SEQUENCE.length) {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(10);
          } catch {}
        }
        handleSelectActTab(ACT_SEQUENCE[nextIdx]);
      }
    },
    [ACT_SEQUENCE, canSwipeActs, handleSelectActTab, selectedActTab]
  );

  const isInteractiveSwipeBlockedTarget = (target: EventTarget | null): boolean => {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(
      target.closest('textarea, input, select, [contenteditable="true"], [data-no-act-swipe="true"]')
    );
  };

  const handleActSwipeTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || !canSwipeActs) {
      actSwipeTouchRef.current = null;
      return;
    }
    actSwipeTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      blocked: isInteractiveSwipeBlockedTarget(e.target),
    };
  };

  const handleActSwipeTouchEnd = (e: React.TouchEvent) => {
    const start = actSwipeTouchRef.current;
    actSwipeTouchRef.current = null;
    if (!start || start.blocked || !canSwipeActs || e.changedTouches.length === 0) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Strict horizontal directional lock (prevents vertical thumb scrolling from changing Acts)
    if (absX >= 48 && absX > absY * 1.8) {
      if (dx < 0) {
        stepActBySwipe(1);
      } else {
        stepActBySwipe(-1);
      }
    }
  };

  const scrollToActiveSoundstage = useCallback(() => {
    if (typeof document !== 'undefined') {
      const target =
        document.getElementById('fireside-active-studio') ||
        document.getElementById('fireside-completed-reel-section');
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, []);

  const stageProgression = useMemo(() => {
    const hasRecordedMedia = Boolean(
      (Array.isArray(currentSceneMemory?.takes) &&
        currentSceneMemory.takes.some((t) => t.status !== 'outtake' && t.status !== 'purged')) ||
        currentSceneMemory?.videoUrl ||
        currentSceneMemory?.audioUrl
    );
    const effectiveStage =
      selectedActTab === 'act5'
        ? 5
        : selectedActTab === 'act4'
        ? 4
        : selectedActTab === 'act3'
        ? 3
        : selectedActTab === 'act2'
        ? 2
        : activeProductionStage;

    if (effectiveStage >= 3 && (hasRecordedMedia || activeProductionStage >= 3)) {
      return {
        label: 'Watch Master Reel in Screening Room ▶',
        spineLabel: 'Watch Master Reel in Screening Room ▶',
        title: 'Open this memory directly in the in-place Fireside Screening Room.',
        nextTab: 'act4' as const,
      };
    }
    if (effectiveStage >= 2) {
      return {
        label: 'Progress to Act III: Record Performance →',
        spineLabel: 'Progress to Act III: Record Performance →',
        title: 'Advance in-place to Act III (Record Performance) inside Fireside Studio.',
        nextTab: 'act3' as const,
      };
    }
    return {
      label: 'Progress to Act II: Sensory Weave →',
      spineLabel: 'Progress to Act II: Sensory Weave →',
      title: 'Advance in-place to Act II (Sensory Weave Inspector) inside Fireside Studio.',
      nextTab: 'act2' as const,
    };
  }, [activeProductionStage, selectedActTab, currentSceneMemory]);

  // MW-446: Bidirectional 5-Vision Weave State (0ms optimistic session override + Firestore Soundstage lockstep + offline localStorage fallback)
  const [isWeavingVisions, setIsWeavingVisions] = useState<boolean>(false);
  const [weavingElapsedSec, setWeavingElapsedSec] = useState<number>(0);
  const [weaveError, setWeaveError] = useState<string | null>(null);
  const [sessionVisionDeckByScene, setSessionVisionDeckByScene] = useState<
    Record<string, FiresideSceneVisionDeck>
  >({});

  useEffect(() => {
    setWeaveError(null);
  }, [targetSceneId]);

  useEffect(() => {
    if (!isWeavingVisions) {
      setWeavingElapsedSec(0);
      return;
    }
    setWeavingElapsedSec(0);
    const timer = setInterval(() => {
      setWeavingElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isWeavingVisions]);

  // Release optimistic session override once live Firestore sceneVisionDeck catches up with the exact same active script & vision
  useEffect(() => {
    const sessionDeck = sessionVisionDeckByScene[targetSceneId];
    if (!sessionDeck || !sceneVisionDeck?.productionTakes?.length) return;
    const remoteFirstScript = sceneVisionDeck.productionTakes[0]?.cleanScript || '';
    const sessionFirstScript = sessionDeck.productionTakes[0]?.cleanScript || '';
    if (
      remoteFirstScript === sessionFirstScript &&
      (sceneVisionDeck.activeVision || '') === (sessionDeck.activeVision || '')
    ) {
      setSessionVisionDeckByScene((prev) => {
        const next = { ...prev };
        delete next[targetSceneId];
        return next;
      });
    }
  }, [sceneVisionDeck, sessionVisionDeckByScene, targetSceneId]);

  const effectiveVisionDeck = useMemo<FiresideSceneVisionDeck | null>(() => {
    // 1. Active 0ms optimistic session state
    const sessionDeck = sessionVisionDeckByScene[targetSceneId];
    if (sessionDeck && sessionDeck.productionTakes?.length > 0) {
      return sessionDeck;
    }

    // 2. Live Firestore snapshot from FiresideStudioClient (includes Desktop Soundstage weaves)
    if (sceneVisionDeck && sceneVisionDeck.productionTakes?.length > 0) {
      return sceneVisionDeck;
    }

    // 3. Direct prop memory fallback (e.g. pre-hydrated memory object or unit test fixture)
    const memAny = currentSceneMemory as Record<string, any> | undefined;
    const memTakes =
      Array.isArray(memAny?.productionTakes) && memAny.productionTakes.length > 0
        ? memAny.productionTakes
        : Array.isArray(memAny?.reviewDrafts) && memAny.reviewDrafts.length > 0
        ? memAny.reviewDrafts
        : null;
    if (memTakes) {
      return {
        productionTakes: memTakes,
        aiTakes: memAny?.aiTakes,
        preWeaveOriginalDraft: memAny?.preWeaveOriginalDraft,
        originalHook: stripHtmlWrapper(currentSceneMemory?.originalHook),
        activeVision: currentSceneMemory?.activeVision,
        activeVisionLabel: currentSceneMemory?.activeVisionLabel,
        structuredScript: memAny?.structuredScript || null,
      };
    }

    // 4. Offline / guest localStorage cache fallback
    if (typeof window !== 'undefined') {
      try {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('clean_slate') !== 'true' && !sp.get('qa_seed')) {
          const rawCached = localStorage.getItem(`mw_fireside_visions_${targetSceneId}`);
          if (rawCached) {
            const parsed = JSON.parse(rawCached) as FiresideSceneVisionDeck;
            if (parsed && Array.isArray(parsed.productionTakes) && parsed.productionTakes.length > 0) {
              return parsed;
            }
          }
        }
      } catch {}
    }

    return null;
  }, [sessionVisionDeckByScene, targetSceneId, sceneVisionDeck, currentSceneMemory]);

  const activeWeaveLabel = useMemo(() => {
    const rawVision =
      effectiveVisionDeck?.activeVisionLabel ||
      effectiveVisionDeck?.activeVision ||
      currentSceneMemory?.activeVisionLabel ||
      currentSceneMemory?.activeVision ||
      '';
    return rawVision ? rawVision.toUpperCase().replace(/-/g, ' ') : 'THE MEMORY WEAVE';
  }, [
    effectiveVisionDeck?.activeVisionLabel,
    effectiveVisionDeck?.activeVision,
    currentSceneMemory?.activeVisionLabel,
    currentSceneMemory?.activeVision,
  ]);

  const debouncedAutosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'buffering' | 'saving' | 'saved'>('idle');

  // ARCH-MW-136: 2,000ms trailing debounce autosave to Cloud Firestore
  useEffect(() => {
    if (!isEditingScript) return;
    if (draftProse === activeProse) return;

    setCloudSyncStatus('buffering');

    if (debouncedAutosaveTimerRef.current) {
      clearTimeout(debouncedAutosaveTimerRef.current);
    }

    debouncedAutosaveTimerRef.current = setTimeout(async () => {
      const trimmed = draftProse.trim();
      if (!trimmed) return;

      setCloudSyncStatus('saving');
      try {
        await (onAutosaveProse ?? onSaveProse)?.(targetSceneId, trimmed);
        setCloudSyncStatus('saved');
        setTimeout(() => setCloudSyncStatus('idle'), 3000);
      } catch {
        setCloudSyncStatus('idle');
      }
    }, 2000);

    return () => {
      if (debouncedAutosaveTimerRef.current) {
        clearTimeout(debouncedAutosaveTimerRef.current);
      }
    };
  }, [draftProse, isEditingScript, activeProse, onAutosaveProse, onSaveProse, currentSpark.linkedSceneId, currentSceneMemory?.sceneId, targetSceneId]);

  const { metrics: scriptCadence } = useScriptCadence(activeProse || '');
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isTouchDraggingRef = useRef<boolean>(false);

  const handleScriptTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      isTouchDraggingRef.current = false;
    }
  };

  const handleScriptTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || e.touches.length !== 1) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartPosRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - touchStartPosRef.current.y);
    if (dx > 8 || dy > 8) {
      isTouchDraggingRef.current = true;
    }
  };

  const handleScriptTouchEnd = () => {
    touchStartPosRef.current = null;
  };

  const effectiveSceneAccess = useMemo(
    () =>
      sceneAccess ??
      (resolveSceneAccess ? resolveSceneAccess(targetSceneId) : undefined),
    [sceneAccess, resolveSceneAccess, targetSceneId]
  );
  const isLockedPreview = Boolean(effectiveSceneAccess?.isLockedPreview);

  const handleStartEditScript = () => {
    if (isLockedPreview) {
      onOpenUpgradeSheet?.();
      return;
    }
    let initialDraft = activeProse;
    if (!initialDraft && typeof window !== 'undefined') {
      try {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('clean_slate') !== 'true' && !sp.get('qa_seed')) {
          const backup = localStorage.getItem(`mw_draft_${targetSceneId}`) || localStorage.getItem(`draft_hook_${targetSceneId}`);
          if (backup && backup.trim()) {
            initialDraft = backup.trim();
          }
        }
      } catch (_) {}
    }
    setDraftProse(initialDraft);
    setOriginalScriptDraft(null);
    setIsScriptPolished(false);
    setIsPolishingScript(false);
    setIsEditingScript(true);
    setTimeout(() => {
      sensoryEditorRef.current?.focus();
    }, 50);
  };

  const handleScriptClickToType = (e: React.MouseEvent) => {
    if (isTouchDraggingRef.current) {
      isTouchDraggingRef.current = false;
      return;
    }
    handleStartEditScript();
  };

  const handleSaveScript = () => {
    if (debouncedAutosaveTimerRef.current) {
      clearTimeout(debouncedAutosaveTimerRef.current);
      debouncedAutosaveTimerRef.current = null;
    }
    const trimmed = draftProse.trim();
    // Rule 12 Optimistic UI: 0ms synchronous local state update
    setLocalProseOverride(trimmed);
    setIsEditingScript(false);
    setViewMode('script');
    setOriginalScriptDraft(null);
    setIsScriptPolished(false);
    setCloudSyncStatus('saved');
    setTimeout(() => setCloudSyncStatus('idle'), 3000);

    // Scratchpad backup to protect against network drops or unloads
    if (typeof window !== 'undefined' && trimmed) {
      try {
        localStorage.setItem(`mw_draft_${targetSceneId}`, trimmed);
        localStorage.setItem(`draft_hook_${targetSceneId}`, trimmed);
        if (currentSceneMemory?.id) {
          localStorage.setItem(`mw_draft_${currentSceneMemory.id}`, trimmed);
          localStorage.setItem(`draft_hook_${currentSceneMemory.id}`, trimmed);
        }
      } catch (storageErr) {
        console.warn('[SingleCardPromptCarousel:handleSaveScript] Failed to write scratchpad backup:', storageErr);
      }
    }

    if (typeof window !== 'undefined') {
      const syncMsg = {
        sceneId: targetSceneId,
        docId: currentSceneMemory?.id,
        prose: trimmed,
        coordinates: {
          location: activeCoordinateLocation,
          country: activeCoordinateCountry,
          day: activeCoordinateDay,
          month: activeCoordinateMonth,
          year: activeCoordinateYear,
          narratorAgeAtTime: activeCoordinateAge,
        },
        sourceInstanceId: 'fireside_save',
        timestamp: Date.now(),
        isExplicitSave: true,
      };
      try {
        if ('BroadcastChannel' in window) {
          const ch = new BroadcastChannel('mw_script_sync');
          ch.postMessage(syncMsg);
          ch.close();
        }
      } catch {}
      try {
        window.dispatchEvent(new CustomEvent('mw:script-sync', { detail: syncMsg }));
      } catch {}
    }

    onSaveProse?.(targetSceneId, trimmed);
  };

  const handleCancelEditScript = () => {
    if (debouncedAutosaveTimerRef.current) {
      clearTimeout(debouncedAutosaveTimerRef.current);
    }
    setCloudSyncStatus('idle');
    setIsEditingScript(false);
    setDraftProse(activeProse);
    setOriginalScriptDraft(null);
    setIsScriptPolished(false);
  };

  // Non-destructive AI script proofreader & polish (Guardrails 2 & 3)
  const handlePolishScript = async () => {
    const trimmed = draftProse.trim();
    if (!trimmed || trimmed.length < 5 || isPolishingScript) return;

    setIsPolishingScript(true);
    const draftSnapshot = draftProse;

    try {
      const polished = await checkAndPolishGrammar(trimmed);
      if (polished && polished !== trimmed) {
        setOriginalScriptDraft(draftSnapshot);
        setDraftProse(polished);
        setIsScriptPolished(true);
        toast.success('Script Polished!', {
          description: 'Corrected typos and grammatical agreement while preserving voice.',
        });
      } else {
        toast.success('Script Clean & Ready', {
          description: 'No spelling or grammar errors detected.',
        });
      }
    } catch (err: any) {
      console.error('[SingleCardPromptCarousel] checkAndPolishGrammar error:', err);
      // Zero-Data-Loss Network Exception Shield (Guardrail 3)
      toast.error('AI grammar service temporarily unavailable. Your draft was kept safely.');
    } finally {
      setIsPolishingScript(false);
    }
  };

  const handleRevertScript = () => {
    if (originalScriptDraft !== null) {
      setDraftProse(originalScriptDraft);
      setOriginalScriptDraft(null);
      setIsScriptPolished(false);
      toast.info('Reverted to original script draft.');
    }
  };

  // MW-446: Shared 0ms optimistic broadcaster + Cloud Soundstage persistence for 5-Vision swaps & ↺ Original
  const commitVisionDeckSelection = useCallback(
    (nextScript: string, nextDeck: FiresideSceneVisionDeck, isLocked: boolean) => {
      const trimmed = nextScript.trim();
      if (!trimmed) return;

      // Rule 12: 0ms synchronous optimistic UI flip
      setLocalProseOverride(trimmed);
      setSessionVisionDeckByScene((prev) => ({
        ...prev,
        [targetSceneId]: nextDeck,
      }));
      if (isEditingScript) {
        setDraftProse(trimmed);
      }

      if (typeof window !== 'undefined') {
        try {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get('clean_slate') !== 'true') {
            localStorage.setItem(`mw_fireside_visions_${targetSceneId}`, JSON.stringify(nextDeck));
            localStorage.setItem(`mw_draft_${targetSceneId}`, trimmed);
            localStorage.setItem(`draft_hook_${targetSceneId}`, trimmed);
            if (currentSceneMemory?.id) {
              localStorage.setItem(`mw_draft_${currentSceneMemory.id}`, trimmed);
              localStorage.setItem(`draft_hook_${currentSceneMemory.id}`, trimmed);
            }
          }
        } catch {}

        const syncMsg = {
          sceneId: targetSceneId,
          docId: currentSceneMemory?.id,
          prose: trimmed,
          activeVision: nextDeck.activeVision || '',
          activeVisionLabel: nextDeck.activeVisionLabel || '',
          sourceInstanceId: 'fireside_vision_weave',
          timestamp: Date.now(),
          isExplicitSave: true,
        };
        try {
          if ('BroadcastChannel' in window) {
            const ch = new BroadcastChannel('mw_script_sync');
            ch.postMessage(syncMsg);
            ch.close();
          }
        } catch {}
        try {
          window.dispatchEvent(new CustomEvent('mw:script-sync', { detail: syncMsg }));
        } catch {}
      }

      const preWeaveOriginal =
        nextDeck.preWeaveOriginalDraft ||
        nextDeck.originalHook ||
        trimmed;

      const persistPayload: PersistVisionSelectionPayload = {
        prose: trimmed,
        originalHook: preWeaveOriginal,
        preWeaveOriginalDraft: preWeaveOriginal,
        activeVision: nextDeck.activeVision || '',
        activeVisionLabel: nextDeck.activeVisionLabel || '',
        structuredScript: nextDeck.structuredScript || null,
        productionTakes: nextDeck.productionTakes,
        aiTakes: nextDeck.aiTakes || {
          poetic: '',
          direct: '',
          nostalgic: '',
          master: '',
        },
        isProductionLocked: isLocked,
      };

      if (onPersistVisionSelection) {
        void onPersistVisionSelection(targetSceneId, persistPayload);
      } else {
        void (onAutosaveProse ?? onSaveProse)?.(targetSceneId, trimmed);
      }
    },
    [
      targetSceneId,
      isEditingScript,
      currentSceneMemory?.id,
      onPersistVisionSelection,
      onAutosaveProse,
      onSaveProse,
    ]
  );

  const handleWeaveStoryInPlace = useCallback(async () => {
    if (isLockedPreview) {
      onOpenUpgradeSheet?.();
      return;
    }
    if (isContinuityGateRequired && !isContinuityConfirmed) {
      setPendingEditTargetTab('act2');
      setEffectiveEditIntent(true);
      return;
    }
    if (isWeavingVisions) return;

    const currentText = activeProse.trim();
    const cachedTakes = effectiveVisionDeck?.productionTakes || [];
    const matchesCachedVision = cachedTakes.some(
      (t) => t.cleanScript && t.cleanScript.trim() === currentText
    );
    const priorRevertibleOriginal = resolveRevertibleOriginalDraft(
      effectiveVisionDeck,
      stripHtmlWrapper(currentSceneMemory?.originalHook)
    );

    const sourceOriginal =
      matchesCachedVision && priorRevertibleOriginal
        ? priorRevertibleOriginal
        : currentText;

    if (!sourceOriginal || sourceOriginal.length < 10) {
      toast.info('Write or dictate at least a short sentence in Act I first before weaving.');
      return;
    }

    setIsWeavingVisions(true);
    setWeaveError(null);

    try {
      const memAny = currentSceneMemory as Record<string, any> | undefined;
      const yearStr =
        activeCoordinateYear && activeCoordinateYear !== 'none'
          ? String(activeCoordinateYear)
          : 'Unknown';
      const ageNum =
        typeof activeCoordinateAge === 'number' && activeCoordinateAge > 0
          ? activeCoordinateAge
          : undefined;

      const synthesisResult = await generateDraftOptions(
        sourceOriginal,
        memAny?.timeframeScope || 'moment',
        memAny?.durationQuantity || 1,
        memAny?.durationUnit || 'days',
        ageNum,
        yearStr
      );

      if (!synthesisResult?.visions || synthesisResult.visions.length === 0) {
        throw new Error('The Weaver returned no visions.');
      }

      const { productionTakes, aiTakes, crownTake } = buildCompleteFiveVisions(
        sourceOriginal,
        synthesisResult
      );

      const nextDeck: FiresideSceneVisionDeck = {
        productionTakes,
        aiTakes,
        preWeaveOriginalDraft: sourceOriginal,
        originalHook: sourceOriginal,
        activeVision: 'master',
        activeVisionLabel: crownTake.visionType || 'The Memory Weave',
        structuredScript: crownTake,
      };

      commitVisionDeckSelection(crownTake.cleanScript, nextDeck, true);
      toast.success('The Memory Weave Applied', {
        description: '5 Soundstage visions ready — tap any pill or Original to switch in-place.',
      });
    } catch (err) {
      console.error('[SingleCardPromptCarousel] handleWeaveStoryInPlace error:', err);
      setWeaveError(
        'AI Weaver is temporarily busy. Your original script was kept safely — tap Weave Story to retry.'
      );
      toast.error('AI Weaver temporarily unavailable. Your original script is safe.');
    } finally {
      setIsWeavingVisions(false);
    }
  }, [
    isLockedPreview,
    onOpenUpgradeSheet,
    isContinuityGateRequired,
    isContinuityConfirmed,
    setEffectiveEditIntent,
    isWeavingVisions,
    activeProse,
    effectiveVisionDeck,
    currentSceneMemory,
    activeCoordinateYear,
    activeCoordinateAge,
    commitVisionDeckSelection,
  ]);

  const handleSelectVisionPill = useCallback(
    (key: SoundstageVisionKey, take: FiresideVisionTake) => {
      if (isLockedPreview) {
        onOpenUpgradeSheet?.();
        return;
      }
      if (isContinuityGateRequired && !isContinuityConfirmed) {
        setPendingEditTargetTab('act2');
        setEffectiveEditIntent(true);
        return;
      }
      if (!effectiveVisionDeck || !take.cleanScript) return;

      const preservedOriginal =
        resolveRevertibleOriginalDraft(
          effectiveVisionDeck,
          stripHtmlWrapper(currentSceneMemory?.originalHook)
        ) || activeProse.trim();

      const nextDeck: FiresideSceneVisionDeck = {
        ...effectiveVisionDeck,
        preWeaveOriginalDraft: preservedOriginal,
        originalHook: preservedOriginal,
        activeVision: key,
        activeVisionLabel: take.visionType,
        structuredScript: take,
      };

      commitVisionDeckSelection(take.cleanScript, nextDeck, true);
    },
    [
      isLockedPreview,
      onOpenUpgradeSheet,
      isContinuityGateRequired,
      isContinuityConfirmed,
      setEffectiveEditIntent,
      effectiveVisionDeck,
      currentSceneMemory?.originalHook,
      activeProse,
      commitVisionDeckSelection,
    ]
  );

  const handleRevertToOriginalVision = useCallback(() => {
    if (isLockedPreview) {
      onOpenUpgradeSheet?.();
      return;
    }
    if (isContinuityGateRequired && !isContinuityConfirmed) {
      setPendingEditTargetTab('act2');
      setEffectiveEditIntent(true);
      return;
    }
    if (!effectiveVisionDeck) return;

    const rawOriginal = resolveRevertibleOriginalDraft(
      effectiveVisionDeck,
      stripHtmlWrapper(currentSceneMemory?.originalHook)
    );
    if (!rawOriginal) return;

    const nextDeck: FiresideSceneVisionDeck = {
      ...effectiveVisionDeck,
      preWeaveOriginalDraft: rawOriginal,
      originalHook: rawOriginal,
      activeVision: '',
      activeVisionLabel: '',
      structuredScript: null,
    };

    commitVisionDeckSelection(rawOriginal, nextDeck, false);
  }, [
    isLockedPreview,
    onOpenUpgradeSheet,
    isContinuityGateRequired,
    isContinuityConfirmed,
    setEffectiveEditIntent,
    effectiveVisionDeck,
    currentSceneMemory?.originalHook,
    commitVisionDeckSelection,
  ]);

  // UNIFIED SENSORY ANCHOR PIPELINE (Identical to MemoryForm.tsx — MW-88-T8 & MW-88-T9 & UX-MW-131 Live Cue Detection):
  const sensoryEvaluationText = isEditingScript ? draftProse : activeProse;
  const rawDetectedAnchors = useMemo(() => {
    if (!sensoryEvaluationText) return [];
    return detectSensoryAnchors(sensoryEvaluationText);
  }, [sensoryEvaluationText]);

  const sensoryCounts = useMemo(() => {
    if (!rawDetectedAnchors.length) return { soundscape: 0, visual: 0, aroma: 0 };
    const dominantAnchors = filterDominantSensoryAnchors(rawDetectedAnchors);

    const soundscapeCount = dominantAnchors.filter((a) => a.type === 'soundscape').length;
    const visualCount = dominantAnchors.filter((a) => a.type === 'visual').length;
    const aromaCount = dominantAnchors.filter((a) => a.type === 'aroma').length;

    return {
      soundscape: soundscapeCount,
      visual: visualCount,
      aroma: aromaCount,
    };
  }, [rawDetectedAnchors]);

  // Canonical Sensory Seeds for the active spark (UX-MW-131)
  const sensorySeeds: FiresideSensorySeed[] = useMemo(() => {
    return getSensorySeedsForSpark(currentSpark);
  }, [currentSpark]);

  const brainstormBadgeText = useMemo(() => {
    switch (currentLanguage) {
      case 'gu':
        return 'BRAINSTORM SPARK / વિચાર બિંદુ';
      case 'pa':
        return 'BRAINSTORM SPARK / ਵਿਚਾਰ ਬਿੰਦੂ';
      case 'hi':
        return 'BRAINSTORM SPARK / विचार बिंदु';
      case 'en':
      default:
        return 'BRAINSTORM SPARK';
    }
  }, [currentLanguage]);

  const getSensorySeedChipClasses = (icon: string) => {
    switch (icon) {
      case 'audio':
        return 'bg-stone-900/60 hover:bg-stone-900/90 border border-sky-500/30 hover:border-sky-400/60 text-stone-300 hover:text-white';
      case 'aroma':
        return 'bg-stone-900/60 hover:bg-stone-900/90 border border-amber-500/30 hover:border-amber-400/60 text-stone-300 hover:text-white';
      case 'visual':
        return 'bg-stone-900/60 hover:bg-stone-900/90 border border-emerald-500/30 hover:border-emerald-400/60 text-stone-300 hover:text-white';
      default:
        return 'bg-stone-900/60 hover:bg-stone-900/90 border border-purple-500/30 hover:border-purple-400/60 text-stone-300 hover:text-white';
    }
  };

  const sensorySeedsTrayLabel = useMemo(() => {
    switch (currentLanguage) {
      case 'gu':
        return 'SENSORY SEEDS (સંવેદનાત્મક પ્રેરણા)';
      case 'pa':
        return 'SENSORY SEEDS (ਸੰਵੇਦੀ ਪ੍ਰੇਰਣਾ)';
      case 'hi':
        return 'SENSORY SEEDS (संवेदी प्रेरणा)';
      case 'en':
      default:
        return 'SENSORY SEEDS';
    }
  }, [currentLanguage]);

  const textareaPlaceholder = useMemo(() => {
    switch (currentLanguage) {
      case 'gu':
        return "✍️ તમારી અંગત યાદો, લાગણીઓ અથવા મહત્વપૂર્ણ ક્ષણો અહીં નોંધો... (દા.ત. 'ચાળીસ વર્ષ પહેલાંની વાત યાદ કરતાં, મને સૌથી વધુ સ્પર્શી જાય છે કે...')";
      case 'pa':
        return "✍️ ਆਪਣੀਆਂ ਨਿੱਜੀ ਯਾਦਾਂ, ਭਾਵਨਾਵਾਂ ਜਾਂ ਮਹੱਤਵਪੂਰਨ ਪਲਾਂ ਨੂੰ ਇੱਥੇ ਦਰਜ ਕਰੋ... (ਉਦਾਹਰਣ ਵਜੋਂ 'ਚਾਲੀ ਸਾਲ ਪਹਿਲਾਂ ਦੀ ਗੱਲ ਯਾਦ ਕਰਦਿਆਂ, ਮੇਰੇ ਦਿਲ ਵਿੱਚ ਵੱਸਿਆ ਹੈ ਕਿ...')";
      case 'hi':
        return "✍️ अपनी व्यक्तिगत यादें, भावनाएं या महत्वपूर्ण पल यहाँ लिखें... (जैसे 'चालीस साल पहले की बात याद करते हुए, मुझे सबसे ज्यादा याद आता है कि...')";
      case 'en':
      default:
        return "✍️ Note down your memories, feelings, or key moments here... (e.g. 'Looking back forty years ago, what stays with me most is...')";
    }
  }, [currentLanguage]);

  const handleApplySensorySeed = (seed: FiresideSensorySeed) => {
    if (isLockedPreview) {
      onOpenUpgradeSheet?.();
      return;
    }
    const starter = seed.sentenceStarter[currentLanguage] || seed.sentenceStarter.en;
    if (!isEditingScript) {
      setIsEditingScript(true);
      setDraftProse(starter);
      setOriginalScriptDraft(null);
      setIsScriptPolished(false);
    } else {
      if (!draftProse.trim()) {
        setDraftProse(starter);
      } else {
        setDraftProse((prev) => `${prev.trim()}\n\n${starter}`);
      }
    }
    const seedLabel = seed.label[currentLanguage] || seed.label.en;
    toast.info(`Sensory seed added: ${seedLabel}`);
  };

  const handleToggleSensoryPulse = (type: 'soundscape' | 'visual' | 'aroma') => {
    setHighlightedSensoryType((prev) => (prev === type ? null : type));
    setViewMode('script');
  };

  const sensoryHighlightToastText = useMemo(() => {
    if (highlightedSensoryType === 'soundscape') {
      return 'Highlighting acoustic soundscape cues.';
    }
    if (highlightedSensoryType === 'visual') {
      return 'Highlighting visual atmosphere cues.';
    }
    if (highlightedSensoryType === 'aroma') {
      return 'Highlighting culinary and aroma cues.';
    }
    return null;
  }, [highlightedSensoryType]);

  const renderedScriptContent = useMemo(() => {
    if (!activeProse || rawDetectedAnchors.length === 0) {
      return activeProse;
    }

    const anchorMap = new Map<string, string>();
    rawDetectedAnchors.forEach((a) => {
      anchorMap.set(a.word.toLowerCase(), a.type);
    });

    const targetWords = Array.from(anchorMap.keys());
    if (targetWords.length === 0) {
      return activeProse;
    }

    const escaped = targetWords
      .sort((a, b) => b.length - a.length)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    // Unicode-aware word boundary lookaround
    const regex = new RegExp(
      `(?<![\\p{L}\\p{N}\\p{M}])(${escaped.join('|')})(?![\\p{L}\\p{N}\\p{M}])`,
      'gui'
    );
    const parts = activeProse.split(regex);

    return parts.map((part, idx) => {
      const clean = part.toLowerCase();
      const anchorType = anchorMap.get(clean);
      if (anchorType) {
        const isCurrentlyPulsed =
          highlightedSensoryType !== null && anchorType === highlightedSensoryType;

        if (isCurrentlyPulsed) {
          return (
            <span
              key={idx}
              data-testid="fireside-sensory-highlighted-word"
              className="bg-amber-400/30 text-amber-200 border-b border-amber-400 px-1 rounded animate-pulse"
            >
              {part}
            </span>
          );
        }

        // Auto-highlight sensory cues matching Desktop Scriptorium palette
        return (
          <span
            key={idx}
            data-anchor-type={anchorType}
            className={cn(
              "px-0 mx-0 border-b-2 font-medium transition-colors duration-300",
              anchorType === 'soundscape' && "border-sky-400/80 bg-sky-500/15 text-sky-100",
              anchorType === 'visual' && "border-emerald-400/80 bg-emerald-500/15 text-emerald-100",
              anchorType === 'aroma' && "border-amber-400/80 bg-amber-500/15 text-amber-100"
            )}
          >
            {part}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }, [activeProse, highlightedSensoryType, rawDetectedAnchors]);

  // Resolve bilingual card titles (Golden Thread: dynamically prioritise mother tongue when selected)
  const englishTitle = currentSpark.localizedTitles?.en || currentSpark.title || linkedScene?.localizedTitles?.en || '';
  const motherTongueLang: FiresideLanguage = currentLanguage === 'en' ? 'gu' : currentLanguage;
  const motherTongueTitle =
    currentSpark.localizedTitles?.[motherTongueLang] ||
    currentSpark.localizedTitles?.gu ||
    linkedScene?.localizedTitles?.[motherTongueLang] ||
    linkedScene?.localizedTitles?.gu ||
    '';

  const primaryCardTitle =
    currentLanguage === 'en' ? englishTitle : motherTongueTitle || englishTitle;
  const secondaryCardTitle =
    currentLanguage === 'en' ? motherTongueTitle : englishTitle;

  const handleLanguageSelect = (lang: FiresideLanguage) => {
    setInternalLanguage(lang);
    onLanguageChange?.(lang);
  };

  const handleHybridToggle = () => {
    const next = !effectiveHybrid;
    setInternalHybrid(next);
    onToggleHybrid?.(next);
  };

  const handleNext = useCallback(() => {
    setDirection(1);
    setShowFollowUps(false);
    setCurrentIndex((prev) => {
      const nextIdx = (prev + 1) % sparkDeck.length;
      onActivePromptChange?.(sparkDeck[nextIdx]);
      return nextIdx;
    });
  }, [sparkDeck, onActivePromptChange]);

  const handlePrev = useCallback(() => {
    setDirection(-1);
    setShowFollowUps(false);
    setCurrentIndex((prev) => {
      const prevIdx = (prev - 1 + sparkDeck.length) % sparkDeck.length;
      onActivePromptChange?.(sparkDeck[prevIdx]);
      return prevIdx;
    });
  }, [sparkDeck, onActivePromptChange]);

  const handleRandom = useCallback(() => {
    const randomSpark = getRandomPrompt(currentSpark.id);
    const newIdx = sparkDeck.findIndex((p) => p.id === randomSpark.id);
    if (newIdx !== -1) {
      setDirection(1);
      setShowFollowUps(false);
      setCurrentIndex(newIdx);
      onActivePromptChange?.(sparkDeck[newIdx]);
    }
  }, [currentSpark.id, sparkDeck, onActivePromptChange]);

  const handleSelectCurrent = () => {
    onSelectPrompt?.(currentSpark, currentLanguage);
  };

  // ── Chapter Spine Rail — Unified Responsive Scene Navigation (MW-100 / MW-100-BRUTAL) ────
  const spineScenes: ChapterSpineScene[] = useMemo(() => {
    const rawScenes = sparkDeck.map((spark, idx) => {
      const sceneId = spark.linkedSceneId || spark.id;
      const linked = spark.linkedSceneId ? getSceneById(spark.linkedSceneId) : undefined;
      const mem =
        getSceneMemory && spark.linkedSceneId
          ? getSceneMemory(spark.linkedSceneId)
          : spark.linkedSceneId === activeSceneMemory?.sceneId
            ? activeSceneMemory
            : undefined;
      const takesCount = mem?.takes?.length ?? 0;
      return {
        id: sceneId,
        index: idx,
        sceneNumber: linked?.sceneNumber ?? ((idx % 4) + 1),
        title: spark.title,
        partNumber: linked?.partNumber ?? 1,
        partTitle: linked?.partTitle ?? 'Part I: Roots and Foundations',
        hasCompletedReel: Boolean(takesCount > 0 || (mem && isSceneCompleted(mem))),
        hasDraftProse: Boolean(mem?.prose || mem?.originalHook),
        takesCount,
      };
    });

    const recommendedId =
      rawScenes.find((s) => !s.hasCompletedReel && s.takesCount === 0 && !s.hasDraftProse)?.id ??
      rawScenes.find((s) => !s.hasCompletedReel && s.takesCount === 0)?.id ??
      null;

    return rawScenes.map((s) => ({
      ...s,
      isNextRecommended: s.id === recommendedId,
    }));
  }, [sparkDeck, getSceneMemory, activeSceneMemory]);

  const activeSceneId = currentSpark.linkedSceneId || currentSpark.id;
  const isCurrentSceneRecommended = Boolean(
    spineScenes.find((s) => s.id === activeSceneId)?.isNextRecommended
  );
  const currentTakesCount = currentSceneMemory?.takes?.length ?? 0;
  const hasCurrentTake = currentTakesCount > 0 || hasSceneCompletedReel;
  const hasCurrentDraftProse = Boolean(activeProse || currentSceneMemory?.originalHook);
  const isCurrentDraftState =
    (currentSceneMemory as any)?.status === 'draft' ||
    (!hasCurrentTake && hasCurrentDraftProse);

  const handleSelectScene = useCallback(
    (sceneId: string) => {
      // 1. Invalidate pending autosave debounces prior to switching
      if (debouncedAutosaveTimerRef.current) {
        clearTimeout(debouncedAutosaveTimerRef.current);
        debouncedAutosaveTimerRef.current = null;
      }

      // 2. Save-First Guard: Persist any active draft before switching scenes
      const trimmed = draftProse.trim();
      if (isEditingScript) {
        handleSaveScript();
      } else if (trimmed && trimmed !== (activeProse || '')) {
        if (typeof window !== 'undefined') {
      const syncMsg = {
        sceneId: targetSceneId,
        docId: currentSceneMemory?.id,
        prose: trimmed,
        coordinates: {
          location: activeCoordinateLocation,
          country: activeCoordinateCountry,
          day: activeCoordinateDay,
          month: activeCoordinateMonth,
          year: activeCoordinateYear,
          narratorAgeAtTime: activeCoordinateAge,
        },
        sourceInstanceId: 'fireside_save',
        timestamp: Date.now(),
        isExplicitSave: true,
      };
      try {
        if ('BroadcastChannel' in window) {
          const ch = new BroadcastChannel('mw_script_sync');
          ch.postMessage(syncMsg);
          ch.close();
        }
      } catch {}
      try {
        window.dispatchEvent(new CustomEvent('mw:script-sync', { detail: syncMsg }));
      } catch {}
    }

    (onAutosaveProse ?? onSaveProse)?.(targetSceneId, trimmed);
      }

      // 3. Fail-safe scratchpad backup to localStorage
      if (typeof window !== 'undefined' && trimmed) {
        try {
          localStorage.setItem(`mw_draft_${targetSceneId}`, trimmed);
          localStorage.setItem(`draft_hook_${targetSceneId}`, trimmed);
        if (currentSceneMemory?.id) {
          localStorage.setItem(`mw_draft_${currentSceneMemory.id}`, trimmed);
          localStorage.setItem(`draft_hook_${currentSceneMemory.id}`, trimmed);
        }
        } catch (_) {}
      }

      const targetIdx = sparkDeck.findIndex(
        (s) => (s.linkedSceneId || s.id) === sceneId
      );
      if (targetIdx !== -1 && targetIdx !== currentIndex) {
        setDirection(targetIdx > currentIndex ? 1 : -1);
        setShowFollowUps(false);
        setCurrentIndex(targetIdx);
        onActivePromptChange?.(sparkDeck[targetIdx]);
      } else if (targetIdx === -1 && typeof window !== 'undefined') {
        window.location.assign(`/studio/fireside?id=${sceneId}`);
      }
    },
    [sparkDeck, currentIndex, onActivePromptChange, isEditingScript, handleSaveScript, draftProse, activeProse, targetSceneId, onAutosaveProse, onSaveProse]
  );

  const currentText = currentSpark.sparks[currentLanguage] || currentSpark.sparks.en;
  const followUps = currentSpark.followUpQuestions[currentLanguage] || currentSpark.followUpQuestions.en || [];
  const photoPrompt = currentSpark.recommendedPhotoPrompt[currentLanguage] || currentSpark.recommendedPhotoPrompt.en;
  const activePart = useMemo(
    () => getPartForScene(currentSpark.linkedSceneId),
    [currentSpark.linkedSceneId]
  );
  const activePartHeading =
    currentLanguage === 'en'
      ? activePart.localizedTitles?.en || activePart.title
      : activePart.localizedTitles?.[currentLanguage] || activePart.localizedTitles?.gu || activePart.title;

  const partFirstSceneIndices = useMemo(() => {
    const seenParts = new Set<number>();
    const list: Array<{ partNumber: number; firstIdx: number }> = [];
    sparkDeck.forEach((spark, idx) => {
      const scene = spark.linkedSceneId ? getSceneById(spark.linkedSceneId) : undefined;
      const partNum = scene?.partNumber ?? getPartForScene(spark.linkedSceneId)?.partNumber ?? 1;
      if (!seenParts.has(partNum)) {
        seenParts.add(partNum);
        list.push({ partNumber: partNum, firstIdx: idx });
      }
    });
    return list;
  }, [sparkDeck]);

  const handleNextPart = useCallback(() => {
    if (partFirstSceneIndices.length <= 1) {
      handleNext();
      return;
    }
    const currentPartNum = linkedScene?.partNumber ?? activePart.partNumber ?? 1;
    const currentGroupIdx = partFirstSceneIndices.findIndex((g) => g.partNumber === currentPartNum);
    const nextGroupIdx = ((currentGroupIdx !== -1 ? currentGroupIdx : 0) + 1) % partFirstSceneIndices.length;
    const targetIdx = partFirstSceneIndices[nextGroupIdx].firstIdx;
    setDirection(1);
    setShowFollowUps(false);
    setCurrentIndex(targetIdx);
    onActivePromptChange?.(sparkDeck[targetIdx]);
  }, [partFirstSceneIndices, linkedScene?.partNumber, activePart.partNumber, handleNext, sparkDeck, onActivePromptChange]);

  const handlePrevPart = useCallback(() => {
    if (partFirstSceneIndices.length <= 1) {
      handlePrev();
      return;
    }
    const currentPartNum = linkedScene?.partNumber ?? activePart.partNumber ?? 1;
    const currentGroupIdx = partFirstSceneIndices.findIndex((g) => g.partNumber === currentPartNum);
    const prevGroupIdx =
      ((currentGroupIdx !== -1 ? currentGroupIdx : 0) - 1 + partFirstSceneIndices.length) %
      partFirstSceneIndices.length;
    const targetIdx = partFirstSceneIndices[prevGroupIdx].firstIdx;
    setDirection(-1);
    setShowFollowUps(false);
    setCurrentIndex(targetIdx);
    onActivePromptChange?.(sparkDeck[targetIdx]);
  }, [partFirstSceneIndices, linkedScene?.partNumber, activePart.partNumber, handlePrev, sparkDeck, onActivePromptChange]);

  const canonicalScene = linkedScene || (currentSpark.linkedSceneId ? getSceneById(currentSpark.linkedSceneId) : undefined);
  const canonicalPart = getPartForScene(canonicalScene?.id);
  const activePartRoman = activePartHeading.split(':')[0]?.trim() || `Part ${canonicalScene?.partNumber ?? 1}`;
  const activeSceneNumInPart = canonicalScene?.sceneNumber ?? 1;
  const totalScenesInActivePart = canonicalPart?.scenes?.length || 4;

  return (
    <div
      className={`w-full max-w-xl mx-auto flex flex-col items-center select-none ${className}`}
      style={{ touchAction: 'pan-y' }}
    >
      {/* 0a. Unified Studio Orientation & Soundcheck Dock (MW-100-C: anchored across all scenes, zero layout jump) */}
      {!hideInlineOrientationDock && (
        <div className="w-full mb-3">
          <OrientationSoundcheckDock
            activeLanguage={currentLanguage}
            warmupCompleted={warmupCompleted}
            onWarmupComplete={() => {
              setWarmupCompleted(true);
              onWarmupComplete?.();
            }}
          />
        </div>
      )}

      {/* 0b. Synchronised Part Header Stepper (Jumps to Next/Previous Part - Scene 1) */}
      {!hideInlineHeaderStepper && (
        <div className="w-full flex flex-col items-center mb-2.5 text-center">
          <div className="flex items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              data-testid="HS_FIRESIDE_HEADER_PREV_SCENE"
              onClick={handlePrevPart}
              aria-label="Jump to previous Part"
              title="Jump to previous Part (Scene 1)"
              style={{ minHeight: 44, minWidth: 44 }}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-stone-700/80 text-stone-200 hover:text-amber-300 font-mono text-lg font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              ‹
            </button>
            <div className="flex flex-col items-center min-w-0 px-1 text-center max-w-full">
              <span className="text-sm sm:text-base font-serif text-white font-normal leading-tight text-center break-words max-w-full">
                {activePartHeading}
              </span>
              <span
                data-testid="HS_FIRESIDE_HEADER_SCENE_SUBTITLE"
                className="text-[11px] font-mono text-amber-300/90 mt-0.5 leading-snug text-center break-words max-w-full whitespace-normal"
              >
                {activePartRoman} • Scene {activeSceneNumInPart} of {totalScenesInActivePart} • {primaryCardTitle}
              </span>
            </div>
            <button
              type="button"
              data-testid="HS_FIRESIDE_HEADER_NEXT_SCENE"
              onClick={handleNextPart}
              aria-label="Jump to next Part"
              title="Jump to next Part (Scene 1)"
              style={{ minHeight: 44, minWidth: 44 }}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-stone-700/80 text-stone-200 hover:text-amber-300 font-mono text-lg font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              ›
            </button>
          </div>
        </div>
      )}

      {/* 1. Compact 1-Tap 🌐 Language Popover & Hybrid Toggle (all HS_FIRESIDE_LANG_* buttons stay mounted in DOM) */}
      <div
        ref={languageMenuRef}
        className={`w-full max-w-xl mx-auto relative ${fireside2MobileMode ? 'hidden md:flex' : 'flex'} flex-col items-center mb-2`}
      >
        <div className="w-full flex items-center justify-center gap-2 px-2 py-1 rounded-2xl bg-stone-950/60 border border-stone-800/70">
          <button
            type="button"
            data-testid="HS_FIRESIDE_LANG_PICKER_TRIGGER"
            onClick={() => setIsLanguageMenuOpen((prev) => !prev)}
            aria-expanded={isLanguageMenuOpen}
            aria-haspopup="menu"
            aria-label={`Storytelling language: ${FIRESIDE_LANGUAGE_LABELS[currentLanguage]}. Tap to change language.`}
            className="min-h-[40px] px-3 py-1 rounded-xl text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{FIRESIDE_LANGUAGE_LABELS[currentLanguage].split(' ')[0]}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-amber-300/80 transition-transform ${
                isLanguageMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            data-testid="HS_FIRESIDE_HYBRID_TOGGLE_BTN"
            data-hotspot-id="HS_FIRESIDE_HYBRID_TOGGLE_BTN"
            onClick={handleHybridToggle}
            title="Focus: Bilingual (Subtitled) — Show or hide mother-tongue subtitles alongside English."
            aria-label="Focus: Bilingual (Subtitled) — Show or hide mother-tongue subtitles alongside English."
            aria-pressed={effectiveHybrid}
            className={`min-h-[40px] px-3 py-1 rounded-xl text-xs font-mono font-semibold transition-all duration-200 cursor-pointer border inline-flex items-center gap-1.5 ${
              effectiveHybrid
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50 shadow-sm shadow-emerald-500/10'
                : 'bg-white/5 text-neutral-300 border-white/15 hover:border-amber-500/40 hover:text-amber-200'
            }`}
          >
            <span>{effectiveHybrid ? 'HYBRID: ON' : 'HYBRID: OFF'}</span>
          </button>
        </div>

        {/* Always-mounted 4-language popover options (toggled cleanly via CSS hidden) */}
        <div
          aria-label="Choose storytelling language"
          data-testid="HS_FIRESIDE_LANG_POPOVER_MENU"
          className={`${
            isLanguageMenuOpen ? 'flex' : 'hidden'
          } flex-wrap items-center justify-center gap-1.5 mt-1.5 p-1.5 rounded-2xl bg-stone-950/95 border border-amber-500/35 shadow-xl w-full`}
        >
          {LANGUAGES.map((lang) => {
            const isActive = currentLanguage === lang;
            return (
              <button
                key={lang}
                type="button"
                data-hotspot-id={`HS_FIRESIDE_LANG_${lang.toUpperCase()}`}
                onClick={() => {
                  handleLanguageSelect(lang);
                  setIsLanguageMenuOpen(false);
                }}
                style={{ minHeight: 40 }}
                className={`min-h-[40px] px-3 py-1 rounded-xl text-xs font-medium transition-all duration-200 cursor-pointer border flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-200 border-amber-500/50 shadow-sm shadow-amber-500/10'
                    : 'bg-white/5 text-neutral-300 border-white/10 hover:border-white/25 hover:text-white'
                }`}
                aria-label={`Switch storytelling language to ${FIRESIDE_LANGUAGE_LABELS[lang]}`}
                aria-pressed={isActive}
              >
                <Globe className="w-3.5 h-3.5 opacity-70" />
                <span>{FIRESIDE_LANGUAGE_LABELS[lang].split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1c. Chapter Spine Rail — Unified Responsive Scene Navigation (MW-100 / MW-100-C) */}
      {spineScenes.length > 0 && (
        <div className={`w-full max-w-xl mx-auto mb-2.5 ${fireside2MobileMode ? 'hidden md:block' : ''}`}>
          <ChapterSpineRail
            scenes={spineScenes}
            activeSceneId={activeSceneId}
            onSelectScene={handleSelectScene}
            orientation="horizontal"
            className="rounded-xl"
          />
        </div>
      )}

      {/* 2. The Single Interactive Story Spark Card */}
      <div className="w-full max-w-xl mx-auto relative min-h-[360px] sm:min-h-[400px]">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={`${currentSpark.id}-${currentIndex}`}
            data-testid="HS_FIRESIDE_PROMPT_CAROUSEL_CARD"
            custom={direction}
            drag={canSwipeActs ? 'x' : false}
            dragDirectionLock={true}
            dragSnapToOrigin={true}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.15}
            onTouchStart={handleActSwipeTouchStart}
            onTouchEnd={handleActSwipeTouchEnd}
            onDragEnd={(_e, { offset, velocity }) => {
              if (!canSwipeActs) return;
              const absX = Math.abs(offset.x);
              const absY = Math.abs(offset.y);
              if (absX < 50 && Math.abs(velocity.x) < 320) return;
              if (absY > 0 && absX < absY * 1.5) return;
              if (offset.x < -50 || velocity.x < -320) {
                stepActBySwipe(1);
              } else if (offset.x > 50 || velocity.x > 320) {
                stepActBySwipe(-1);
              }
            }}
            initial={{ opacity: 0, x: direction > 0 ? 50 : -50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction > 0 ? -50 : 50 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            style={{ overflow: 'clip' }}
            className="w-full max-w-xl mx-auto bg-[#171717]/95 border border-amber-500/25 hover:border-amber-500/40 rounded-3xl p-4 sm:p-8 shadow-2xl backdrop-blur-md flex flex-col justify-between transition-colors relative overflow-clip shrink-0"
          >
            {/* Ambient Background Warmth */}
            <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

            <div>
              {/* Clean Editorial Rule (UI-MW-141): Unified editorial line replacing badge salad */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center flex-wrap gap-2 text-xs font-mono text-stone-400">
                  {/* Accessibility metadata hooks preserved as sr-only */}
                  <span
                    data-testid="carousel-category-badge"
                    title={categoryMeta.tooltip}
                    className="sr-only"
                  >
                    <CategoryIcon className="w-3.5 h-3.5" />
                    {categoryMeta.label}
                  </span>

                  <span
                    data-testid="carousel-scene-number-badge"
                    title={
                      linkedScene
                        ? `Curriculum Position: ${linkedScene.partTitle.includes('(') ? linkedScene.partTitle : linkedScene.partTitle.replace(': ', ' (') + ')'}, Scene ${linkedScene.sceneNumber} of 11 in your Generational Vault.`
                        : 'Curriculum Position: Part I (Roots and Foundations), Scene 1 of 11 in your Generational Vault.'
                    }
                    className={hideInlineHeaderStepper ? 'sr-only' : 'font-semibold text-stone-200'}
                  >
                    {linkedScene ? linkedScene.partTitle.split(':')[0] : activePartHeading.split(':')[0]}
                    <span className="sr-only"> • Scene {linkedScene?.sceneNumber || activeSceneNumInPart}</span>
                  </span>

                  {!hideInlineHeaderStepper && <span className="text-stone-600">•</span>}

                  <span
                    data-testid="carousel-story-progress-pill"
                    className={hideInlineHeaderStepper ? 'sr-only' : 'text-stone-300 font-medium'}
                  >
                    Scene {activeSceneNumInPart} of {totalScenesInActivePart}
                  </span>

                  {(currentSceneMemory?.status === 'published' || (currentSceneMemory as any)?.currentStatus === 'published') && (
                    <>
                      {!hideInlineHeaderStepper && <span className="text-stone-600">•</span>}
                      <span
                        data-testid="HS_FIRESIDE_BADGE_IN_CINEMA"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-mono font-bold uppercase tracking-wider shadow-[0_0_10px_rgba(16,185,129,0.2)]"
                      >
                        IN CINEMA
                      </span>
                    </>
                  )}

                  {isCurrentSceneRecommended && !hasCurrentTake && !hasCurrentDraftProse && (
                    <>
                      {!hideInlineHeaderStepper && <span className="text-stone-600">•</span>}
                      <span
                        data-testid="HS_FIRESIDE_CROWN_NEXT_RECOMMENDED"
                        className="text-amber-400 font-semibold"
                      >
                        Recommended
                        <span className="sr-only">NEXT RECOMMENDED</span>
                      </span>
                    </>
                  )}

                  {/* Test compatibility & status bridges preserved as sr-only */}
                  <div
                    data-testid={cardEditingAuthority !== 'desktop_locked' ? 'carousel-mobile-recording-badge' : 'carousel-lifecycle-status-badges'}
                    title={cardEditingAuthority !== 'desktop_locked' ? 'Captured on Fireside Mobile • Full cross-device editing enabled' : undefined}
                    className="sr-only"
                  >
                    {hasCurrentTake && !isCurrentDraftState ? (
                      <>
                        <span data-testid="HS_FIRESIDE_BADGE_CAPTURED" className="bg-teal-950/80 text-teal-300 border border-teal-500/40 text-xs font-mono px-2 py-0.5 rounded-md font-bold">CAPTURED</span>
                        <span data-testid="HS_FIRESIDE_BADGE_PRE_RELEASE" className="bg-purple-950/80 text-purple-300 border border-purple-500/40 text-xs font-mono px-2 py-0.5 rounded-md font-bold">PRE-RELEASE</span>
                      </>
                    ) : hasCurrentTake || hasCurrentDraftProse ? (
                      <>
                        <span data-testid="HS_FIRESIDE_BADGE_CAPTURED" className="bg-teal-950/80 text-teal-300 border border-teal-500/40 text-xs font-mono px-2 py-0.5 rounded-md font-bold">CAPTURED</span>
                        <span data-testid="HS_FIRESIDE_BADGE_STUDIO_DRAFT" className="bg-amber-950/80 text-amber-300 border border-amber-500/40 text-xs font-mono px-2 py-0.5 rounded-md font-bold">STUDIO DRAFT</span>
                      </>
                    ) : (
                      <span data-testid="HS_FIRESIDE_BADGE_READY_FOR_ACTION" className="bg-sky-500/10 text-sky-400 border border-sky-500/30 text-xs font-mono px-2 py-0.5 rounded-md font-bold">READY FOR ACTION</span>
                    )}
                  </div>

                  {cardEditingAuthority === 'desktop_locked' && (
                    <span
                      data-testid="carousel-studio-master-badge"
                      title="Authored in Desktop Studio • Full cross-device editing enabled"
                      className="sr-only"
                    >
                      ✨ Studio Master
                    </span>
                  )}

                  {currentSpark.suggestedMediaMode && (
                    <span
                      data-testid="carousel-media-badge"
                      title="Recommended Capture Mode: Intimate selfie video with live teleprompter."
                      className="sr-only"
                    >
                      {currentSpark.suggestedMediaMode === 'video' ? 'Video Memo' : 'Voice & Photos'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {fireside2MobileMode && (
                    <span
                      data-testid="HS_FIRESIDE_CAROUSEL_SCENE_BADGE"
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider shadow-sm"
                      title={`Active Chapter & Scene: ${activePartRoman} • Scene ${activeSceneNumInPart} of ${totalScenesInActivePart}`}
                    >
                      {activePartRoman.toUpperCase()} • SCENE {activeSceneNumInPart} OF {totalScenesInActivePart}
                    </span>
                  )}

                  {fireside2MobileMode && hasSceneCompletedReel && effectiveEditExpanded && !isRecordingActive && (
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CAROUSEL_DONE_EDIT_BTN"
                      data-hotspot-id="HS_FIRESIDE_CAROUSEL_DONE_EDIT_BTN"
                      onClick={() => {
                        if (isEditingScript) {
                          const trimmed = draftProse.trim();
                          if (trimmed.length > 0 && trimmed !== activeProse) {
                            handleSaveScript();
                          } else {
                            handleCancelEditScript();
                          }
                        }
                        setConfirmedEditSceneId(null);
                        setPendingEditTargetTab(null);
                        setPendingCoordsSheetAfterConfirm(false);
                        setEffectiveEditIntent(false);
                        onDoneEditing?.();
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-[11px] font-mono font-bold inline-flex items-center gap-1 shadow-md shadow-emerald-500/20 cursor-pointer transition-colors"
                      title="Save any script changes and return to the Cinema Screening Stage"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Done Editing</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-hotspot-id="HS_FIRESIDE_RANDOM_SPARK_BTN"
                    onClick={handleRandom}
                    title="Surprise me with a random memory prompt"
                    className="p-1.5 text-neutral-400 hover:text-amber-300 transition-colors bg-white/5 hover:bg-white/10 rounded-full border border-white/10 cursor-pointer"
                    aria-label="Pick random prompt"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 5-Act Production Status Spine & Horizontal Swipe Pager (Script -> Weave -> Record -> Cut -> Premiere) */}
              <div
                data-testid="HS_FIRESIDE_ACT_SPINE"
                className="mb-3 p-1.5 rounded-2xl bg-black/40 border border-white/10 space-y-1.5"
              >
                <div className="w-full grid grid-cols-5 gap-1 p-0.5 font-mono">
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_ACT_TAB_1"
                    onClick={() => handleSelectActTab('act1')}
                    aria-pressed={selectedActTab === 'act1'}
                    aria-label="Act I: Script — Review or edit your story hook and narrative prose in-place."
                    title="Act I: Script — Review or edit your story hook and narrative prose in-place."
                    className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center font-mono ${
                      selectedActTab === 'act1'
                        ? fireside2MobileMode
                          ? 'border-sky-500/50 bg-sky-950/75 text-sky-300 font-bold ring-2 ring-sky-400/60 shadow-md shadow-sky-500/20'
                          : 'border-sky-500/50 bg-stone-900/90 text-sky-300 font-bold ring-1 ring-sky-400/40'
                        : fireside2MobileMode
                        ? 'bg-stone-950/70 border-stone-800/80 text-stone-400 hover:text-stone-200 hover:border-stone-700 font-medium opacity-75'
                        : activeProse
                        ? 'bg-stone-900/40 border-stone-800 text-stone-300 hover:text-sky-300 hover:border-sky-500/30 font-medium'
                        : 'bg-stone-900/20 border-stone-800/60 text-stone-400 hover:bg-stone-900/40'
                    }`}
                  >
                    <span className="sm:hidden flex flex-col items-center justify-center gap-0.5 leading-tight text-[9px]">
                      <span className="font-bold leading-none"><span className="text-amber-400">{activeProse ? '✓ ' : '● '}</span>I</span>
                      <span className="sr-only"> • </span>
                      <span className="tracking-tight leading-none">SCRIPT</span>
                    </span>
                    <span className="hidden sm:inline text-[11px]">
                      <span className="text-amber-400">{activeProse ? '✓ ' : '● '}</span>I • SCRIPT
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_ACT_TAB_2"
                    onClick={() => handleSelectActTab('act2')}
                    aria-pressed={selectedActTab === 'act2'}
                    aria-label="Act II: Weave — Inspect and pulse-highlight sensory anchor cues in-place."
                    title="Act II: Weave — Inspect and pulse-highlight sensory anchor cues in-place."
                    className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center font-mono ${
                      selectedActTab === 'act2'
                        ? fireside2MobileMode
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100 font-bold ring-2 ring-amber-400/70 shadow-md shadow-amber-500/20'
                          : 'border-amber-500/50 bg-amber-950/40 text-amber-300 font-bold ring-1 ring-amber-400/40'
                        : fireside2MobileMode
                        ? 'bg-stone-950/70 border-stone-800/80 text-stone-400 hover:text-stone-200 hover:border-stone-700 font-medium opacity-75'
                        : hasSceneCompletedReel || activeProductionStage >= 2
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 font-bold hover:bg-amber-500/20'
                        : activeProse
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 font-bold hover:bg-amber-500/25'
                        : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="sm:hidden flex flex-col items-center justify-center gap-0.5 leading-tight text-[9px]">
                      <span className="font-bold leading-none">{hasSceneCompletedReel || activeProductionStage >= 2 ? '✓ ' : activeProse ? '● ' : '○ '}II</span>
                      <span className="sr-only"> • </span>
                      <span className="tracking-tight leading-none">WEAVE</span>
                    </span>
                    <span className="hidden sm:inline text-[11px]">
                      {hasSceneCompletedReel || activeProductionStage >= 2 ? '✓ ' : activeProse ? '● ' : '○ '}II • WEAVE
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_ACT_TAB_3"
                    onClick={() => {
                      const isUnwovenScene =
                        !Boolean(effectiveVisionDeck?.productionTakes?.length) &&
                        !Boolean(currentSceneMemory?.activeVision?.trim()) &&
                        !hasSceneCompletedReel &&
                        activeProductionStage < 2 &&
                        !rawDraftAct3ConfirmedByScene[targetSceneId];
                      if (
                        fireside2MobileMode &&
                        !isShowcaseMode &&
                        selectedActTab === 'act1' &&
                        isUnwovenScene
                      ) {
                        setShowAct2SoftChoicePrompt(true);
                        return;
                      }
                      handleSelectActTab('act3');
                    }}
                    aria-pressed={selectedActTab === 'act3'}
                    aria-label="Act III: Record — Capture your spoken voice or selfie video performance in-place."
                    title="Act III: Record — Capture your spoken voice or selfie video performance in-place."
                    className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center font-mono ${
                      selectedActTab === 'act3'
                        ? fireside2MobileMode
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100 font-bold ring-2 ring-amber-400/70 shadow-md shadow-amber-500/20'
                          : 'border-amber-500/50 bg-amber-950/40 text-amber-300 font-bold ring-1 ring-amber-400/40'
                        : fireside2MobileMode
                        ? 'bg-stone-950/70 border-stone-800/80 text-stone-400 hover:text-stone-200 hover:border-stone-700 font-medium opacity-75'
                        : hasSceneCompletedReel || activeProductionStage >= 3
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 font-bold hover:bg-amber-500/20'
                        : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="sm:hidden flex flex-col items-center justify-center gap-0.5 leading-tight text-[9px]">
                      <span className="font-bold leading-none">{hasSceneCompletedReel || activeProductionStage >= 3 ? '✓ ' : '○ '}III</span>
                      <span className="sr-only"> • </span>
                      <span className="tracking-tight leading-none">RECORD</span>
                    </span>
                    <span className="hidden sm:inline text-[11px]">
                      {hasSceneCompletedReel || activeProductionStage >= 3 ? '✓ ' : '○ '}III • RECORD
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_ACT_TAB_4"
                    onClick={() => handleSelectActTab('act4')}
                    aria-pressed={selectedActTab === 'act4'}
                    aria-label="Act IV: Cut & Screening — Review your recorded reel, mood, and takes in-place."
                    title="Act IV: Cut & Screening — Review your recorded reel, mood, and takes in-place."
                    className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center font-mono ${
                      selectedActTab === 'act4'
                        ? fireside2MobileMode
                          ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100 font-bold ring-2 ring-emerald-400/80 shadow-md shadow-emerald-500/25'
                          : 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300 font-bold ring-1 ring-emerald-400/40'
                        : fireside2MobileMode
                        ? 'bg-stone-950/70 border-stone-800/80 text-stone-400 hover:text-stone-200 hover:border-stone-700 font-medium opacity-75'
                        : isMasteredScene || activeProductionStage >= 4 || hasSceneCompletedReel
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold hover:bg-emerald-500/20'
                        : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="sm:hidden flex flex-col items-center justify-center gap-0.5 leading-tight text-[9px]">
                      <span className="font-bold leading-none">{isMasteredScene || activeProductionStage >= 4 ? '✓ ' : '○ '}IV</span>
                      <span className="sr-only"> • REEL </span>
                      <span className="tracking-tight leading-none">CUT</span>
                    </span>
                    <span className="hidden sm:inline text-[11px]">
                      {isMasteredScene || activeProductionStage >= 4 ? '✓ ' : '○ '}IV • CUT<span className="sr-only"> IV • REEL</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_ACT_TAB_5"
                    onClick={() => handleSelectActTab('act5')}
                    aria-pressed={selectedActTab === 'act5'}
                    aria-label="Act V: Premiere — Publish to Family Cinema and share your private family link."
                    title="Act V: Premiere — Publish to Family Cinema and share your private family link."
                    className={`min-h-[44px] px-1 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex items-center justify-center font-mono ${
                      selectedActTab === 'act5'
                        ? fireside2MobileMode
                          ? 'border-emerald-400 bg-emerald-500/35 text-emerald-100 font-bold ring-2 ring-emerald-400/80 shadow-md shadow-emerald-500/25'
                          : 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200 font-bold ring-1 ring-emerald-400/50'
                        : fireside2MobileMode
                        ? 'bg-stone-950/70 border-stone-800/80 text-stone-400 hover:text-stone-200 hover:border-stone-700 font-medium opacity-75'
                        : currentSceneMemory?.status === 'published'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-bold hover:bg-emerald-500/30'
                        : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="sm:hidden flex flex-col items-center justify-center gap-0.5 leading-tight text-[9px]">
                      <span className="font-bold leading-none">{currentSceneMemory?.status === 'published' ? '✓ ' : '○ '}V</span>
                      <span className="sr-only"> • </span>
                      <span className="tracking-tight leading-none">PREMIERE</span>
                    </span>
                    <span className="hidden sm:inline text-[11px]">
                      {currentSceneMemory?.status === 'published' ? '✓ ' : '○ '}V • PREMIERE
                    </span>
                  </button>
                </div>

                {fireside2MobileMode && (
                  <p
                    data-testid="HS_FIRESIDE_ACTIVE_ACT_CAPTION"
                    className="text-center text-[10px] font-mono uppercase tracking-wider text-amber-200/90 pt-0.5"
                  >
                    {selectedActTab === 'act5'
                      ? isPublishedInCinema
                        ? 'Viewing Act V of V · Premiered in Family Cinema'
                        : 'Viewing Act V of V · Ready to Premiere'
                      : selectedActTab === 'act4'
                      ? 'Viewing Act IV of V · Screening Stage'
                      : selectedActTab === 'act3'
                      ? 'Viewing Act III of V · Recording Floor'
                      : selectedActTab === 'act2'
                      ? 'Viewing Act II of V · Sensory Weave'
                      : 'Viewing Act I of V · Script Bench'}
                  </p>
                )}

                {fireside2MobileMode && canSwipeActs && (
                  <p
                    data-testid="fireside-act-swipe-hint"
                    className="md:hidden text-center text-[10px] font-mono text-stone-400"
                  >
                    ← Swipe left or right across Acts I–V →
                  </p>
                )}

                {(Boolean(activeProse && activeProse.trim().length > 0) || activeProductionStage >= 2) &&
                  !(hideCompletedDuplicateActions && hasCurrentTake && stageProgression.nextTab === 'act4') && (
                  <div className={`${fireside2MobileMode ? 'hidden md:flex' : 'flex'} items-center justify-between gap-2 pt-0.5`}>
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_SPINE_PROGRESS_BTN"
                      data-hotspot-id="HS_FIRESIDE_SPINE_PROGRESS_BTN"
                      onClick={() => {
                        if (stageProgression.nextTab === 'act4') {
                          handleSelectActTab('act4');
                          onOpenScreeningRoom?.();
                        } else if (stageProgression.nextTab === 'act3') {
                          handleSelectActTab('act3');
                          handleSelectCurrent();
                          scrollToActiveSoundstage();
                        } else {
                          handleSelectActTab('act2');
                        }
                      }}
                      title={stageProgression.title}
                      className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-[11px] font-mono font-semibold text-center transition-colors cursor-pointer"
                    >
                      {stageProgression.spineLabel}
                    </button>
                  </div>
                )}
              </div>

              {/* MW-447 (#5): Soft Choice Gate when tapping Act III directly from Act I before weaving */}
              {showAct2SoftChoicePrompt && (
                <div
                  data-testid="HS_FIRESIDE_ACT2_SOFT_CHOICE_BANNER"
                  className="mb-3.5 p-4 rounded-2xl bg-gradient-to-b from-amber-500/15 via-stone-950/95 to-stone-950 border border-amber-400/55 space-y-3 shadow-xl"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Weave Your Script in Act II First?</span>
                    </p>
                    <p className="text-xs text-stone-200 leading-relaxed">
                      Act II crafts 5 Soundstage visions with 1-tap Original revert and highlights spoken cadence cues before you step onto the Recording Floor.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_SOFT_GATE_GO_ACT2_BTN"
                      onClick={() => {
                        setShowAct2SoftChoicePrompt(false);
                        handleSelectActTab('act2');
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-mono font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-stone-950 shrink-0" />
                      <span>Weave in Act II First (Recommended)</span>
                    </button>
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_SOFT_GATE_PROCEED_RAW_BTN"
                      onClick={() => {
                        setRawDraftAct3ConfirmedByScene((prev) => ({
                          ...prev,
                          [targetSceneId]: true,
                        }));
                        setShowAct2SoftChoicePrompt(false);
                        handleSelectActTab('act3');
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 font-mono font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <span>Proceed with Raw Draft →</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Sandbox Free Forever Locked Chapter Preview Banner (Part II–VI Parity with StudioDashboard.tsx:374) */}
              {isLockedPreview && (
                <div
                  data-testid="HS_FIRESIDE_LOCKED_PREVIEW_BANNER"
                  className="mb-3.5 p-3.5 rounded-2xl bg-amber-950/35 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Premium Chapter Preview (Free Forever Plan)</span>
                    </p>
                    <p className="text-xs text-stone-300 leading-relaxed">
                      Part I (4 scenes) is unlocked forever. Upgrade to a Director Pass or Generational Vault to weave and record this chapter.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="HS_FIRESIDE_CARD_UPGRADE_BTN"
                    onClick={() => onOpenUpgradeSheet?.()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-mono font-bold text-xs shrink-0 cursor-pointer shadow-md"
                  >
                    Upgrade →
                  </button>
                </div>
              )}

              {/* Memory Prompt Heading (Bilingual Hierarchy — MW-88-T3 & MW-88-T6 HYBRID Gate) & Spark Prose */}
              <div className="mb-3">
                <h3
                  data-testid="carousel-card-primary-title"
                  className="text-base sm:text-lg font-semibold text-amber-400/95 tracking-wide leading-snug break-words whitespace-normal"
                >
                  <span className="break-words whitespace-normal">{primaryCardTitle}</span>
                </h3>
                {(() => {
                  const rawSourceMem = (rawSceneMemory ?? currentSceneMemory) as Record<string, any> | undefined;
                  const computedLabel =
                    localProseOverride !== null
                      ? formatUkEditedTimestamp(Date.now())
                      : formatMemoryUkEditedLabel(rawSourceMem);
                  if (!computedLabel) return null;
                  const statusPrefix = isPublishedInCinema
                    ? '🚀 In Cinema'
                    : hasSceneCompletedReel
                    ? '🎬 Recorded'
                    : resolveSceneActivityStatusLabel(rawSourceMem);
                  return (
                    <p
                      data-testid="carousel-card-edited-timestamp"
                      className="mt-0.5 text-[11px] font-mono text-stone-400 flex items-center gap-1.5 flex-wrap"
                    >
                      <span className="text-amber-300/90 font-semibold">{statusPrefix}</span>
                      <span>·</span>
                      <span>{computedLabel}</span>
                    </p>
                  );
                })()}
                {/* Synchronised Memory Coordinates Strip (Compact 1-tap bottom-sheet chip on < md mobile in Fireside 2.0; full bar on md+) */}
                {fireside2MobileMode && (
                  <div className={`${isShowcaseMode ? 'hidden' : 'md:hidden'} mt-2 flex flex-wrap items-center gap-1.5`}>
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CHIP_COORDS"
                      onClick={() => {
                        if (isLockedPreview) {
                          onOpenUpgradeSheet?.();
                          return;
                        }
                        if (isContinuityGateRequired && !isContinuityConfirmed) {
                          setPendingCoordsSheetAfterConfirm(true);
                          setEffectiveEditIntent(true);
                          return;
                        }
                        setIsCoordsSheetOpen(true);
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-stone-700/80 text-stone-200 text-[11px] font-mono inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate max-w-[200px]">
                        {activeCoordinateLocation &&
                        activeCoordinateLocation !== 'undefined' &&
                        activeCoordinateLocation !== 'none'
                          ? activeCoordinateLocation
                          : 'Where & When'}
                        {activeCoordinateYear &&
                        activeCoordinateYear !== 'none' &&
                        activeCoordinateYear !== '-' &&
                        activeCoordinateYear !== 'undefined'
                          ? ` · ${activeCoordinateYear}`
                          : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CHIP_DEEPEN"
                      onClick={() => setShowFollowUps((prev) => !prev)}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Deepen</span>
                    </button>

                    {photoPrompt && (
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_CHIP_PHOTO"
                        onClick={() => {
                          if (isLockedPreview) {
                            onOpenUpgradeSheet?.();
                            return;
                          }
                          onPhotoPromptClick?.(photoPrompt);
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-amber-500/25 text-amber-200 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>Photo</span>
                      </button>
                    )}
                  </div>
                )}

                <div className={`mt-2.5 ${isShowcaseMode ? 'hidden' : fireside2MobileMode ? 'hidden md:block' : ''}`}>
                  <MemoryCoordinatesBar
                    location={activeCoordinateLocation}
                    country={activeCoordinateCountry}
                    day={activeCoordinateDay}
                    month={activeCoordinateMonth}
                    year={activeCoordinateYear}
                    narratorAgeAtTime={activeCoordinateAge}
                    onChangeLocation={(val) => handleUpdateCoordinate('location', val)}
                    onChangeCountry={(val) => handleUpdateCoordinate('country', val)}
                    onChangeDay={(val) => handleUpdateCoordinate('day', val)}
                    onChangeMonth={(val) => handleUpdateCoordinate('month', val)}
                    onChangeYear={(val) => handleUpdateCoordinate('year', val)}
                    onChangeAge={(val) => handleUpdateCoordinate('narratorAgeAtTime', val)}
                    variant="fireside"
                  />
                </div>
                <h3 className="hidden" aria-hidden="true">
                </h3>
                {showSecondarySubtitle && secondaryCardTitle && secondaryCardTitle !== primaryCardTitle && (
                  <p
                    data-testid="carousel-card-secondary-title"
                    className="text-xs sm:text-sm font-medium text-amber-200/75 tracking-wide mt-0.5 leading-snug"
                  >
                    {secondaryCardTitle}
                  </p>
                )}
              </div>

              {isShowcaseMode ? (() => {
                const activeShowcaseTakes = Array.isArray(currentSceneMemory?.takes)
                  ? currentSceneMemory.takes.filter((t) => t.status !== 'outtake' && t.status !== 'purged')
                  : [];
                const preferredShowcaseTake =
                  activeShowcaseTakes.find((t) => t.status === 'master') ||
                  activeShowcaseTakes.find((t) => t.isPreferred) ||
                  activeShowcaseTakes[0] ||
                  null;
                const firstPhotoObj = Array.isArray(currentSceneMemory?.photos)
                  ? currentSceneMemory.photos[0]
                  : null;
                const showcasePosterUrl =
                  (currentSceneMemory as any)?.posterUrl ||
                  (currentSceneMemory as any)?.thumbnailUrl ||
                  (firstPhotoObj
                    ? typeof firstPhotoObj === 'string'
                      ? firstPhotoObj
                      : (firstPhotoObj as any).storageUrl ||
                        (firstPhotoObj as any).localUri ||
                        (firstPhotoObj as any).url ||
                        null
                    : null);
                const isVideoReel =
                  preferredShowcaseTake?.mediaMode === 'video' ||
                  (!preferredShowcaseTake?.mediaMode && Boolean(currentSceneMemory?.videoUrl));
                const candidateVideoUrl = isVideoReel
                  ? preferredShowcaseTake?.mediaUrl || currentSceneMemory?.videoUrl || null
                  : null;
                const canUseVideoFrame =
                  !showcasePosterUrl &&
                  typeof candidateVideoUrl === 'string' &&
                  /^https?:\/\//i.test(candidateVideoUrl);
                const durationSecs = preferredShowcaseTake?.durationSeconds || 0;
                const formattedDur =
                  durationSecs > 0
                    ? `${Math.floor(durationSecs / 60)}m ${String(Math.round(durationSecs % 60)).padStart(2, '0')}s`
                    : 'Recorded Reel';
                const datelineParts = [
                  activeCoordinateLocation &&
                  activeCoordinateLocation !== 'undefined' &&
                  activeCoordinateLocation !== 'none'
                    ? activeCoordinateLocation
                    : null,
                  activeCoordinateCountry &&
                  activeCoordinateCountry !== 'undefined' &&
                  activeCoordinateCountry !== 'none'
                    ? activeCoordinateCountry
                    : null,
                  activeCoordinateYear &&
                  activeCoordinateYear !== 'undefined' &&
                  activeCoordinateYear !== 'none' &&
                  activeCoordinateYear !== '-'
                    ? activeCoordinateYear
                    : null,
                  typeof activeCoordinateAge === 'number' && activeCoordinateAge > 0
                    ? `Age ${activeCoordinateAge}`
                    : null,
                ].filter(Boolean);
                const showcasePhotosCount = Array.isArray(currentSceneMemory?.photos)
                  ? currentSceneMemory.photos.length
                  : 0;
                const shareDocId = resolveDocIdForScene
                  ? resolveDocIdForScene(targetSceneId)
                  : currentSceneMemory?.id || targetSceneId;

                const handleShowcaseShare = async () => {
                  const shareUrl =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/cinema?id=${encodeURIComponent(shareDocId)}`
                      : `https://memoryweaver.studio/cinema?id=${encodeURIComponent(shareDocId)}`;
                  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                    try {
                      await navigator.share({
                        title: `${primaryCardTitle} — Family Cinema`,
                        text: `Watch "${primaryCardTitle}" in our Family Cinema:`,
                        url: shareUrl,
                      });
                      return;
                    } catch (err: any) {
                      if (err?.name === 'AbortError') return;
                    }
                  }
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    toast.success('Family Cinema screening link copied!');
                  } catch {
                    toast.info(shareUrl);
                  }
                };

                return (
                  <div
                    id="HS_FIRESIDE_CAROUSEL_SHOWCASE_CARD"
                    data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_CARD"
                    data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_CARD"
                    className="space-y-3.5"
                  >
                    {/* Enlarged 16:9 Theatrical Movie Screening Hero Stage */}
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_POSTER_BTN"
                      data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_POSTER_BTN"
                      onClick={() => onOpenScreeningRoom?.()}
                      aria-label={`Watch ${primaryCardTitle} in Fireside Screening Room`}
                      className="relative w-full aspect-[16/9] min-h-[220px] sm:min-h-[260px] rounded-2xl overflow-hidden border border-emerald-500/45 hover:border-amber-400/70 bg-gradient-to-br from-stone-950 via-emerald-950/35 to-amber-950/30 shadow-[0_0_35px_rgba(16,185,129,0.16)] flex flex-col justify-between p-3.5 sm:p-5 text-left cursor-pointer group transition-all"
                    >
                      {showcasePosterUrl ? (
                        <img
                          src={showcasePosterUrl}
                          alt={primaryCardTitle}
                          className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                        />
                      ) : canUseVideoFrame ? (
                        <video
                          src={`${candidateVideoUrl}#t=0.5`}
                          preload="metadata"
                          muted
                          playsInline
                          disablePictureInPicture
                          aria-hidden="true"
                          data-testid="HS_FIRESIDE_SHOWCASE_VIDEO_FRAME"
                          className="absolute inset-0 w-full h-full object-cover opacity-65 pointer-events-none"
                        />
                      ) : null}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/40 pointer-events-none" />
                      <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-emerald-400/80 via-amber-300/90 to-emerald-400/80 pointer-events-none" />

                      {/* Top Poster Badges: Status + Provenance */}
                      <div className="relative z-10 w-full flex items-center justify-between gap-2 flex-wrap">
                        {isPublishedInCinema ? (
                          <span
                            data-testid="HS_FIRESIDE_SHOWCASE_STATUS_BADGE"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-[11px] font-mono font-bold uppercase tracking-wider shadow-sm backdrop-blur-sm"
                          >
                            <Rocket className="w-3.5 h-3.5 text-amber-300" />
                            <span>In Cinema</span>
                          </span>
                        ) : (
                          <span
                            data-testid="HS_FIRESIDE_SHOWCASE_STATUS_BADGE"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-950/85 border border-teal-400/50 text-teal-200 text-[11px] font-mono font-bold uppercase tracking-wider shadow-sm backdrop-blur-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-300" />
                            <span>Captured</span>
                          </span>
                        )}

                        <span
                          data-testid="HS_FIRESIDE_SHOWCASE_ORIGIN_BADGE"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 border border-amber-400/35 text-amber-200 text-[10px] font-mono font-semibold uppercase tracking-wider backdrop-blur-sm"
                        >
                          <Film className="w-3 h-3 text-amber-400" />
                          <span>
                            {cardEditingAuthority === 'desktop_locked'
                              ? `Soundstage · ${activeWeaveLabel}`
                              : 'Fireside Studio'}
                          </span>
                        </span>
                      </div>

                      {/* Centre Big 64px Movie & Play Medallion */}
                      <div className="relative z-10 my-auto mx-auto flex flex-col items-center gap-2">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/95 group-hover:bg-emerald-400 text-stone-950 border-2 border-amber-300/80 shadow-[0_0_32px_rgba(16,185,129,0.55)] flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                          <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-stone-950 text-stone-950 ml-1" />
                        </div>
                        <span className="px-3 py-0.5 rounded-full bg-black/75 border border-white/15 text-[11px] font-mono font-semibold text-amber-200 tracking-wide">
                          2.39:1 Fireside Screening Room
                        </span>
                      </div>

                      {/* Bottom Poster Strip: Compact Dateline + Duration / Photo Count */}
                      <div className="relative z-10 w-full flex items-center justify-between gap-2 flex-wrap">
                        <span
                          data-testid="HS_FIRESIDE_SHOWCASE_DATELINE"
                          className="inline-flex items-center gap-1.5 text-[11px] font-mono text-stone-200 bg-black/65 border border-white/10 px-2.5 py-1 rounded-xl"
                        >
                          <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>
                            {datelineParts.length > 0
                              ? datelineParts.join(' · ')
                              : `${activePartRoman} · Scene ${activeSceneNumInPart}`}
                          </span>
                        </span>

                        <div className="inline-flex items-center gap-1.5">
                          {showcasePhotosCount > 1 && (
                            <span className="px-2.5 py-1 rounded-xl bg-black/70 border border-amber-400/30 text-[11px] font-mono text-amber-200 inline-flex items-center gap-1">
                              <Camera className="w-3 h-3 text-amber-400" />
                              <span>{showcasePhotosCount} Photos</span>
                            </span>
                          )}
                          <span className="px-2.5 py-1 rounded-xl bg-black/75 border border-emerald-400/35 text-[11px] font-mono font-bold text-emerald-200">
                            {formattedDur}
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Calm Read-Only Story Excerpt (Zero Accidental Click-to-Type) */}
                    {activeProse && (
                      <div
                        data-testid="HS_FIRESIDE_SHOWCASE_QUOTE"
                        className="p-3.5 sm:p-4 rounded-2xl bg-stone-950/85 border border-stone-800/80 flex flex-col gap-2"
                      >
                        <p className="text-sm sm:text-base font-serif italic text-stone-200 leading-relaxed line-clamp-3 select-text">
                          &ldquo;{activeProse}&rdquo;
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-stone-400">
                          <span>
                            Read-only cinema excerpt · ~{scriptCadence.estimatedSpokenSeconds}s spoken
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowFollowUps((prev) => !prev)}
                            className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
                          >
                            {showFollowUps ? 'Hide Prompts ▴' : 'Deepen ▾'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Optional Act V Premiere / QR Share Panel when V • PREMIERE pill is toggled */}
                    {showShowcasePremierePanel && (
                      <FiresideAct5PremierePanel
                        sceneTitle={primaryCardTitle}
                        hasRecordedTake={hasCurrentTake}
                        isPublished={isPublishedInCinema}
                        isLockedPreview={isLockedPreview}
                        shareDocId={shareDocId}
                        onPublishToCinema={() =>
                          onPublishToCinema ? onPublishToCinema(targetSceneId) : undefined
                        }
                        onOpenFiresideCinema={() => onOpenFiresideCinema?.()}
                        onGoToRecord={() => handleSelectActTab('act3')}
                        onOpenUpgrade={onOpenUpgradeSheet}
                      />
                    )}

                    {/* 80/20 Watch-First Action Row (>= 48px Elder Touch Targets) */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_EDIT_BTN"
                        data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_EDIT_BTN"
                        onClick={() => {
                          if (isLockedPreview) {
                            onOpenUpgradeSheet?.();
                            return;
                          }
                          setPendingEditTargetTab('act1');
                          if (!isContinuityGateRequired || isContinuityConfirmed) {
                            applyActTabSelection('act1');
                          }
                          setEffectiveEditIntent(true);
                        }}
                        className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-stone-900/90 hover:bg-stone-800 border border-stone-700 hover:border-amber-400/50 text-stone-200 hover:text-amber-200 font-mono font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        title={
                          isContinuityGateRequired
                            ? 'Protected cinema script — opens continuity check before editing'
                            : 'Edit script, weave, or coordinates'
                        }
                      >
                        {isContinuityGateRequired ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <PencilLine className="w-3.5 h-3.5 text-stone-300" />
                        )}
                        <span>Edit</span>
                      </button>

                      <div className="flex-1 flex flex-wrap items-center justify-end gap-2">
                        {isPublishedInCinema ? (
                          <>
                            <button
                              type="button"
                              data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_SHARE_BTN"
                              onClick={handleShowcaseShare}
                              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-stone-900 hover:bg-stone-800 border border-amber-500/35 text-amber-200 font-mono font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Share2 className="w-3.5 h-3.5 text-amber-400" />
                              <span>Share</span>
                            </button>

                            <button
                              type="button"
                              data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_WATCH_BTN"
                              data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_WATCH_BTN"
                              onClick={() => onOpenScreeningRoom?.()}
                              className="flex-1 sm:flex-initial min-h-[48px] px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-mono font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 cursor-pointer transition-all active:scale-98"
                            >
                              <Film className="w-4 h-4" />
                              <span>Watch in Cinema ▶</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_WATCH_BTN"
                              data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_WATCH_BTN"
                              onClick={() => onOpenScreeningRoom?.()}
                              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-stone-900 hover:bg-stone-800 border border-teal-400/45 text-teal-200 font-mono font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Play className="w-3.5 h-3.5 fill-teal-300 text-teal-300" />
                              <span>Watch Take ▶</span>
                            </button>

                            <button
                              type="button"
                              data-testid="HS_FIRESIDE_CAROUSEL_SHOWCASE_PUBLISH_BTN"
                              data-hotspot-id="HS_FIRESIDE_CAROUSEL_SHOWCASE_PUBLISH_BTN"
                              onClick={() => onPublishToCinema?.(targetSceneId)}
                              className="flex-1 sm:flex-initial min-h-[48px] px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-mono font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25 cursor-pointer transition-all active:scale-98"
                            >
                              <Rocket className="w-4 h-4" />
                              <span>Publish to Cinema</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })() : (
              <>
              {/* Mobile-Lite In-Place Stage Contextual Banner (Act II Weave / Act III Record / Act IV Screening — MW-88-T9) */}
              {selectedActTab === 'act2' && (
                <FiresideVisionWeaveBar
                  activeProse={activeProse}
                  visionDeck={effectiveVisionDeck}
                  isWeaving={isWeavingVisions}
                  weavingElapsedSec={weavingElapsedSec}
                  weaveError={weaveError}
                  onWeaveStory={handleWeaveStoryInPlace}
                  onSelectVision={handleSelectVisionPill}
                  onRevertOriginal={handleRevertToOriginalVision}
                />
              )}


              {selectedActTab === 'act3' && (() => {
                // MW-88-T10: Branch Act III on vault take availability (Rule 14 safe — prose untouched)
                const hasRecordedTake = Boolean(
                  activeSceneMemory?.takes && activeSceneMemory.takes.length > 0
                );

                if (hasRecordedTake && !forceRecordMode) {
                  return (
                    <div
                      data-testid="HS_FIRESIDE_ACT3_RECORDED_VIEW"
                      className="mb-3 p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/40 space-y-2"
                    >
                      <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                        TAKE RECORDED • READY FOR SCREENING
                      </p>
                      <p className="text-xs text-stone-300 leading-relaxed">
                        A master performance take is recorded and saved safely in your vault.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          data-testid="HS_FIRESIDE_AUDITION_TAKE_BTN"
                          onClick={() => onOpenScreeningRoom?.()}
                          className="min-h-[48px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs font-mono flex items-center gap-2 cursor-pointer transition-all shadow-md"
                        >
                          ▶ Audition Master Take
                        </button>
                        <button
                          type="button"
                          data-testid="HS_FIRESIDE_RETAKE_SCROLL_BTN"
                          onClick={() => {
                            handleSelectCurrent();
                            scrollToActiveSoundstage();
                          }}
                          className="min-h-[48px] px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-mono flex items-center gap-2 cursor-pointer transition-all"
                        >
                          🔄 Record Additional Take ↓
                        </button>
                      </div>
                    </div>
                  );
                }

                const currentCaptureMode: FiresideMediaMode = mediaMode || currentSpark?.suggestedMediaMode || 'video';

                return (
                  <div
                    data-testid="HS_FIRESIDE_ACT3_CAPTURE_SLATE"
                    className="mb-3 p-4 rounded-xl bg-stone-950/80 border border-amber-500/30 shadow-lg flex flex-col gap-3.5"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-bold flex items-center gap-1.5">
                          <span>🎬</span>
                          <span>Act III: The Recording Floor</span>
                        </span>
                        <span className="text-[11px] text-stone-400">
                          Choose capture format:
                        </span>
                      </div>
                      <p className="text-xs text-amber-200/90 leading-relaxed">
                        Ready to capture your voice or selfie video performance with the teleprompter below.
                      </p>
                      <FiresideModeSwitch
                        mode={currentCaptureMode}
                        onModeChange={(nextMode) => {
                          onMediaModeChange?.(nextMode);
                        }}
                        suggestedMode={currentSpark?.suggestedMediaMode}
                        className="w-full my-0.5"
                      />
                    </div>

                    {!inlineAct3RecorderNode && (
                      <>
                        <SpokenSlatePrompterCue
                          meta={{
                            title: primaryCardTitle,
                            chapterTitle: linkedScene?.partTitle || null,
                            sceneNumber: linkedScene?.sceneNumber ?? null,
                            location: currentSceneMemory?.location || null,
                            country: currentSceneMemory?.country || null,
                            year:
                              currentSceneMemory?.year ??
                              currentSceneMemory?.dateComponents?.year ??
                              null,
                            age: (currentSceneMemory as any)?.narratorAgeAtTime ?? null,
                          }}
                          enabled={showFiresideSpokenSlate}
                          onToggle={(next) => {
                            setShowFiresideSpokenSlate(next);
                            writePrompterSlateToStorage(null, {
                              showSpokenSlate: next,
                              slateMetadata: { title: primaryCardTitle },
                            });
                          }}
                          compact={true}
                        />
                        <div className="flex items-center justify-end pt-1">
                          <button
                            type="button"
                            data-testid="HS_FIRESIDE_OPEN_VIEWFINDER_BTN"
                            onClick={() => {
                              if (isLockedPreview) {
                                onOpenUpgradeSheet?.();
                                return;
                              }
                              handleSelectCurrent();
                              scrollToActiveSoundstage();
                            }}
                            style={{ minHeight: `${FIRESIDE_TOUCH_TARGETS.MIN_BUTTON_HEIGHT_PX}px` }}
                            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-stone-950 font-mono font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md active:scale-98"
                          >
                            {currentCaptureMode === 'audio'
                              ? 'Open Voice Studio & Prompter →'
                              : 'Ignite Camera & Prompter →'}
                          </button>
                        </div>
                      </>
                    )}

                    {inlineAct3RecorderNode && (
                      <div
                        data-testid="HS_FIRESIDE_INLINE_ACT3_RECORDER"
                        data-no-act-swipe="true"
                        className="pt-2 border-t border-stone-800/80"
                      >
                        {inlineAct3RecorderNode}
                      </div>
                    )}
                  </div>
                );
              })()}



              {selectedActTab === 'act4' && (
                <div
                  data-testid="fireside-act4-screening-panel"
                  className="mb-3 p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5"
                >
                  <p className="text-xs text-emerald-200 leading-relaxed">
                    Screen your woven story and recorded performance in the 2.39:1 Fireside Screening Room.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!(hideCompletedDuplicateActions && hasCurrentTake) && (
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_INPLACE_SCREENING_BTN"
                        onClick={() => onOpenScreeningRoom?.()}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-mono font-bold shrink-0 cursor-pointer transition-all shadow-md"
                      >
                        Watch Master Reel in Screening Room ▶
                      </button>
                    )}
                    {onOpenFiresideCinema && (
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_OPEN_IN_CINEMA_LINK"
                        onClick={() => onOpenFiresideCinema()}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-stone-900/90 hover:bg-stone-800 border border-amber-400/40 text-amber-200 hover:text-amber-100 text-xs font-mono font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <span>Open in Fireside Cinema →</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {selectedActTab === 'act5' && (
                <FiresideAct5PremierePanel
                  sceneTitle={primaryCardTitle}
                  hasRecordedTake={hasCurrentTake}
                  isPublished={currentSceneMemory?.status === 'published'}
                  isLockedPreview={isLockedPreview}
                  shareDocId={
                    resolveDocIdForScene
                      ? resolveDocIdForScene(targetSceneId)
                      : currentSceneMemory?.id || targetSceneId
                  }
                  onPublishToCinema={() =>
                    onPublishToCinema ? onPublishToCinema(targetSceneId) : undefined
                  }
                  onOpenFiresideCinema={() => onOpenFiresideCinema?.()}
                  onGoToRecord={() => handleSelectActTab('act3')}
                  onOpenUpgrade={onOpenUpgradeSheet}
                />
              )}

              {/* Live Act I Prose Rendering, Armchair Script Editor & Sensory Modality Counters (MW-88-T4 / MW-88-T7 / MW-88-T9 / Rule 14 / UX-MW-131) */}
              {isEditingScript ? (
                <div
                  data-testid="fireside-armchair-script-editor"
                  className="space-y-3.5 p-4 rounded-2xl bg-black/55 border border-amber-500/40"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                        ARMCHAIR SCRIPT EDITOR
                      </p>
                      <p className="text-xs text-stone-300 leading-relaxed">
                        Changes made here sync automatically to your Desktop Studio.
                      </p>
                    </div>
                  </div>

                  {/* 1. Dedicated Persistent Inspiration Deck Card (UX-MW-131) */}
                  <div
                    data-testid="fireside-inspiration-deck-card"
                    className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/30 shadow-md space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span
                          data-testid="fireside-brainstorm-spark-badge"
                          className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30 ring-1 ring-amber-400/30 shadow-sm flex items-center gap-1.5"
                        >
                          <span>💡</span>
                          <span>{brainstormBadgeText}</span>
                        </span>
                        {linkedScene && (
                          <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded-md bg-stone-900 border border-white/10 text-neutral-400">
                            Scene {linkedScene.sceneNumber} • {linkedScene.partTitle.split(':')[0]}
                          </span>
                        )}
                      </div>

                      {/* Persistent Bilingual Language Switcher for Inspiration Deck */}
                      <div className="flex items-center gap-1" data-testid="fireside-inspiration-lang-switcher">
                        {(['en', 'gu', 'pa', 'hi'] as FiresideLanguage[]).map((lang) => {
                          const isCurrent = currentLanguage === lang;
                          return (
                            <button
                              key={lang}
                              type="button"
                              data-testid={`fireside-inspiration-lang-${lang}`}
                              aria-label={`Switch prompt card language to ${FIRESIDE_LANGUAGE_LABELS[lang]}`}
                              onClick={() => handleLanguageSelect(lang)}
                              className={`min-h-[32px] px-2 py-0.5 rounded-md text-[11px] font-mono font-medium transition-all cursor-pointer border ${
                                isCurrent
                                  ? 'bg-amber-500/25 text-amber-200 border-amber-400 font-bold ring-1 ring-amber-400/40'
                                  : 'bg-white/5 text-neutral-400 border-white/10 hover:text-white'
                              }`}
                              title={`Switch prompt card language to ${FIRESIDE_LANGUAGE_LABELS[lang]}`}
                            >
                              {lang.toUpperCase()}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <p
                      data-testid="fireside-inspiration-deck-prompt"
                      className="text-base sm:text-lg font-serif text-white/95 leading-relaxed tracking-wide selection:bg-amber-500/30 selection:text-amber-200"
                    >
                      &ldquo;{currentText}&rdquo;
                    </p>
                  </div>

                  {/* 2. Dedicated Sensory Seeds Tray (UX-MW-131) */}
                  <div
                    data-testid="fireside-sensory-seeds-tray"
                    className="p-3 rounded-xl bg-stone-900/60 border border-emerald-500/25 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        data-testid="fireside-sensory-seeds-header"
                        className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5"
                      >
                        <span>🌿</span>
                        <span>{sensorySeedsTrayLabel}</span>
                      </span>
                      <span className="text-[10px] font-mono text-stone-400">
                        Tap seed to inspire story starter
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap" data-testid="fireside-sensory-seeds-chips">
                      {sensorySeeds.map((seed) => {
                        const chipIcon =
                          seed.icon === 'audio' ? '👂' : seed.icon === 'aroma' ? '☕' : seed.icon === 'visual' ? '👁️' : '🌿';
                        const chipLabel = seed.label[currentLanguage] || seed.label.en;
                        return (
                          <button
                            key={seed.id}
                            type="button"
                            data-testid={`fireside-sensory-seed-chip-${seed.id}`}
                            onClick={() => handleApplySensorySeed(seed)}
                            title={`Click to inspire: Append starter "${seed.sentenceStarter[currentLanguage] || seed.sentenceStarter.en}..."`}
                            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-mono font-medium active:scale-98 border transition-all cursor-pointer flex items-center gap-2 shadow-sm ${getSensorySeedChipClasses(seed.icon)}`}
                          >
                            <span className="text-sm">{chipIcon}</span>
                            <span className="font-semibold">{chipLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shared Sensory Modality Key & Dual-Layer Underline Editor (ARCH-MW-132 / Rule 48) */}
                  <SensoryModalityKey
                    editorRef={sensoryEditorRef}
                    detectedAnchors={rawDetectedAnchors}
                    className="pt-0.5"
                    testIdPrefix="fireside-live-sensory-counters"
                  />

                  {/* MW-445: Above-Keyboard Quick Writing Strip (Quiet Auto-Sync + 1-Tap Spell & Grammar + Done) */}
                  <div
                    data-testid="fireside-editor-quick-toolbar"
                    className="flex flex-wrap items-center justify-between gap-2 pt-0.5"
                  >
                    <div className="text-[11px] font-mono min-h-[20px] flex items-center gap-1.5">
                      {cloudSyncStatus === 'buffering' && (
                        <span className="text-amber-300/85">✍️ Auto-saving…</span>
                      )}
                      {cloudSyncStatus === 'saving' && (
                        <span className="text-sky-300 inline-flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
                          <span>Syncing…</span>
                        </span>
                      )}
                      {cloudSyncStatus === 'saved' && (
                        <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Auto-saved</span>
                        </span>
                      )}
                      {cloudSyncStatus === 'idle' && (
                        <span className="text-stone-400">Auto-saves quietly as you write</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_TOP_POLISH_BTN"
                        onClick={handlePolishScript}
                        disabled={isPolishingScript || draftProse.trim().length < 5}
                        title="Check UK spelling, capitalisation & grammar while keeping your voice"
                        className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-mono font-bold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                      >
                        {isPolishingScript ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                            <span>Checking…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                            <span>Spell &amp; Grammar</span>
                          </>
                        )}
                      </button>
                      {isScriptPolished && originalScriptDraft !== null && (
                        <button
                          type="button"
                          onClick={handleRevertScript}
                          className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-mono bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 transition-all cursor-pointer inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3 text-stone-400" />
                          <span>Undo</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_TOP_SAVE_BTN"
                        onClick={handleSaveScript}
                        className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-mono font-bold bg-amber-500 hover:bg-amber-400 text-stone-950 transition-all cursor-pointer"
                      >
                        ✓ Done
                      </button>
                    </div>
                  </div>

                  <NarrativeScriptInput
                    ref={sensoryEditorRef}
                    value={draftProse}
                    syncSceneId={targetSceneId}
                    onChange={(val) => {
                      setDraftProse(val);
                      if (isScriptPolished && originalScriptDraft !== null && val !== draftProse) {
                        setIsScriptPolished(false);
                      }
                    }}
                    rows={5}
                    placeholder={textareaPlaceholder}
                    typography="serif"
                    marginVariant="drawer"
                    textareaClassName="p-3.5 pr-10 pb-4"
                    language={currentLanguage && !currentLanguage.toLowerCase().startsWith('en') ? currentLanguage : 'en-GB'}
                    dataTestId="HS_FIRESIDE_SCRIPT_TEXTAREA"
                    ariaLabel="Edit story script"
                  />
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_SAVE_SCRIPT_BTN"
                      data-hotspot-id="HS_FIRESIDE_SAVE_SCRIPT_BTN"
                      onClick={handleSaveScript}
                      className="min-h-[48px] px-4 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold bg-amber-500 hover:bg-amber-400 text-black shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                    >
                      ✓ Save Script
                    </button>
                    {cloudSyncStatus === 'buffering' && (
                      <span className="text-[11px] font-mono text-amber-300/80 flex items-center gap-1 animate-pulse">
                        <span>✍️</span> <span>Draft buffered</span>
                      </span>
                    )}
                    {cloudSyncStatus === 'saving' && (
                      <span className="text-[11px] font-mono text-sky-300 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin text-sky-400" /> <span>Syncing to vault...</span>
                      </span>
                    )}
                    {cloudSyncStatus === 'saved' && (
                      <span className="text-[11px] font-mono text-emerald-400 font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> <span>✓ Synced to Vault</span>
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_SCRIPT_POLISH_BTN"
                      onClick={handlePolishScript}
                      disabled={isPolishingScript || draftProse.trim().length < 5}
                      className="min-h-[48px] px-4 py-2 rounded-xl text-xs sm:text-sm font-mono font-bold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
                      title="Check spelling, grammar agreement & British English"
                    >
                      {isPolishingScript ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                          <span>Elevating Script...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span>Proofread Script</span>
                        </>
                      )}
                    </button>
                    {isScriptPolished && originalScriptDraft !== null && (
                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_SCRIPT_REVERT_BTN"
                        onClick={handleRevertScript}
                        className="min-h-[48px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-mono bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-stone-400" />
                        <span>Revert Draft</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CANCEL_SCRIPT_BTN"
                      data-hotspot-id="HS_FIRESIDE_CANCEL_SCRIPT_BTN"
                      onClick={handleCancelEditScript}
                      className="min-h-[48px] px-4 py-2 rounded-xl text-xs sm:text-sm font-mono font-semibold bg-white/5 hover:bg-white/10 border border-white/20 text-stone-200 transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : activeProse ? (
                <div className="space-y-3">
                  {/* Dominant Sensory Counters (Interactive Word-Pulse Pills — MW-88-T9), Weave Provenance Pill, Original Spark Pill & Edit Script Pill */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pb-1.5 border-b border-white/10">
                    <div
                      className="flex items-center gap-1.5 flex-wrap"
                      data-testid="HS_FIRESIDE_DOMINANT_SENSORY_COUNTERS"
                      title="Sensory Anchors Detected — Acoustic, visual, and aroma cues woven into your Act I script."
                    >
                      <span
                        data-testid="fireside-sensory-counters"
                        title="Sensory Anchors Detected — Acoustic, visual, and aroma cues woven into your Act I script."
                        className="inline-flex items-center gap-1.5 flex-wrap"
                      >
                        <button
                          type="button"
                          data-testid="HS_FIRESIDE_PULSE_PILL_SOUNDSCAPE"
                          onClick={() => handleToggleSensoryPulse('soundscape')}
                          aria-pressed={highlightedSensoryType === 'soundscape'}
                          title="Tap to highlight acoustic soundscape cues in your script."
                          className={`min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-mono font-medium border transition-all cursor-pointer ${
                            highlightedSensoryType === 'soundscape'
                              ? 'bg-sky-500/25 text-sky-100 border-sky-400 ring-1 ring-sky-400/50'
                              : 'bg-sky-500/10 text-sky-300 border-sky-500/25 hover:bg-sky-500/20'
                          }`}
                        >
                          <Headphones className="w-3 h-3 text-sky-400" />
                          <span>Soundscape ({sensoryCounts.soundscape})</span>
                        </button>
                        <button
                          type="button"
                          data-testid="HS_FIRESIDE_PULSE_PILL_VISUAL"
                          onClick={() => handleToggleSensoryPulse('visual')}
                          aria-pressed={highlightedSensoryType === 'visual'}
                          title="Tap to highlight visual atmosphere cues in your script."
                          className={`min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-mono font-medium border transition-all cursor-pointer ${
                            highlightedSensoryType === 'visual'
                              ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400 ring-1 ring-emerald-400/50'
                              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
                          }`}
                        >
                          <Eye className="w-3 h-3 text-emerald-400" />
                          <span>Visual ({sensoryCounts.visual})</span>
                        </button>
                        <button
                          type="button"
                          data-testid="HS_FIRESIDE_PULSE_PILL_AROMA"
                          onClick={() => handleToggleSensoryPulse('aroma')}
                          aria-pressed={highlightedSensoryType === 'aroma'}
                          title="Tap to highlight culinary and aroma cues in your script."
                          className={`min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-mono font-medium border transition-all cursor-pointer ${
                            highlightedSensoryType === 'aroma'
                              ? 'bg-amber-500/25 text-amber-100 border-amber-400 ring-1 ring-amber-400/50'
                              : 'bg-amber-500/10 text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
                          }`}
                        >
                          <Coffee className="w-3 h-3 text-amber-400" />
                          <span>Aroma ({sensoryCounts.aroma})</span>
                        </button>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        data-testid="HS_FIRESIDE_WEAVE_PROVENANCE_PILL"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 shrink-0"
                        title="Active AI Cinematic Weave Vision"
                      >
                        🎬 CINEMATIC WEAVE: {activeWeaveLabel}
                      </span>

                      <button
                        type="button"
                        data-testid="HS_FIRESIDE_CAROUSEL_SPARK_TOGGLE_BTN"
                        data-hotspot-id="HS_FIRESIDE_CAROUSEL_SPARK_TOGGLE_BTN"
                        onClick={() => setViewMode((prev) => (prev === 'script' ? 'spark' : 'script'))}
                        className="min-h-[48px] sm:min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider bg-sky-950/60 hover:bg-sky-900/70 active:scale-98 text-sky-400 border border-sky-500/30 transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                        aria-label="Toggle between active script and original prompt spark"
                      >
                        <span data-testid="fireside-script-toggle-btn">
                          {viewMode === 'script' ? '👁️ VIEW ORIGINAL SPARK' : '✨ VIEW WOVEN SCRIPT'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {sensoryHighlightToastText && (
                    <div
                      data-testid="fireside-sensory-highlight-toast"
                      role="status"
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-mono"
                    >
                      {sensoryHighlightToastText}
                    </div>
                  )}

                  {viewMode === 'script' ? (
                    <div className="space-y-3.5">
                      {/* INTERACTIVE CLICK-TO-TYPE SCRIPT CONTAINER (UI-MW-137) */}
                      <div
                        data-testid="fireside-click-to-type-container"
                        onClick={handleScriptClickToType}
                        onTouchStart={handleScriptTouchStart}
                        onTouchMove={handleScriptTouchMove}
                        onTouchEnd={handleScriptTouchEnd}
                        className="group/script relative p-4 rounded-2xl bg-black/40 border border-stone-800/80 hover:border-amber-500/40 hover:bg-black/50 transition-all cursor-text space-y-3 shadow-inner"
                        title="Click or tap anywhere to edit scene script"
                      >
                        <div
                          data-testid="fireside-active-script-body"
                          className={`text-base sm:text-lg font-serif text-white/95 leading-relaxed tracking-wide selection:bg-amber-500/30 selection:text-amber-200 ${
                            fireside2MobileMode ? 'md:max-h-56 md:overflow-y-auto' : 'max-h-56 overflow-y-auto'
                          } pr-1`}
                        >
                          {renderedScriptContent}
                        </div>

                        {/* UNIFIED LOWER ACTION BAR (UI-MW-137) */}
                        <div
                          data-testid="fireside-lower-action-bar"
                          className="pt-2.5 border-t border-stone-800/60 flex items-center justify-between gap-3 flex-wrap cursor-default"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div
                            data-testid="fireside-script-cadence-pill"
                            className="text-xs font-mono text-stone-400 flex items-center gap-1.5 select-none"
                          >
                            <span>⏱️</span>
                            <span>
                              ~{scriptCadence.estimatedSpokenSeconds}s spoken
                              <span className="text-stone-600 mx-1">•</span>
                              {scriptCadence.wordCount} {scriptCadence.wordCount === 1 ? 'word' : 'words'}
                            </span>
                          </div>

                          <button
                            type="button"
                            data-testid="HS_FIRESIDE_CAROUSEL_SCRIPT_EDIT_BTN"
                            data-hotspot-id="HS_FIRESIDE_CAROUSEL_SCRIPT_EDIT_BTN"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartEditScript();
                            }}
                            className="min-h-[44px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-mono font-bold bg-amber-500 hover:bg-amber-400 text-black shadow-md shadow-amber-500/20 active:scale-98 transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <span data-testid="HS_FIRESIDE_EDIT_SCRIPT_BTN">✏️ EDIT SCENE</span>
                          </button>
                        </div>
                      </div>

                      {/* Sensory Seeds Tray for easy inspiration */}
                      <div
                        data-testid="fireside-sensory-seeds-tray"
                        className="p-3 rounded-xl bg-stone-900/40 border border-emerald-500/25 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            data-testid="fireside-sensory-seeds-header"
                            className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5"
                          >
                            <span>🌿</span>
                            <span>{sensorySeedsTrayLabel}</span>
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">
                            Tap seed to add starter
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap" data-testid="fireside-sensory-seeds-chips">
                          {sensorySeeds.map((seed) => {
                            const chipIcon =
                              seed.icon === 'audio' ? '👂' : seed.icon === 'aroma' ? '☕' : seed.icon === 'visual' ? '👁️' : '🌿';
                            const chipLabel = seed.label[currentLanguage] || seed.label.en;
                            return (
                              <button
                                key={seed.id}
                                type="button"
                                data-testid={`fireside-sensory-seed-chip-${seed.id}`}
                                onClick={() => handleApplySensorySeed(seed)}
                                title={`Click to inspire: Append starter "${seed.sentenceStarter[currentLanguage] || seed.sentenceStarter.en}..."`}
                                className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-mono font-medium active:scale-98 border transition-all cursor-pointer flex items-center gap-2 shadow-sm ${getSensorySeedChipClasses(seed.icon)}`}
                              >
                                <span className="text-sm">{chipIcon}</span>
                                <span className="font-semibold">{chipLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Persistent Inspiration Deck Card */}
                      <div
                        data-testid="fireside-inspiration-deck-card"
                        className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/30 shadow-md space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span
                            data-testid="fireside-brainstorm-spark-badge"
                            className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30 ring-1 ring-amber-400/30 shadow-sm flex items-center gap-1.5"
                          >
                            <span>💡</span>
                            <span>{brainstormBadgeText}</span>
                          </span>
                        </div>
                        <p
                          data-testid="fireside-prompt-spark-body"
                          className="text-lg sm:text-xl font-serif text-stone-200 leading-relaxed tracking-wide selection:bg-amber-500/30 selection:text-amber-200"
                        >
                          &ldquo;{currentText}&rdquo;
                        </p>
                      </div>

                      {/* Sensory Seeds Tray */}
                      <div
                        data-testid="fireside-sensory-seeds-tray"
                        className="p-3 rounded-xl bg-stone-900/40 border border-emerald-500/25 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            data-testid="fireside-sensory-seeds-header"
                            className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5"
                          >
                            <span>🌿</span>
                            <span>{sensorySeedsTrayLabel}</span>
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">
                            Tap seed to add starter
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap" data-testid="fireside-sensory-seeds-chips">
                          {sensorySeeds.map((seed) => {
                            const chipIcon =
                              seed.icon === 'audio' ? '👂' : seed.icon === 'aroma' ? '☕' : seed.icon === 'visual' ? '👁️' : '🌿';
                            const chipLabel = seed.label[currentLanguage] || seed.label.en;
                            return (
                              <button
                                key={seed.id}
                                type="button"
                                data-testid={`fireside-sensory-seed-chip-${seed.id}`}
                                onClick={() => handleApplySensorySeed(seed)}
                                title={`Click to inspire: Append starter "${seed.sentenceStarter[currentLanguage] || seed.sentenceStarter.en}..."`}
                                className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-mono font-medium active:scale-98 border transition-all cursor-pointer flex items-center gap-2 shadow-sm ${getSensorySeedChipClasses(seed.icon)}`}
                              >
                                <span className="text-sm">{chipIcon}</span>
                                <span className="font-semibold">{chipLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Unwritten Story Canvas / Empty Scene (UX-MW-131) */
                <div className="space-y-3">
                  {/* Dedicated Persistent Inspiration Deck Card */}
                  <div
                    data-testid="fireside-inspiration-deck-card"
                    className="p-4 rounded-xl bg-stone-950/80 border border-amber-500/30 shadow-md space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        data-testid="fireside-brainstorm-spark-badge"
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30 ring-1 ring-amber-400/30 shadow-sm flex items-center gap-1.5"
                      >
                        <span>💡</span>
                        <span>{brainstormBadgeText}</span>
                      </span>
                    </div>
                    <p
                      data-testid="fireside-prompt-spark-body"
                      className="text-xl sm:text-2xl font-serif text-white/95 leading-relaxed tracking-wide selection:bg-amber-500/30 selection:text-amber-200"
                    >
                      &ldquo;{currentText}&rdquo;
                    </p>
                  </div>

                  {/* Dedicated Sensory Seeds Tray */}
                  <div
                    data-testid="fireside-sensory-seeds-tray"
                    className="p-3.5 rounded-xl bg-stone-900/60 border border-emerald-500/25 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        data-testid="fireside-sensory-seeds-header"
                        className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5"
                      >
                        <span>🌿</span>
                        <span>{sensorySeedsTrayLabel}</span>
                      </span>
                      <span className="text-[10px] font-mono text-stone-400">
                        Tap seed to inspire story starter
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap" data-testid="fireside-sensory-seeds-chips">
                      {sensorySeeds.map((seed) => {
                        const chipIcon =
                          seed.icon === 'audio' ? '👂' : seed.icon === 'aroma' ? '☕' : seed.icon === 'visual' ? '👁️' : '🌿';
                        const chipLabel = seed.label[currentLanguage] || seed.label.en;
                        return (
                          <button
                            key={seed.id}
                            type="button"
                            data-testid={`fireside-sensory-seed-chip-${seed.id}`}
                            onClick={() => handleApplySensorySeed(seed)}
                            title={`Click to inspire: Start story with "${seed.sentenceStarter[currentLanguage] || seed.sentenceStarter.en}..."`}
                            className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-mono font-medium active:scale-98 border transition-all cursor-pointer flex items-center gap-2 shadow-sm ${getSensorySeedChipClasses(seed.icon)}`}
                          >
                            <span className="text-sm">{chipIcon}</span>
                            <span className="font-semibold">{chipLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-center pt-2 w-full">
                    <button
                      type="button"
                      data-testid="HS_FIRESIDE_CAROUSEL_SCRIPT_EDIT_BTN"
                      data-hotspot-id="HS_FIRESIDE_CAROUSEL_SCRIPT_EDIT_BTN"
                      onClick={handleStartEditScript}
                      className="w-full py-4 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-stone-950 font-bold text-base tracking-wide shadow-lg shadow-amber-500/20 flex items-center justify-center gap-3 transition-all cursor-pointer"
                    >
                      <span data-testid="HS_FIRESIDE_EDIT_SCRIPT_BTN">✏️ Draft Scene / Begin Story</span>
                    </button>
                  </div>
                </div>
              )}
              </>
              )}
            </div>

            {/* 3. Expandable Follow-Up Inquiries Drawer (MW-88-T6 Two-Action Model — CSS hidden in Showcase Mode unless ✨ Deepen is toggled) */}
            <div className={isShowcaseMode && !showFollowUps ? 'hidden' : 'mt-6 pt-4 border-t border-white/10'}>
              <button
                type="button"
                data-hotspot-id="HS_FIRESIDE_FOLLOWUPS_DRAWER_BTN"
                onClick={() => setShowFollowUps((prev) => !prev)}
                style={{ minHeight: `${FIRESIDE_TOUCH_TARGETS.MIN_BUTTON_HEIGHT_PX}px` }}
                className="w-full min-h-[56px] flex items-center justify-between text-xs sm:text-sm font-semibold text-amber-300 hover:text-amber-200 transition-colors py-2 px-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 cursor-pointer"
                aria-expanded={showFollowUps}
                aria-label="Deepen this memory (Follow-up questions)"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Follow-Up Questions (Deepen This Memory)</span>
                </span>
                {showFollowUps ? (
                  <ChevronUp className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </button>

              <AnimatePresence>
                {showFollowUps && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <p
                      data-testid="fireside-followup-instruction"
                      className="mt-3 px-2 text-xs text-amber-200/90 font-sans leading-relaxed"
                    >
                      Choose a prompt below to jot down a quick memory note, or pin it to your teleprompter to answer aloud during your recording.
                    </p>
                    <ul className="mt-2.5 space-y-3 pl-1 text-xs sm:text-sm text-neutral-200 leading-relaxed font-sans">
                      {followUps.map((question, qIdx) => {
                        const isPinned = pinnedPrompterQuestion === question;
                        return (
                          <li
                            key={qIdx}
                            className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2"
                          >
                            <div className="flex items-start gap-2">
                              <span className="text-amber-400 font-bold">•</span>
                              <span>{question}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                data-testid="HS_FIRESIDE_PIN_PROMPTER_BTN"
                                data-hotspot-id="HS_FIRESIDE_PIN_PROMPTER_BTN"
                                onClick={() => onPinQuestionToPrompter?.(question)}
                                className={`min-h-[48px] px-3 py-1.5 rounded-xl text-xs font-mono font-semibold border transition-all cursor-pointer ${
                                  isPinned
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-200'
                                }`}
                              >
                                {isPinned ? '✓ Pinned to Prompter' : 'Pin to Prompter'}
                              </button>
                              <button
                                type="button"
                                data-testid="HS_FIRESIDE_ANSWER_NOTE_BTN"
                                data-hotspot-id="HS_FIRESIDE_ANSWER_NOTE_BTN"
                                onClick={() => onAnswerFollowUpNote?.(question)}
                                className="min-h-[48px] px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-white/5 hover:bg-white/10 border border-white/15 text-stone-200 transition-all cursor-pointer"
                              >
                                Answer / Add Note
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 4. Recommended Physical Album Photo Digitisation Cue */}
              {photoPrompt && (
                <div className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-amber-500/15 rounded-xl text-amber-400 shrink-0 mt-0.5">
                      <Camera className="w-4 h-4" />
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      <span className="font-semibold text-amber-300 block mb-0.5">
                        Archival Photo Idea:
                      </span>
                      <span className="text-neutral-300/90">{photoPrompt}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-hotspot-id="HS_FIRESIDE_PHOTO_DIGITISE_BTN"
                    onClick={() => {
                      if (onPhotoPromptClick) {
                        onPhotoPromptClick(photoPrompt);
                      } else {
                        alert(`Archival photo digitisation selected: "${photoPrompt}"`);
                      }
                    }}
                    style={{ minHeight: `${FIRESIDE_TOUCH_TARGETS.MIN_BUTTON_HEIGHT_PX}px` }}
                    className="self-start sm:self-center shrink-0 min-h-[56px] px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 active:scale-98 text-amber-200 text-xs font-semibold border border-amber-500/40 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                    aria-label="Digitise physical album photo"
                  >
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    <span>Digitise Photo</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 5. Elder-Ergonomic Primary Action Dock (Hidden on < md when FiresideBottomBar is active, or when FiresideCompletedReelCard owns Watch/Retake) */}
      {!(hideCompletedDuplicateActions && hasCurrentTake) && (
        <div className={`w-full mt-4 ${fireside2MobileMode ? 'hidden md:flex' : 'flex'} flex-col gap-2.5`}>
          {/* Dual-Action Synchronised In-Place Footer Dock (MW-88-T8 & MW-88-T9: 100% Surface Containment) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="HS_FIRESIDE_STAGE_PROGRESSION_BTN"
              data-hotspot-id="HS_FIRESIDE_STAGE_PROGRESSION_BTN"
              onClick={() => {
                if (stageProgression.nextTab === 'act4') {
                  handleSelectActTab('act4');
                  onOpenScreeningRoom?.();
                } else if (stageProgression.nextTab === 'act3') {
                  handleSelectActTab('act3');
                  handleSelectCurrent();
                  scrollToActiveSoundstage();
                } else {
                  handleSelectActTab('act2');
                }
              }}
              title={stageProgression.title}
              style={{ minHeight: `${FIRESIDE_TOUCH_TARGETS.MIN_BUTTON_HEIGHT_PX}px` }}
              className={`w-full min-h-[52px] px-4 py-2.5 rounded-2xl font-mono font-bold text-xs sm:text-sm active:scale-98 transition-all flex items-center justify-center text-center cursor-pointer ${
                stageProgression.nextTab === 'act4'
                  ? 'bg-emerald-950/80 hover:bg-emerald-900/90 border-2 border-emerald-500/50 text-emerald-300 shadow-lg shadow-emerald-950/30'
                  : 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-amber-300 shadow-sm'
              }`}
            >
              {stageProgression.label}
            </button>

            <button
              type="button"
              data-testid="HS_FIRESIDE_DIRECT_RECORD_BTN"
              data-hotspot-id="HS_FIRESIDE_CONFIRM_STORY_BTN"
              onClick={() => {
                handleSelectActTab('act3');
                if (hasCurrentTake) {
                  onOpenScreeningRoom?.();
                } else {
                  handleSelectCurrent();
                  scrollToActiveSoundstage();
                }
              }}
              style={{ minHeight: `${FIRESIDE_TOUCH_TARGETS.MIN_BUTTON_HEIGHT_PX}px` }}
              className={
                hasCurrentTake
                  ? 'w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-sky-500/40 bg-sky-950/30 text-sky-300 hover:bg-sky-900/40 font-mono font-bold text-xs sm:text-sm shadow-lg shadow-sky-950/20 active:scale-98 transition-all flex items-center justify-center text-center cursor-pointer'
                  : 'w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-gray-950 font-mono font-black text-xs sm:text-sm shadow-lg shadow-sky-500/20 active:scale-98 transition-all flex items-center justify-center text-center cursor-pointer'
              }
              aria-label={
                effectiveMediaMode === 'video'
                  ? `Record performance: ${currentSpark.title}`
                  : `Speak this memory: ${currentSpark.title}`
              }
            >
              {hasCurrentTake
                ? 'Edit Scene / Audition Take →'
                : 'Action: Record Scene →'}
            </button>
          </div>
        </div>
      )}

      {/* 6. The Heirloom Folio Spine (Hidden when parent FiresideStudioClient provides Part/Scene + ChapterSpineRail navigation) */}
      {!hideBottomRibbon && (
        <HeirloomFolioSpine
          scenes={spineScenes}
          activeSceneId={activeSceneId}
          onSelectScene={handleSelectScene}
          currentIndex={currentIndex}
          onPrevScene={handlePrev}
          onNextScene={handleNext}
          canPrev={currentIndex > 0}
          canNext={currentIndex < sparkDeck.length - 1}
          isEditing={isEditingScript}
          mobileVariant="ribbon"
          includeDesktopSpine={false}
          className="w-full mt-3"
        />
      )}

      {fireside2MobileMode && (
        <FiresideCoordinatesSheet
          open={isCoordsSheetOpen}
          onOpenChange={setIsCoordsSheetOpen}
          location={activeCoordinateLocation}
          country={activeCoordinateCountry}
          day={activeCoordinateDay}
          month={activeCoordinateMonth}
          year={activeCoordinateYear}
          narratorAgeAtTime={activeCoordinateAge}
          onChangeLocation={(val) => handleUpdateCoordinate('location', val)}
          onChangeCountry={(val) => handleUpdateCoordinate('country', val)}
          onChangeDay={(val) => handleUpdateCoordinate('day', val)}
          onChangeMonth={(val) => handleUpdateCoordinate('month', val)}
          onChangeYear={(val) => handleUpdateCoordinate('year', val)}
          onChangeAge={(val) => handleUpdateCoordinate('narratorAgeAtTime', val)}
        />
      )}

      {/* Origin-Aware Cinema Continuity Warning Modal (Gates Script & Coordinates on Published / Soundstage-Mastered Scenes) */}
      {isContinuityModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fireside-continuity-modal-title"
          data-testid="HS_FIRESIDE_MODAL_CONTINUITY_WARN"
          data-hotspot-id="HS_FIRESIDE_MODAL_CONTINUITY_WARN"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-stone-950 border border-amber-500/50 shadow-2xl p-6 space-y-4 text-left">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 text-[11px] font-mono font-bold uppercase tracking-wider">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {cardEditingAuthority === 'desktop_locked' && isPublishedInCinema
                    ? 'Soundstage Master · Live in Cinema'
                    : isPublishedInCinema
                    ? 'Live in Family Cinema'
                    : 'Soundstage Master Script'}
                </span>
              </span>
            </div>

            <h3
              id="fireside-continuity-modal-title"
              className="text-lg sm:text-xl font-serif text-white leading-snug"
            >
              {cardEditingAuthority === 'desktop_locked'
                ? `Edit "${primaryCardTitle}" from Fireside?`
                : `Edit Published Cinema Chapter "${primaryCardTitle}"?`}
            </h3>

            <div className="space-y-2 text-xs sm:text-sm text-stone-300 leading-relaxed">
              {cardEditingAuthority === 'desktop_locked' ? (
                <p>
                  This chapter&apos;s script (<span className="text-amber-300 font-semibold">{activeWeaveLabel}</span>) was woven
                  {isPublishedInCinema ? ' and premiered ' : ' '}in <strong className="text-white">Desktop Soundstage</strong>.
                </p>
              ) : (
                <p>
                  This story is currently premiered in your <strong className="text-white">Family Cinema</strong>.
                </p>
              )}
              <p className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/30 text-amber-100 text-xs leading-relaxed">
                Editing written prose or coordinates here updates your live story card, Pre-Roll Title Slate, and Lower-Third immediately — <strong>but will not change the spoken words already recorded in your video/voice reel</strong>.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                data-testid="HS_FIRESIDE_MODAL_CONTINUITY_KEEP_SAFE_BTN"
                onClick={() => {
                  setPendingEditTargetTab(null);
                  setPendingCoordsSheetAfterConfirm(false);
                  setEffectiveEditIntent(false);
                  onDoneEditing?.();
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-mono font-bold text-xs sm:text-sm cursor-pointer transition-colors"
              >
                Keep Safe (Stay on Cinema Stage)
              </button>

              {onOpenBonusDrawer && (
                <button
                  type="button"
                  data-testid="HS_FIRESIDE_MODAL_CONTINUITY_BONUS_BTN"
                  onClick={() => {
                    setPendingEditTargetTab(null);
                    setPendingCoordsSheetAfterConfirm(false);
                    setEffectiveEditIntent(false);
                    onDoneEditing?.();
                    onOpenBonusDrawer();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 border border-amber-500/40 text-amber-200 font-mono font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <PlusCircle className="w-4 h-4 text-amber-400" />
                  <span>Add Bonus Note or Photo Instead</span>
                </button>
              )}

              <button
                type="button"
                data-testid="HS_FIRESIDE_MODAL_CONTINUITY_UNLOCK_BTN"
                onClick={() => {
                  const nextTab = pendingEditTargetTab || 'act1';
                  const shouldOpenCoords = pendingCoordsSheetAfterConfirm;
                  setConfirmedEditSceneId(targetSceneId);
                  setPendingEditTargetTab(null);
                  setPendingCoordsSheetAfterConfirm(false);
                  applyActTabSelection(nextTab);
                  if (shouldOpenCoords) {
                    setIsCoordsSheetOpen(true);
                  }
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-stone-950 hover:bg-stone-900 border border-stone-700 hover:border-amber-400/50 text-stone-300 hover:text-amber-200 font-mono font-medium text-xs cursor-pointer transition-colors"
              >
                Unlock Script &amp; Coordinates Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SingleCardPromptCarousel;

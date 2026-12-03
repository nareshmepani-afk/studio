'use client';
import React, { useState, useMemo, useEffect, useCallback, useRef, useImperativeHandle } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Maximize, Monitor, Rocket, Edit3, Loader2, X, BookOpen, Eye, EyeOff } from 'lucide-react';
import { publishMemoryAction, unpublishMemoryAction } from '@/actions/memoryActions';
import { mockPromptGroups } from '@/lib/mockData';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import PerspectiveWrapper from './PerspectiveWrapper';
import { MemoryForm, ACT_TITLES } from './MemoryForm';
import SoloStage from './SoloStage';
import { StudioLobby } from './StudioLobby';
import { InstrumentSelection } from './InstrumentSelection';
import { ProductionRail, PRODUCTION_ACTS } from './ProductionRail';
import { resolveMemoryMilestones, isActMilestoneCompleted } from '@/lib/curriculum/milestoneTruth';
import { validateAct1RequiredFields, isAct1Complete, scrollToFirstMissingCatalyst } from '@/lib/curriculum/actValidation';
import { cn } from '@/lib/utils';
import { ResizableDivider } from './ResizableDivider';
import { ProductionControlBar } from './ProductionControlBar';
import { StudioSurfaceSwitcher } from './StudioSurfaceSwitcher';
import { ProductionPreFlight } from './overlays/ProductionPreFlight';
import { useStudioState as useGlobalStudioState } from '@/hooks/studio/useStudioState';
import { useProductionCharge } from '@/hooks/studio/useProductionCharge';
import { detectAnchors } from '@/hooks/studio/useDirectorInk';
import { generateDraftOptions, generateDirectorialBrief } from '@/actions/aiWeaver';
import { generateSoundtrack } from '@/actions/audioWeaver';
import { StudioBlueprint } from './StudioBlueprint';
import { useAuth } from '@/hooks/useAuth';
import { DirectorialUpsellDialog } from './overlays/DirectorialUpsellDialog';
import { useHardwarePrivacy } from '@/context/HardwarePrivacyContext';
import { OpticsPrivacyShield } from './OpticsPrivacyShield';


const DEFAULT_SIDEBAR_WIDTH = 280;
import { MentorGuide } from './MentorGuide';
import { useRecaptcha } from '@/hooks/useRecaptcha';
import { firebaseConfig } from '@/lib/config-schema';
import { OnboardingOverlay } from './overlays/OnboardingOverlay';
const SNAP_THRESHOLD = 20; // Magnetic snap range
import localforage from 'localforage';
import { resolveEditingAuthority, EditingAuthority } from '@/types/curriculum';
import { useCurriculumVault } from '@/hooks/useCurriculumVault';
import {
    resolvePreferredScriptTake,
    resolveSyncLockState,
    stripStaleAct1QueryParams,
} from '@/lib/studioStageResolver';
import { enforceBritishEnglish } from '@/lib/dictionary/diasporaVoiceShield';

// Define a placeholder for the memory data type
type MemoryData = any;

interface ProductionDeckProps {
    memoryData: MemoryData;
    onUpdate: (updatedData: MemoryData) => any;
    layoutMode: 'takeover' | 'drawer';
    onToggleLayout: () => void;
    onClose?: () => void;
}

const ProductionDeck = React.forwardRef<any, ProductionDeckProps>(({
    memoryData,
    onUpdate,
    layoutMode,
    onToggleLayout,
    onClose
}, ref) => {
    const searchParams = useSearchParams();
    // MW-448 Option (a) V1 Safeguard: Keep SoloStage authoritative across Acts I–V; secondary Collab/Director modes arrive in V1.2
    const [activeRoom, setActiveRoom] = useState<'solo' | 'collaborative' | 'guest'>('solo');
    const [wirelessCameraModalRequest, setWirelessCameraModalRequest] = useState(0);
    const [isRailRetracted, setIsRailRetracted] = useState(false);
    const [hasUnsavedTake, setHasUnsavedTake] = useState(false);

    // Auth & Upsell State
    const { user } = useAuth();
    const [isUpsellOpen, setIsUpsellOpen] = useState(false);
    const [upsellFeature, setUpsellFeature] = useState("recording new takes");

    const checkUnsavedTake = useCallback(() => {
        if (!memoryData?.id && !memoryData?.promptId) {
            setHasUnsavedTake(false);
            return;
        }
        const expectedKeys = new Set<string>();
        if (memoryData?.id) expectedKeys.add(`backup_take_${memoryData.id}`);
        if (memoryData?.promptId) expectedKeys.add(`backup_take_${memoryData.promptId}`);

        localforage.keys()
            .then((keys) => {
                const hasBackup = keys.some((k) => expectedKeys.has(k));
                setHasUnsavedTake(hasBackup);
            })
            .catch(() => {});
    }, [memoryData?.id, memoryData?.promptId]);

    useEffect(() => {
        checkUnsavedTake();
    }, [memoryData?.id, checkUnsavedTake]);

    const isRehearsalFlight = Boolean(
        (memoryData as any)?.isFlightSimulator || 
        memoryData?.promptId === 'prologue-flight-simulator' || 
        memoryData?.sceneId === 'prologue-flight-simulator' || 
        memoryData?.id === 'first_flight_rehearsal'
    );

    // 1. Unified Global State
    const { 
        currentStage, 
        isRecording,
        modality, 
        isDirectorOpen,
        isReviewing, 
        selectedVision,
        polishedOriginalHook,
        timeframeScope,
        durationQuantity,
        durationUnit,
        narratorAgeAtTime,
        isCleanView,
        isProductionLocked,
        selectedTake,
        mentorContext,
        actions: {
            toggleCleanView,
            setIsReviewing, 
            setReviewDrafts, 
            setPolishedOriginalHook,
            setIsGeneratingDrafts,
            setModality,
            setStage,
            setIsDirectorOpen,
            setSynthesisError,
            setSelectedVision,
            setTimeframeScope,
            setDurationQuantity,
            setDurationUnit,
            setNarratorAgeAtTime,
            setIsProductionLocked,
            setSelectedTake
        }
    } = useGlobalStudioState();

    const [hasNavigatedBack, setHasNavigatedBack] = useState(false);
    const [isTheaterActive, setIsTheaterActive] = useState(false);
    const prevStageRef = useRef<number>(0);
    const { killAllHardwareFeeds } = useHardwarePrivacy();

    useEffect(() => {
        if (prevStageRef.current >= 1 && currentStage === 0) {
            console.log("[ProductionDeck] Navigated back from Act II+ to Act I. Setting hasNavigatedBack to true.");
            setHasNavigatedBack(true);
        }
        // Milestone MW-89: Universal Hardware Privacy Shield & App-Wide Camera Lifecycle Policy
        // When navigating away from Act III (currentStage !== 2), automatically invoke killAllHardwareFeeds()
        if (prevStageRef.current === 2 && currentStage !== 2) {
            console.log("[ProductionDeck] Navigating away from Act III (Soundstage). Severing all hardware feeds.");
            killAllHardwareFeeds();
        }
        prevStageRef.current = currentStage;
    }, [currentStage, killAllHardwareFeeds]);

    const lastLoadedIdRef = useRef<string | null>(null);
    const isNewMemoryRef = useRef<boolean>(!memoryData?.id);

    useEffect(() => {
        const currentRefId = memoryData?.id || memoryData?.promptId;
        if (!currentRefId) return;
        
        // If it was a brand new memory that just got its ID assigned, 
        // transition it to an existing memory but do not overwrite current active state.
        if (isNewMemoryRef.current && memoryData?.id) {
            console.log("[ProductionDeck] New memory ID assigned:", memoryData.id, ". Avoiding rehydration overwrite.");
            lastLoadedIdRef.current = memoryData.id;
            isNewMemoryRef.current = false;
            return;
        }

        // Only run sync when a different memory is loaded
        if (currentRefId === lastLoadedIdRef.current) return;
        
        setHasNavigatedBack(false);
        prevStageRef.current = 0;
        
        const urlAct = searchParams.get('act');
        const urlStage = searchParams.get('stage');

        let targetStage = memoryData?.productionStage || 0;
        let isExplicitScriptEditorRequest = false;

        // Explicit stage override from URL (e.g. ?act=1 or ?stage=0 when user clicks "Edit Scene" on Dashboard or QA route)
        if (urlAct === '1' || urlStage === '0') {
            targetStage = 0;
            isExplicitScriptEditorRequest = true;
        } else if (urlAct) {
            // Support direct navigation to any Act (e.g. ?act=2, ?act=3, ?act=5)
            const actNum = parseInt(urlAct, 10);
            if (actNum >= 2 && actNum <= 5) {
                targetStage = actNum - 1; // act=2 → stage 1, act=5 → stage 4
                console.log('[ProductionDeck] Explicit Act override from URL: act=' + urlAct + ' → stage ' + targetStage);
            }
        }

        console.log("[ProductionDeck] Syncing/Rehydrating global state from Firestore memory data:", currentRefId, "target stage:", targetStage, "saved stage:", memoryData?.productionStage, "isExplicitScriptEditorRequest:", isExplicitScriptEditorRequest);
        
        // 1. Sync stage - Restore from saved database state or URL override
        setStage(targetStage);

        // MW-186: Auto-transition draft → pre-release on mount if already at Act V
        // Also covers pre-existing memories with stale productionStage (e.g. 0) that have Act III+ artifacts
        const isActVOrMastered = targetStage === 4 || (memoryData?.videoUrl && memoryData?.isProductionLocked);
        if (isActVOrMastered && memoryData?.status === 'draft' && !isExplicitScriptEditorRequest) {
            handleUpdate({ status: 'pre-release' });
        }
        
        // 2. Sync modality (default to 'pen' if missing to prevent dock unmounting)
        if (memoryData?.modality) {
            setModality(memoryData.modality);
        } else {
            setModality('pen');
        }
        
        // 3. Sync original hook
        if (memoryData?.originalHook) {
            setPolishedOriginalHook(memoryData.originalHook);
        } else {
            setPolishedOriginalHook(null);
        }
        
        // 4. Sync selected vision
        if (memoryData?.activeVision) {
            const type = (memoryData.activeVision === 'soul' || memoryData.activeVision === 'poetic') ? 'soul' :
                         (memoryData.activeVision === 'sensory' || memoryData.activeVision === 'direct') ? 'sensory' :
                         (memoryData.activeVision === 'cinematic' || memoryData.activeVision === 'nostalgic') ? 'cinematic' : null;
            setSelectedVision(type, memoryData.activeVisionLabel || memoryData.activeVision);
        } else {
            setSelectedVision(null, null);
        }
        
        // 5. Sync review drafts
        if (targetStage === 0 && memoryData?.productionTakes && memoryData.productionTakes.length > 0) {
            setReviewDrafts(memoryData.productionTakes);
            if (isExplicitScriptEditorRequest) {
                console.log("[ProductionDeck] Explicit Edit Scene request detected. Forcing Scriptorium Text Editor (isReviewing: false)");
                setIsReviewing(false);
            } else {
                setIsReviewing(memoryData.isReviewing !== false);
            }
        } else {
            setReviewDrafts([]);
            setIsReviewing(false);
        }
        
        // 6. Sync temporal parameters
        if (memoryData?.timeframeScope) setTimeframeScope(memoryData.timeframeScope);
        if (memoryData?.durationQuantity) setDurationQuantity(memoryData.durationQuantity);
        if (memoryData?.durationUnit) setDurationUnit(memoryData.durationUnit);
        if (memoryData?.narratorAgeAtTime !== undefined) setNarratorAgeAtTime(memoryData.narratorAgeAtTime);
        
        // 6.5. Sync production lock
        const isFirstFlightAct1 = targetStage === 0 && (memoryData?.id === 'first_flight_rehearsal' || (memoryData as any)?.isFlightSimulator);
        const isLocked = (isExplicitScriptEditorRequest || isFirstFlightAct1)
            ? false
            : !!(memoryData?.isProductionLocked || targetStage >= 1);
        setIsProductionLocked(isLocked);
        if (isLocked) {
            if (typeof setSelectedTake === 'function') {
                setSelectedTake(resolvePreferredScriptTake(memoryData));
            }
        } else {
            if (typeof setSelectedTake === 'function') {
                setSelectedTake(null);
            }
        }
        
        // 7. Reset transient state
        setIsGeneratingDrafts(false);
        setSynthesisError(null);
        
        // Set the ref so we don't sync again for the same memory ID
        lastLoadedIdRef.current = currentRefId;
        
    }, [
        memoryData?.id,
        memoryData?.promptId,
        memoryData?.productionStage,
        memoryData?.modality,
        memoryData?.originalHook,
        memoryData?.activeVision,
        memoryData?.activeVisionLabel,
        memoryData?.productionTakes,
        memoryData?.timeframeScope,
        memoryData?.durationQuantity,
        memoryData?.durationUnit,
        memoryData?.narratorAgeAtTime,
        memoryData?.isProductionLocked,
        setStage,
        setModality,
        setPolishedOriginalHook,
        setSelectedVision,
        setReviewDrafts,
        setIsReviewing,
        setTimeframeScope,
        setDurationQuantity,
        setDurationUnit,
        setNarratorAgeAtTime,
        setIsProductionLocked,
        setIsGeneratingDrafts,
        setSelectedTake,
        hasNavigatedBack,
    ]);

    // Clean stale `?act=1` / `?stage=0` entry params once the narrator progresses past Act I
    // so URL state stays truthful on reload without disturbing other query params (`mode`, `room`, `sessionId`, `?act=3`, etc.).
    useEffect(() => {
        if (typeof window === 'undefined' || !lastLoadedIdRef.current || currentStage < 1) return;
        const cleanedPath = stripStaleAct1QueryParams(window.location.href, currentStage);
        if (cleanedPath) {
            try {
                window.history.replaceState(window.history.state, '', cleanedPath);
            } catch {
                // Non-fatal history guard
            }
        }
    }, [currentStage, memoryData?.id]);

    // Sync production lock state dynamically whenever it changes in memoryData,
    // bypassing the early-return ID-check guard of the main sync effect.
    useEffect(() => {
        if (!memoryData?.id) return;
        const urlAct = searchParams.get('act');
        const urlStage = searchParams.get('stage');
        const isFlightSimulator = Boolean(
            memoryData.id === 'first_flight_rehearsal' || (memoryData as any).isFlightSimulator
        );
        const { isLocked, takeAction } = resolveSyncLockState({
            currentStage,
            urlAct,
            urlStage,
            isFlightSimulator,
            isReviewing,
            memoryIsProductionLocked: Boolean(memoryData.isProductionLocked),
        });
        console.log("[ProductionDeck:SyncLock] Syncing production lock. memoryData:", {
            id: memoryData.id,
            isProductionLocked: memoryData.isProductionLocked,
            productionStage: memoryData.productionStage,
            currentStage,
            proseLength: memoryData.prose?.length || 0,
            descriptionLength: memoryData.description?.length || 0,
            isLocked,
            takeAction,
            isReviewing
        });
        setIsProductionLocked(isLocked);
        if (takeAction === 'HYDRATE') {
            if (typeof setSelectedTake === 'function') {
                const targetTake = resolvePreferredScriptTake(memoryData);
                console.log("[ProductionDeck:SyncLock] Setting selectedTake to:", targetTake ? targetTake.substring(0, 60) + "..." : null);
                setSelectedTake(targetTake);
            }
        } else if (takeAction === 'CLEAR') {
            if (typeof setSelectedTake === 'function') {
                console.log("[ProductionDeck:SyncLock] Clearing selectedTake (null)");
                setSelectedTake(null);
            }
        }
    }, [
        memoryData?.id,
        memoryData?.isProductionLocked,
        memoryData?.productionStage,
        memoryData?.prose,
        memoryData?.description,
        memoryData?.structuredScript?.cleanScript,
        currentStage,
        searchParams,
        isReviewing,
        setIsProductionLocked,
        setSelectedTake
    ]);


    const [sidebarWidth, setSidebarWidth] = useState(320); // Default width
    const [isDragging, setIsDragging] = useState(false);
    const [isSnapActive, setIsSnapActive] = useState(false);
    const SNAP_THRESHOLD = 20;

    const [hoveredInstrument, setHoveredInstrument] = useState<string | null>(null);
    const [wordCount, setWordCount] = useState(0);
    const [hotClarity, setHotClarity] = useState(0);
    const [showPreFlight, setShowPreFlight] = useState(false);
    const [showOnboarding, setShowOnboarding] = useState(false);
    const [hasDismissedOnboarding, setHasDismissedOnboarding] = useState(false);
    const [highlightClarity, setHighlightClarity] = useState(false);
    const [isSavingNext, setIsSavingNext] = useState(false);
    const [act1LiveValidity, setAct1LiveValidity] = useState<{ isValid: boolean; missing: string[] } | null>(null);
    const handleValidityChange = useCallback((isValid: boolean, missing: string[]) => {
        setAct1LiveValidity(prev => {
            if (
                prev &&
                prev.isValid === isValid &&
                prev.missing.length === missing.length &&
                prev.missing.every((m, idx) => m === missing[idx])
            ) {
                return prev;
            }
            return { isValid, missing };
        });
    }, []);
    const formRef = useRef<any>(null);
    const synthesisAbortRef = useRef<boolean>(false);
    const [lobbyConfirmed, setLobbyConfirmed] = useState<boolean>(false);

    // Reset Lobby Confirmation when navigating away from Act III (Capture / stage 2)
    useEffect(() => {
        if (currentStage !== 2) {
            setLobbyConfirmed(false);
        }
    }, [currentStage]);

    // MOD-15: Mentorship Lifeline (Elevated to global StudioMentorProvider)
    const { 
        mentorModeActive = false, 
        isOverlayOpen = false, 
        isManualMentor = false,
        toggleMentor = () => {}, 
        triggerWhisper = () => {},
        closeOverlay = () => {}, 
        getWhisper = () => ({ act: 0, whisper: '' } as any)
    } = mentorContext || {};
    
    // reCAPTCHA Hook
    const { executeAction } = useRecaptcha(firebaseConfig.recaptchaSiteKey);

    // Clarity Logic for Act I
    const anchors = useMemo(() => detectAnchors(memoryData?.description || ''), [memoryData?.description]);
    const { totalCharge, dominantType } = useProductionCharge({
        text: memoryData?.description || '',
        anchors
    });

    // Act Completion Logic
    const isActComplete = useMemo(() => {
        const stage = currentStage;

        switch (stage) {
            case 0: // Act I: Hook
                if (act1LiveValidity !== null) {
                    return act1LiveValidity.isValid;
                }
                return isAct1Complete({
                    title: memoryData?.title,
                    location: memoryData?.location || memoryData?.narratorLocationAtEvent,
                    country: memoryData?.country,
                    year: memoryData?.dateComponents?.year || memoryData?.year,
                    prose: memoryData?.prose,
                    description: memoryData?.description
                });
            case 1: // Act II: Weave
                return ['poetic', 'direct', 'nostalgic', 'cinematic', 'master', 'weave'].includes(memoryData?.activeVision || '') || !!isProductionLocked;
            case 2: // Act III: Capture
                return !!memoryData?.videoUrl;
            case 3: // Act IV: Director's Cut
                const hasPosterKeyArt = !!(
                    memoryData?.posterImageUrl || 
                    (memoryData as any)?.posterUrl ||
                    (memoryData as any)?.localPosterUrl ||
                    ((memoryData as any)?.selfieUrl && !(memoryData as any)?.selfieUrl?.match(/\.(webm|mp4|mov|ogg)$/i)) ||
                    ((memoryData as any)?.narratorPhotoUrl && !(memoryData as any)?.narratorPhotoUrl?.match(/\.(webm|mp4|mov|ogg)$/i)) ||
                    (memoryData?.imageUrl && !memoryData?.imageUrl?.match(/\.(webm|mp4|mov|ogg)$/i))
                );
                return hasPosterKeyArt;
            case 4: // Act V: Premiere
                return true;
            default:
                return false;
        }
    }, [
        currentStage, 
        isProductionLocked, 
        act1LiveValidity,
        memoryData?.title, 
        memoryData?.description, 
        memoryData?.prose,
        memoryData?.location, 
        memoryData?.narratorLocationAtEvent,
        memoryData?.country,
        memoryData?.dateComponents?.year, 
        memoryData?.year,
        memoryData?.videoUrl, 
        memoryData?.posterImageUrl, 
        memoryData?.imageUrl, 
        memoryData?.activeVision
    ]);

    const isLowClarity = useMemo(() => {
        const isAct1 = currentStage === 0;
        const clarity = isAct1 ? hotClarity : totalCharge;
        return isAct1 && clarity < 15;
    }, [currentStage, hotClarity, totalCharge]);

    const missingRequirements = useMemo(() => {
        const reqs: string[] = [];
        if (currentStage === 0) {
            if (act1LiveValidity !== null) {
                reqs.push(...act1LiveValidity.missing);
            } else {
                const validation = validateAct1RequiredFields({
                    title: memoryData?.title,
                    location: memoryData?.location || memoryData?.narratorLocationAtEvent,
                    country: memoryData?.country,
                    year: memoryData?.dateComponents?.year || memoryData?.year,
                    prose: memoryData?.prose,
                    description: memoryData?.description
                });
                reqs.push(...validation.missing);
            }
            if (hotClarity < 15) reqs.push("Scene Clarity (needs sensory keywords)");
        } else if (currentStage === 1) {
            const hasWeave = ['poetic', 'direct', 'nostalgic', 'cinematic'].includes(memoryData?.activeVision || '');
            if (!hasWeave) reqs.push("Sensory Weave Selection");
        } else if (currentStage === 2) {
            if (!memoryData?.videoUrl) reqs.push("Recorded Video Take");
        } else if (currentStage === 3) {
            const hasPosterKeyArt = !!(
                memoryData?.posterImageUrl || 
                (memoryData as any)?.posterUrl ||
                (memoryData as any)?.localPosterUrl ||
                ((memoryData as any)?.selfieUrl && !(memoryData as any)?.selfieUrl?.match(/\.(webm|mp4|mov|ogg)$/i)) ||
                ((memoryData as any)?.narratorPhotoUrl && !(memoryData as any)?.narratorPhotoUrl?.match(/\.(webm|mp4|mov|ogg)$/i)) ||
                (memoryData?.imageUrl && !memoryData?.imageUrl?.match(/\.(webm|mp4|mov|ogg)$/i))
            );
            if (!hasPosterKeyArt) reqs.push("Anchored Movie Key Art Poster");
        }
        return reqs;
    }, [currentStage, act1LiveValidity, memoryData, hotClarity]);

    const router = useRouter();
    const groupId = searchParams.get('groupId');
    const isDemoMode = memoryData?.promptId === 'p_einstein' || groupId === 'historical-showcase';

    // PERSISTENCE: Initialize from localStorage on mount
    useEffect(() => {
        const savedWidth = localStorage.getItem('studio_sidebar_width');
        if (savedWidth) setSidebarWidth(parseInt(savedWidth, 10));
    }, []);

    // PERSISTENCE: Save on change (debounced)
    useEffect(() => {
        const timer = setTimeout(() => {
            localStorage.setItem('studio_sidebar_width', sidebarWidth.toString());
        }, 500);
        return () => clearTimeout(timer);
    }, [sidebarWidth]);

    // ELASTIC LOGIC: Respond to content volume
    useEffect(() => {
        // Only trigger elastic flow in 'pen' modality and ACT II (Weave)
        if (modality !== 'pen' || currentStage !== 1) return;

        // Director's Recommendation: Fade starts at 50, full recession at 150
        if (wordCount < 50) return; // Keep broad

        const minWidth = 120; // "Deep Flow" width
        const maxWidth = 320; // Focus width

        // Progress: 0 (at 50 words) to 1 (at 150 words)
        const progress = Math.min(Math.max((wordCount - 50) / 100, 0), 1);
        const targetWidth = maxWidth - (maxWidth - minWidth) * progress;

        // Smoothly adjust sidebar width (don't override manual drag if we've just dragged)
        if (!isDragging) {
            setSidebarWidth(targetWidth);
        }
    }, [wordCount, modality, currentStage, isDragging]);

    // ACT-AWARE FOCUS: Hook Phase (Act I) Retraction
    useEffect(() => {
        if (currentStage === 0 && modality !== null) {
            setIsRailRetracted(true);
        } else if (currentStage === 1) {
            setIsRailRetracted(false);
        }
    }, [currentStage, modality]);

    const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
    const resetIdleTimer = useCallback(() => {
        if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
        idleTimerRef.current = setTimeout(() => {
            if (!mentorModeActive && currentStage === 0 && !isReviewing && !isProductionLocked) {
                toggleMentor(false); // Auto-trigger, not manual
            }
        }, 90000); // 90 seconds
    }, [mentorModeActive, currentStage, toggleMentor, isReviewing, isProductionLocked]);

    // AUTO-ACTIVATION: Studio Mentor Idle Protocol
    useEffect(() => {
        // Only trigger in Act I if not already active, not reviewing, and NOT locked
        if (currentStage !== 0 || mentorModeActive || isReviewing || isProductionLocked) {
            if (idleTimerRef.current) {
                clearTimeout(idleTimerRef.current);
                idleTimerRef.current = null;
            }
            return;
        }

        // Listen for activity in the window
        window.addEventListener('mousemove', resetIdleTimer);
        window.addEventListener('keydown', resetIdleTimer);
        window.addEventListener('mousedown', resetIdleTimer);
        window.addEventListener('scroll', resetIdleTimer, true);
        window.addEventListener('touchstart', resetIdleTimer);

        // Initial timer start
        resetIdleTimer();

        return () => {
            if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
            window.removeEventListener('mousemove', resetIdleTimer);
            window.removeEventListener('keydown', resetIdleTimer);
            window.removeEventListener('mousedown', resetIdleTimer);
            window.removeEventListener('scroll', resetIdleTimer, true);
            window.removeEventListener('touchstart', resetIdleTimer);
        };
    }, [currentStage, mentorModeActive, isReviewing, isProductionLocked, resetIdleTimer]);

    // Find the current group context for navigation breadcrumbs
    const currentGroup = useMemo(() => {
        // 1. Try URL parameter first (passed from dashboard)
        if (groupId) {
            return mockPromptGroups.find(g => g.id === groupId);
        }
        // 2. Fallback: Search the prompt library for the promptId in this memory
        if (memoryData?.promptId) {
            return mockPromptGroups.find(g =>
                g.prompts.some(p => p.id === memoryData.promptId)
            );
        }
        return null;
    }, [groupId, memoryData?.promptId]);

    const groupTitle = currentGroup?.title?.en || "My Life Journey";

    // ONBOARDING: Director's Briefing Logic
    useEffect(() => {
        if (hasDismissedOnboarding) {
            if (showOnboarding) setShowOnboarding(false);
            return;
        }

        // If we are not in Act I, onboarding must not be shown.
        if (currentStage !== 0) {
            if (showOnboarding) {
                setShowOnboarding(false);
            }
            return;
        }

        // Only trigger briefing in Act I when not reviewing the synthesized drafts
        if (isReviewing) return;

        // PER-MEMORY TRACKING: We want a briefing for every new production
        const onboardingKey = `onboarding_completed_${memoryData?.id || 'global'}`;
        const hasSeenOnboarding = localStorage.getItem(onboardingKey) === 'true' || localStorage.getItem('onboarding_completed_global') === 'true';
        
        // FIND CURRENT PROMPT to check for "Untouched" state
        const currentPrompt = currentGroup?.prompts.find(p => p.id === memoryData?.promptId);
        const isUntouched = memoryData?.description === currentPrompt?.description;
        // Only auto-trigger the briefing if the text is strictly UNTOUCHED.
        // If they clear the text, we don't want to re-trigger the onboarding.
        const isFirstProduction = isUntouched;

        // Trigger if:
        // 1. Truly first time (untouched) AND hasn't seen onboarding
        // 2. OR Mentor button is manually clicked (isManualMentor) while in Act I
        const shouldTrigger = !hasSeenOnboarding 
            ? (isFirstProduction || mentorModeActive)
            : (isManualMentor && mentorModeActive && currentStage === 0);

        if (shouldTrigger && modality !== null && !showOnboarding) {
            setShowOnboarding(true);
            
            // If we're showing the briefing, we should close the regular mentor whisper overlay
            // to prevent UI competition
            if (isOverlayOpen) closeOverlay();
        }
    }, [modality, memoryData?.id, memoryData?.description, currentStage, mentorModeActive, currentGroup, searchParams, isReviewing, showOnboarding, hasDismissedOnboarding]);

    const [onboardingJustClosed, setOnboardingJustClosed] = useState(false);

    const handleOnboardingClose = (quiet: boolean = false) => {
        setHasDismissedOnboarding(true);
        setShowOnboarding(false);
        const onboardingKey = `onboarding_completed_${memoryData?.id || 'global'}`;
        try {
            localStorage.setItem(onboardingKey, 'true');
            localStorage.setItem('onboarding_completed_global', 'true');
        } catch (e) {
            // Ignore localStorage errors
        }

        if (!quiet) {
            setHighlightClarity(true);
            setOnboardingJustClosed(true);
            
            // Reset the closed signal after a short delay so it can be re-triggered if needed
            setTimeout(() => setOnboardingJustClosed(false), 2000);
            
            // Mentor Baton Hand-off
            triggerWhisper({
                act: 0,
                whisper: "The briefing is complete. Act I is your foundation—don't rush it. Focus on the sensory details that make this memory yours.",
                toolLabel: "Director's Insight"
            });
        }
    };

    const resolvedSceneId = memoryData?.sceneId || memoryData?.linkedSceneId || memoryData?.id;
    const { elevateToStudioMaster: elevateVaultScene, getSceneMemory } = useCurriculumVault({
        userId: user?.uid,
        initialSceneId: resolvedSceneId,
    });
    const vaultSceneMemory = resolvedSceneId ? getSceneMemory(resolvedSceneId) : undefined;

    const [isElevatedLocally, setIsElevatedLocally] = useState<boolean>(false);
    const isElevatedLocallyRef = useRef<boolean>(false);
    const [isElevationModalOpen, setIsElevationModalOpen] = useState<boolean>(false);
    const pendingNextActRef = useRef<boolean>(false);
    const pendingElevationUpdateRef = useRef<any>(null);

    const hasPersistedVaultMobileRecord = Boolean(
        vaultSceneMemory &&
        typeof vaultSceneMemory.id === 'string' &&
        !vaultSceneMemory.id.startsWith('memoir_') &&
        (
            vaultSceneMemory.editingAuthority === 'fireside_flexible' ||
            vaultSceneMemory.originSurface === 'fireside_mobile' ||
            vaultSceneMemory.surfaceOrigin === 'fireside_mobile' ||
            (Array.isArray(vaultSceneMemory.takes) && vaultSceneMemory.takes.some((t: any) => t?.source === 'fireside_mobile'))
        )
    );

    const hasGenuineMobileOrigin = Boolean(
        memoryData?.originSurface === 'fireside_mobile' ||
        memoryData?.surfaceOrigin === 'fireside_mobile' ||
        (Array.isArray(memoryData?.takes) && memoryData.takes.some((t: any) => t?.source === 'fireside_mobile')) ||
        hasPersistedVaultMobileRecord
    );

    const effectiveEditingAuthority: EditingAuthority = useMemo(() => {
        if (isElevatedLocally) return 'desktop_locked';
        if (memoryData?.editingAuthority === 'desktop_locked' || vaultSceneMemory?.editingAuthority === 'desktop_locked') {
            return 'desktop_locked';
        }
        // Only treat a scene as fireside_flexible on Desktop Soundstage when it has genuine Fireside Mobile provenance
        if (hasGenuineMobileOrigin && (memoryData?.editingAuthority === 'fireside_flexible' || hasPersistedVaultMobileRecord || resolveEditingAuthority(memoryData) === 'fireside_flexible')) {
            return 'fireside_flexible';
        }
        // Default Desktop Soundstage authoring to desktop_locked so unlabelled Desktop drafts never masquerade as Mobile recordings
        return 'desktop_locked';
    }, [isElevatedLocally, memoryData, vaultSceneMemory, hasGenuineMobileOrigin, hasPersistedVaultMobileRecord]);

    const isFiresideFlexible =
        !isElevatedLocally &&
        !isRehearsalFlight &&
        !isDemoMode &&
        hasGenuineMobileOrigin &&
        effectiveEditingAuthority === 'fireside_flexible';

    const handleUpdate = useCallback((updatedData: MemoryData) => {
        const isAddMemoryRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/add-memory');
        if (
            !isAddMemoryRoute &&
            isFiresideFlexible &&
            !isElevatedLocallyRef.current &&
            updatedData &&
            typeof updatedData === 'object' &&
            !('editingAuthority' in updatedData)
        ) {
            const nextProse = updatedData.prose;
            const nextDesc = updatedData.description;
            const hasProseModification =
                (typeof nextProse === 'string' && nextProse !== (memoryData?.prose || '')) ||
                (typeof nextDesc === 'string' && nextDesc !== (memoryData?.description || ''));
            if (hasProseModification) {
                pendingElevationUpdateRef.current = updatedData;
                setIsElevationModalOpen(true);
                return;
            }
        }
        return onUpdate(updatedData);
    }, [onUpdate, isFiresideFlexible, memoryData?.prose, memoryData?.description]);

    // DRAG LOGIC
    const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
        setIsDragging(true);
        setIsRailRetracted(false); // Ensure we're in 'open' mode when dragging
        e.preventDefault();
    };

    useEffect(() => {
        if (!isDragging) return;

        const handleMove = (e: MouseEvent | TouchEvent) => {
            const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
            const newWidth = Math.max(0, Math.min(clientX, 800)); // Clamp between 0 and 800px
            setSidebarWidth(newWidth);
        };

        const handleUp = () => {
            setIsDragging(false);

            // SMART SNAPS
            const containerWidth = window.innerWidth;
            const goldenRatioWidth = containerWidth / 2.618;
            const halfWidth = containerWidth / 2;

            if (Math.abs(sidebarWidth - 80) < SNAP_THRESHOLD) {
                setSidebarWidth(80);
                setIsSnapActive(true);
            } else if (Math.abs(sidebarWidth - goldenRatioWidth) < SNAP_THRESHOLD) {
                setSidebarWidth(goldenRatioWidth);
                setIsSnapActive(true);
            } else if (Math.abs(sidebarWidth - halfWidth) < SNAP_THRESHOLD) {
                setSidebarWidth(halfWidth);
                setIsSnapActive(true);
            } else if (sidebarWidth < 50) {
                setSidebarWidth(0);
                setIsRailRetracted(true);
            }

            setTimeout(() => setIsSnapActive(false), 500);
        };

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
        window.addEventListener('touchmove', handleMove);
        window.addEventListener('touchend', handleUp);

        return () => {
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
            window.removeEventListener('touchmove', handleMove);
            window.removeEventListener('touchend', handleUp);
        };
    }, [isDragging, sidebarWidth]);

    const handleSnapGoldenRatio = () => {
        const target = window.innerWidth / 2.618;
        setSidebarWidth(target);
        setIsSnapActive(true);
        setTimeout(() => setIsSnapActive(false), 500);
    };

    const handleOpenWirelessCamera = useCallback(() => {
        setLobbyConfirmed(true);
        setActiveRoom('solo');
        if (currentStage !== 2) {
            toast.info('Phone Camera (QR) · Act III', {
                description:
                    'Collab Suite arrives in V1.2. In Act III (Record), tap Phone Camera (QR) inside Solo Booth to pair your smartphone lens.',
            });
            return;
        }
        setWirelessCameraModalRequest((prev) => prev + 1);
    }, [currentStage]);

    const renderRoom = () => {
        const currentPrompt = currentGroup?.prompts.find(p => p.id === memoryData?.promptId);
        const isUntouched = memoryData?.description === currentPrompt?.description;

        // MW-448 Option (a) V1 Safeguard: SoloStage is strictly authoritative across all 5 Acts (0–4)
        // so formRef.flush(), 5-Vision SelectionDeck, OpticsPrivacyShield, takes[], Act IV Cut, and Act V Premiere never unmount.
        return (
            <SoloStage
                onTheaterToggle={setIsTheaterActive}
                formRef={formRef}
                data={memoryData}
                update={handleUpdate}
                modality={modality}
                setModality={setModality}
                onClarityChange={setHotClarity}
                onWordCountChange={setWordCount}
                currentStage={currentStage}
                mentorActive={mentorModeActive}
                onToggleMentor={toggleMentor}
                onNext={handleNextAct}
                onPrev={handlePrevAct}
                isComplete={isActComplete}
                charge={currentStage === 0 ? hotClarity : totalCharge}
                wordCount={wordCount}
                highlightClarity={highlightClarity}
                onboardingJustClosed={onboardingJustClosed}
                isUntouched={isUntouched}
                onActivity={resetIdleTimer}
                onClearBackup={checkUnsavedTake}
                onValidityChange={handleValidityChange}
                wirelessCameraModalRequest={wirelessCameraModalRequest}
                onSelectRoom={() => {
                    setLobbyConfirmed(true);
                    setActiveRoom('solo');
                }}
            />
        );
    };


    const handleNextAct = useCallback(async () => {
        // COMMIT MANTLE: Force child form to flush state to parent before processing transitions
        let flushedState: any = null;
        if (formRef.current?.flush) {
            setIsSavingNext(true);
            try {
                flushedState = await formRef.current.flush();
            } catch (err) {
                console.error("Flush failed during transition", err);
            } finally {
                setIsSavingNext(false);
            }
        }

        const isAct1 = currentStage === 0;

        // MW-88-T2: Studio Elevation Ratchet — Intercept Act I -> Act II ("ENTER THE WEAVE") when story is in flexible status (never on /add-memory)
        const isAddMemoryRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/add-memory');
        if (isAct1 && !isAddMemoryRoute && isFiresideFlexible && !isElevatedLocallyRef.current) {
            pendingNextActRef.current = true;
            setIsElevationModalOpen(true);
            return;
        }

        // Validation Shield: If transitioning from Act I (stage 0), rigorously validate all required catalysts
        if (isAct1) {
            const stateToValidate = {
                title: flushedState?.title || memoryData?.title,
                location: flushedState?.location || flushedState?.narratorLocationAtEvent || memoryData?.location || memoryData?.narratorLocationAtEvent,
                country: flushedState?.country || memoryData?.country,
                year: flushedState?.dateComponents?.year || flushedState?.year || memoryData?.dateComponents?.year || memoryData?.year,
                prose: flushedState?.prose || memoryData?.prose,
                description: flushedState?.description || memoryData?.description
            };
            const act1Check = validateAct1RequiredFields(stateToValidate);
            if (!act1Check.isValid) {
                console.warn("[ProductionDeck] Act I progression blocked: Missing required fields:", act1Check.missing);
                toast.error("CATALYSTS REQUIRED", {
                    description: `Please complete required stage items: ${act1Check.missing.join(", ")}`,
                    action: {
                        label: "Take Me There ↗",
                        onClick: () => scrollToFirstMissingCatalyst(act1Check.missing)
                    },
                    duration: 7000
                });
                return;
            }
        }

        // 1. If advancing from Act I with a sealed monologue, transition to Act II (stage 1 - The Weave):
        if (currentStage === 0 && isProductionLocked && !isReviewing) {
            console.log("[ProductionDeck] Advancing from Act I to Act II (The Weave - Stage 1)...");
            setIsReviewing(false);
            setStage(1);
            handleUpdate({
                productionStage: 1,
                isProductionLocked: true,
                isReviewing: false
            });
            return;
        }

        // 2. If advancing from Act II (The Weave) or during review with selected treatment, transition to Act III:
        if (currentStage === 1 || isReviewing) {
            console.log("[ProductionDeck] Advancing from Act II to Act III (Recording Studio - Stage 2)...");
            setIsReviewing(false);
            setStage(2);
            handleUpdate({
                productionStage: 2,
                isProductionLocked: true,
                isReviewing: false,
                selectedTake: selectedTake || undefined,
                selectedVision: selectedVision || undefined
            });
            return;
        }

        // 2. Ceremony Trigger: Only run AI synthesis when NOT locked AND NOT reviewing!
        if (isAct1 && !isReviewing && !isProductionLocked) {
            console.log("[ProductionDeck] Act I ceremony trigger detected. Generating fresh 5-card vision spectrum...");
            setIsGeneratingDrafts(true);
            setSynthesisError(null); // RESET: Start fresh
            try {
                const rawText = 
                    flushedState?.prose || 
                    flushedState?.latestState?.prose || 
                    flushedState?.description || 
                    flushedState?.latestState?.description || 
                    memoryData?.prose || 
                    memoryData?.description || 
                    '';
                const latestDescription = rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                const latestTimeframeScope = flushedState?.latestState?.timeframeScope || timeframeScope;
                const latestDurationQuantity = flushedState?.latestState?.durationQuantity || durationQuantity;
                const latestDurationUnit = flushedState?.latestState?.durationUnit || durationUnit;
                const latestNarratorAgeAtTime = flushedState?.latestState?.narratorAgeAtTime || narratorAgeAtTime;

                console.log("[ProductionDeck] Calling generateDraftOptions with description length:", latestDescription.length);
                const { polishedOriginalHook, visions, temporalSummary } = await generateDraftOptions(
                    latestDescription,
                    latestTimeframeScope,
                    latestDurationQuantity,
                    latestDurationUnit,
                    latestNarratorAgeAtTime,
                    memoryData?.dateComponents?.year?.toString() || 'Unknown'
                );
                console.log("[ProductionDeck] AI Synthesis successful. Visions received:", visions?.length || 0);
                
                // MANTLE GATE: Ensure we don't advance to an empty selection screen
                if (!visions || visions.length === 0) {
                    throw new Error("The Weaver returned no visions. Recalibrating...");
                }

                setPolishedOriginalHook(polishedOriginalHook);
                // Map temporalSummary to each vision for consistent display in SelectionDeck if needed
                const visionsWithSummary = visions.map(v => ({ ...v, temporalSummary }));
                
                // NEW: Add the Original Hook as Option 1 preserving full authentic prose with deterministic UK English (Rule 20)
                const rawOriginalScript = (latestDescription && latestDescription.trim().length > 0) ? latestDescription : (polishedOriginalHook || '');
                const fullOriginalScript = enforceBritishEnglish(rawOriginalScript);
                const originalVision = {
                    visionType: 'Original Polished',
                    visionFocus: 'Your authentic voice, preserved and polished.',
                    cleanScript: fullOriginalScript,
                    stageDirections: [],
                    beatSheet: ['Original Dictation'],
                    preFlightBrief: {
                      sensoryAnchors: ['Your Voice'],
                      vocalInstructions: ['Speak naturally'],
                      heroMoment: 'Your authentic memory'
                    },
                    temporalSummary: temporalSummary
                };
                
                const completeDrafts = [originalVision, ...visionsWithSummary];
                // Clear prior selection before entering SelectionDeck so ProductionControlBar requires an explicit
                // choice among the fresh visions, while keeping prior data.structuredScript non-destructively intact
                // in Firestore in case the narrator backs out before sealing a new vision.
                if (typeof setSelectedTake === 'function') {
                    setSelectedTake(null);
                }
                if (typeof setSelectedVision === 'function') {
                    setSelectedVision(null, null);
                }
                setReviewDrafts(completeDrafts);
                console.log("[ProductionDeck] Setting isReviewing to true. Entering SelectionDeck...");
                setIsReviewing(true);
                setIsGeneratingDrafts(false); // SUCCESS: Close overlay
                toast.success("Visions Synthesised", {
                    description: `The Director has prepared ${completeDrafts.length} distinct paths for your memory.`
                });

                // Construct fresh aiTakes map from newly synthesized visions
                const newAiTakes = {
                    poetic: visions.find((v: any) => v.visionType === 'The Poetic Weave' || v.visionType?.includes('Poetic'))?.cleanScript || '',
                    direct: visions.find((v: any) => v.visionType === 'The Direct Weave' || v.visionType?.includes('Direct'))?.cleanScript || '',
                    nostalgic: visions.find((v: any) => v.visionType === 'The Flow' || v.visionType === 'The Generational Weave' || v.visionType?.includes('Flow'))?.cleanScript || '',
                    master: visions.find((v: any) => v.visionType === 'The Memory Weave' || v.visionType?.includes('Memory'))?.cleanScript || ''
                };
                // Universal Stage Synchronisation (MW-271): Advance stage to Act II: The Weave in lockstep with the ceremony
                // Keep isProductionLocked false until the narrator explicitly selects & seals a vision card in SelectionDeck.
                setIsProductionLocked(false);
                setStage(1);
                await handleUpdate({
                    productionStage: 1,
                    productionTakes: completeDrafts,
                    reviewDrafts: completeDrafts,
                    aiTakes: newAiTakes,
                    isReviewing: true,
                    isProductionLocked: false,
                    prose: rawText
                });

                // --- AUTOMATED SOUNDSTACK & BRIEF INTEGRATION ---
                (async () => {
                    for (let index = 0; index < completeDrafts.length; index++) {
                        if (synthesisAbortRef.current) {
                            console.log("[ProductionDeck] Synthesis aborted by user navigation.");
                            break;
                        }
                        const vision = completeDrafts[index];

                        // 1. Soundtrack Generation
                        const audioCue = vision.stageDirections?.find((d: any) => d.type === 'audio') || { type: 'audio', content: 'Cinematic ambient warmth' };
                        if (audioCue && memoryData?.id) {
                            console.log(`[ProductionDeck] Triggering automated soundtrack generation for vision ${index + 1} of ${completeDrafts.length} (${vision.visionType})...`);
                            try {
                                const url = await generateSoundtrack(audioCue.content, memoryData.id, vision.visionType);
                                if (synthesisAbortRef.current) break; // Check again after await
                                if (!url) {
                                    // Avoid firing 4 more redundant server actions when Replicate is unconfigured
                                    break;
                                }
                                console.log(`[ProductionDeck] Soundtrack synthesized for vision ${index + 1} of ${completeDrafts.length} (${vision.visionType}):`, url);
                                setReviewDrafts((prev: any[] | null) => prev?.map((v: any, i: number) => i === index ? { ...v, generatedSoundtrackUrl: url } : v) || null);
                            } catch (e) {
                                console.error(`[ProductionDeck] Soundtrack failure for vision ${index + 1}:`, e);
                            }
                        }
                    }
                })();
            } catch (err: any) {
                console.error("[ProductionDeck] Synthesis failure:", err);
                const rawMsg = err?.message || String(err || '');
                const isServerDigest = rawMsg.includes("Server Components") || rawMsg.includes("digest") || rawMsg.includes("omitted in production");
                const userFriendlyMsg = isServerDigest 
                    ? "The AI Weaver encountered a transient knot while synthesizing your performance options. Re-weaving the thread will clear the path."
                    : rawMsg || "The AI Weaver encountered a transient knot. Reattempting may clear the thread.";
                setSynthesisError(userFriendlyMsg);
            }
            return;
        }

        // When in Review mode (Selection Deck), clicking next commits the vision and advances to Recording Teleprompter Studio (Stage 2)
        if (isAct1 && isReviewing) {
            console.log("[ProductionDeck] Advancing from SelectionDeck review to Recording Teleprompter Studio (Stage 2)...");
            setIsReviewing(false);
            setStage(2);
            handleUpdate({
                productionStage: 2,
                isReviewing: false,
                isProductionLocked: true
            });
            return;
        }

        // Original logic for other stages
        if (isAct1 && !isLowClarity && !showPreFlight) {
            setShowPreFlight(true);
            return;
        }

        if ((isActComplete || isLowClarity || showPreFlight) && currentStage < 4) {
            const next = currentStage + 1;
            if (next === 2) {
                const hasActivePass = user?.directorPassStatus === 'free_host_pass_active' || user?.directorPassStatus === 'paid_host_pass_active';
                if (!user || !hasActivePass) {
                    setUpsellFeature("recording new takes");
                    setIsUpsellOpen(true);
                    return;
                }
            }

            // Act IV -> Act V Poster Auto-Anchor Safeguard:
            // Ensures a photo poster image is anchored before landing on Act V Premiere
            if (currentStage === 3 && !memoryData?.posterImageUrl) {
                const candidatePoster = (memoryData as any)?.selfieUrl || (memoryData as any)?.narratorPhotoUrl || memoryData?.imageUrl || (memoryData as any)?.heroImageUrl;
                if (candidatePoster) {
                    console.log("[ProductionDeck] Auto-anchoring poster before advancing to Act V Premiere:", candidatePoster);
                    // MW-186: Include status transition when entering Act V via poster auto-anchor (ONLY if media recorded)
                    const updatePayload: any = { posterImageUrl: candidatePoster, productionStage: next };
                    if (
                        next === 4 &&
                        (memoryData?.status === 'draft' || memoryData?.status === 'cinematic-ready') &&
                        resolveMemoryMilestones(memoryData).hasRecordedMedia
                    ) {
                        updatePayload.status = 'pre-release';
                    }
                    handleUpdate(updatePayload);
                    setStage(next);
                    setShowPreFlight(false);
                    return;
                }
            }

            setStage(next);
            setShowPreFlight(false); // Reset pre-flight
            if ((memoryData?.productionStage || 0) < next) {
                handleUpdate({ productionStage: next });
            }
            // MW-186: Auto-transition draft / cinematic-ready → pre-release when entering Act V (ONLY if media recorded)
            if (
                next === 4 &&
                (memoryData?.status === 'draft' || memoryData?.status === 'cinematic-ready') &&
                resolveMemoryMilestones(memoryData).hasRecordedMedia
            ) {
                handleUpdate({ status: 'pre-release' });
            }
        }
    }, [
        currentStage, isReviewing, memoryData?.description, memoryData?.productionStage, isProductionLocked,
        selectedVision, isLowClarity, showPreFlight, isActComplete, handleUpdate,
        timeframeScope, durationQuantity, durationUnit, narratorAgeAtTime, memoryData?.dateComponents?.year,
        user, setIsUpsellOpen, isFiresideFlexible
    ]);

    const handleConfirmStudioElevation = useCallback(() => {
        // Rule 12 Optimistic UI: Synchronous 0ms state transition
        isElevatedLocallyRef.current = true;
        setIsElevatedLocally(true);
        setIsElevationModalOpen(false);

        const elevatedTimestamp = Date.now();
        if (resolvedSceneId) {
            void elevateVaultScene(resolvedSceneId);
        }

        const pendingPayload = pendingElevationUpdateRef.current || {};
        pendingElevationUpdateRef.current = null;

        onUpdate({
            ...pendingPayload,
            editingAuthority: 'desktop_locked',
            elevatedAt: elevatedTimestamp,
        });

        toast.success("Elevated to Studio Master", {
            description: "Desktop Soundstage authority is now active and synchronised across all devices.",
        });

        if (pendingNextActRef.current) {
            pendingNextActRef.current = false;
            void handleNextAct();
        }
    }, [resolvedSceneId, elevateVaultScene, onUpdate, handleNextAct]);

    const handleExit = useCallback(async () => {
        synthesisAbortRef.current = true;
        
        // Clean up volatile global ceremony state on exit
        setIsReviewing(false);
        setIsGeneratingDrafts(false);
        setSynthesisError(null);
        setReviewDrafts([]);

        if (!isDemoMode && formRef.current?.flush) {
            setIsSavingNext(true);
            try {
                // Pass overrides to flush so Firestore is updated synchronously with isReviewing: false
                await formRef.current.flush({ isReviewing: false });
            } catch (err) {
                console.error("Flush failed during exit", err);
            } finally {
                setIsSavingNext(false);
            }
        }
        if (isDemoMode) {
            router.push('/studio');
            return;
        }
        if (onClose) {
            onClose();
        } else {
            router.push('/studio');
        }
    }, [onClose, setIsReviewing, setIsGeneratingDrafts, setSynthesisError, setReviewDrafts, isDemoMode, router]);

    useImperativeHandle(ref, () => ({
        handleExit
    }));

    const handlePrevAct = useCallback(async () => {
        synthesisAbortRef.current = true;
        if (currentStage > 0) {
            // COMMIT MANTLE: Flush state before retreating
            if (formRef.current?.flush) {
                setIsSavingNext(true);
                try {
                    await formRef.current.flush();
                } catch (err) {
                    console.error("Flush failed during retreat", err);
                } finally {
                    setIsSavingNext(false);
                }
            }
            const prev = currentStage - 1;
            if (prev === 0) {
                setIsReviewing(false);
            }
            setStage(prev);
        }
    }, [currentStage, setIsReviewing]);

    const handleStageJump = async (newStage: number) => {
        synthesisAbortRef.current = true;
        if (newStage === currentStage) return;
        
        // COMMIT MANTLE: Flush state before jumping to a specific act
        let flushedState: any = null;
        if (formRef.current?.flush) {
            setIsSavingNext(true);
            try {
                flushedState = await formRef.current.flush();
            } catch (err) {
                console.error("Flush failed during stage jump", err);
            } finally {
                setIsSavingNext(false);
            }
        }

        // VALIDATION SHIELD: Sequential Act Progression — each Act must be completed before jumping to the next Act!
        const milestones = resolveMemoryMilestones({ ...memoryData, ...(flushedState || {}) });
        if (newStage > 0) {
            const stateToValidate = {
                title: flushedState?.title || memoryData?.title,
                location: flushedState?.location || flushedState?.narratorLocationAtEvent || memoryData?.location || memoryData?.narratorLocationAtEvent,
                country: flushedState?.country || memoryData?.country,
                year: flushedState?.dateComponents?.year || flushedState?.year || memoryData?.dateComponents?.year || memoryData?.year,
                prose: flushedState?.prose || memoryData?.prose,
                description: flushedState?.description || memoryData?.description
            };
            const act1Check = validateAct1RequiredFields(stateToValidate);
            if (!act1Check.isValid && !milestones.hasWeave && !milestones.hasRecordedMedia) {
                console.warn("[ProductionDeck] Stage jump blocked: Missing required Act I fields:", act1Check.missing);
                toast.error("CATALYSTS REQUIRED", {
                    description: `Please complete required stage items: ${act1Check.missing.join(", ")}`,
                    action: {
                        label: "Take Me There ↗",
                        onClick: () => scrollToFirstMissingCatalyst(act1Check.missing)
                    },
                    duration: 7000
                });
                return;
            }
        }

        if (newStage > currentStage) {
            if (newStage >= 2 && !isActMilestoneCompleted(1, milestones) && !selectedVision?.label && !selectedTake) {
                toast.error("ACT II COMPLETION REQUIRED", {
                    description: "Please synthesise and seal your narrative weave in Act II before entering Act III: Capture.",
                    duration: 5000
                });
                return;
            }
            if (newStage >= 3 && !isActMilestoneCompleted(2, milestones) && !hasUnsavedTake) {
                toast.error("ACT III COMPLETION REQUIRED", {
                    description: "Please record a vocal or video performance take in Act III before entering Act IV: The Cut.",
                    duration: 5000
                });
                return;
            }
            if (newStage >= 4 && !isActMilestoneCompleted(3, milestones) && !milestones.hasRecordedMedia) {
                toast.error("ACT IV COMPLETION REQUIRED", {
                    description: "Please complete your Director's Cut in Act IV before entering Act V: Premiere.",
                    duration: 5000
                });
                return;
            }
        }

        if (newStage === 0) {
            setIsReviewing(false);
        }
        setStage(newStage);
    };

    const [isPublishing, setIsPublishing] = useState(false);
    const handlePublish = async () => {
        if (!memoryData?.id) return;
        
        // Final Handshake
        if (formRef.current?.flush) {
            setIsSavingNext(true);
            try {
                await formRef.current.flush();
            } catch (err) {
                console.error("Flush failed during publish", err);
            } finally {
                setIsSavingNext(false);
            }
        }

        setIsPublishing(true);
        try {
            // Generate reCAPTCHA token
            const token = await executeAction('publish');
            
            const res = await publishMemoryAction(memoryData.id, token || undefined);
            if (res.success) {
                toast.success("Success!", {
                    description: "Your memory is now live in the Cinema.",
                    icon: <Rocket className="w-4 h-4 text-green-500" />
                });
                handleUpdate({ status: 'published' });
                router.push('/cinema');
            } else {
                toast.error("Publish Failed", { description: res.message });
            }
        } catch (e) {
            toast.error("Error", { description: "An unexpected error occurred." });
        } finally {
            setIsPublishing(false);
        }
    };

    // Logic: Actual Width for the Grid
    const sidebarActualWidth = isRailRetracted ? 96 : Math.max(sidebarWidth, 96);

    return (
        <div className={`w-full h-[100dvh] max-h-[100dvh] flex flex-col relative bg-[#020617] overflow-hidden`}>
            {/* The PerspectiveWrapper handles the overall background color transition and the blurry interior swap */}
            <PerspectiveWrapper activeRoom={activeRoom} dominantType={dominantType}>
                <div className="grid grid-rows-[auto_1fr_auto] grid-cols-[minmax(0,1fr)] h-full w-full relative overflow-hidden" data-blueprint="StudioDeckGrid">
                    {/* TOP: Historical Sandbox Banner */}
                    {isDemoMode && (
                        <div className="w-full bg-gradient-to-r from-indigo-950/95 via-purple-950/95 to-indigo-950/95 border-b border-indigo-500/30 px-3 sm:px-5 py-2 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs z-30 shadow-lg backdrop-blur-md shrink-0">
                            <div className="flex items-center gap-2 text-indigo-200">
                                <span className="p-1 rounded-md bg-indigo-500/20 border border-indigo-500/40 text-indigo-300">
                                    🧪
                                </span>
                                <span className="font-semibold">
                                    Historical Sandbox Mode
                                </span>
                                <span className="text-indigo-300/70 hidden md:inline">
                                    — Changes are not saved to your personal vault.
                                </span>
                            </div>
                            <button
                                onClick={async () => {
                                    toast.info("Exited Demo Mode", { description: "Starting your personal studio story." });
                                    await handleExit();
                                    router.push('/studio');
                                }}
                                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 hover:text-white border border-indigo-500/40 hover:border-indigo-400/60 font-bold transition-all text-[11px] uppercase tracking-wider shrink-0 cursor-pointer"
                            >
                                Exit Demo &amp; Start My Story &rarr;
                            </button>
                        </div>
                    )}

                    {/* ROW 1: Stage Header & Navigation */}
                    {/* ROW 1: Stage Header & Navigation */}
                    {modality !== null && (() => {
                        const actTitle =
                            currentStage === 0 ? `${groupTitle} — ACT I: SCRIPTORIUM` :
                            currentStage === 1 ? `${groupTitle} — ACT II: THE WEAVE` :
                            currentStage === 2 ? `${groupTitle} — ACT III: CAPTURE` :
                            currentStage === 3 ? `${groupTitle} — ACT IV: THE CUT` :
                            currentStage === 4 ? `${groupTitle} — ACT V: PREMIERE` :
                            `${groupTitle} — ACT ${currentStage + 1}`;

                        const milestones = resolveMemoryMilestones(memoryData);
                        // Act I requires mandatory catalysts to be completed unless already progressed (MW-271/MW-272)
                        const isActCompleted = currentStage === 0
                            ? Boolean(isActComplete && isActMilestoneCompleted(0, milestones))
                            : isActMilestoneCompleted(currentStage, milestones);

                        const isAct5 = currentStage === 4;
                        const isMasteredReel = isAct5 && milestones.hasRecordedMedia;
                        const isPublished = isAct5 && milestones.isPublished;

                        // Truthful Status Badge Guard (MW-271): While ceremony/review is active, force '(Draft Pre-Flight)'
                        const isEffectivelyCompleted = isActCompleted && !isReviewing;

                        // Soft-coded operational posture: reserve '✈️ Pre-Flight Rehearsal' strictly for Flight Simulator mode
                        // so regular chapters never display a distracting 'Pre-Flight' pill that resembles an active toggle.
                        const badgeLabel = isPublished
                            ? '✓ Published'
                            : isMasteredReel
                            ? '🌟 Mastered'
                            : isRehearsalFlight && currentStage === 2
                            ? '🚀 First Flight: Rehearsal Soundstage'
                            : isRehearsalFlight
                            ? '✈️ Pre-Flight Rehearsal'
                            : null;

                        const badgeTooltip = isPublished
                            ? 'Published Memoir — Live in your Memory Cinema and shared heirloom reels.'
                            : isMasteredReel
                            ? 'Mastered Reel — Finalised 2.39:1 widescreen production ready for cinema playback.'
                            : isRehearsalFlight
                            ? 'Practice Sandbox — Rehearse scripting, AI weaving, and teleprompter recording without affecting your memoir vault.'
                            : '';

                        const isPositiveStatus = isPublished || isMasteredReel;

                        return (
                            <header className="w-full min-w-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 sm:px-4 sm:py-2.5 lg:px-6 border-b border-white/10 z-20 backdrop-blur-md bg-black/40 shrink-0">

                                {/* Left Cluster: Back Navigation, Act Context & Mode Posture Tag */}
                                <TooltipProvider delayDuration={200}>
                                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <button
                                            onClick={async () => {
                                                if (isDemoMode) {
                                                    toast.info("Exited Demo Mode");
                                                    await handleExit();
                                                    return;
                                                }
                                                toast.info("Securing Draft...", { duration: 1500 });
                                                await handleExit();
                                                toast.success("Draft Saved", { description: "Your progress is secure." });
                                            }}
                                            className="flex items-center gap-2 sm:gap-3 tracking-wide text-[var(--room-accent)] hover:brightness-125 transition-all p-1.5 sm:p-2 pr-2.5 sm:pr-3 rounded-xl hover:bg-white/5 group shrink-0"
                                        >
                                            <span className="text-white/80 group-hover:text-white transition-colors uppercase">&larr;</span>
                                            <span className="text-xs sm:text-sm font-headline uppercase tracking-widest text-emerald-400 font-bold truncate max-w-[160px] sm:max-w-xs md:max-w-sm">
                                                {actTitle}
                                            </span>
                                        </button>
                                      </TooltipTrigger>
                                      <TooltipContent side="bottom" className="bg-slate-900 border border-emerald-500/30 text-emerald-200 text-xs px-3 py-1.5 rounded-lg shadow-xl z-[100]">
                                        Secure draft to cloud &amp; return to saved memories
                                      </TooltipContent>
                                    </Tooltip>

                                    {/* Passive Status Metadata Tag (Recessed non-button styling + Hover Tooltip) */}
                                    {badgeLabel && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span
                                                tabIndex={0}
                                                title={badgeTooltip}
                                                data-testid="production-status-tag"
                                                className={cn(
                                                    "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-medium tracking-wide border shadow-none transition-colors whitespace-nowrap select-none cursor-default shrink-0",
                                                    isPositiveStatus
                                                        ? "bg-emerald-500/[0.06] border-emerald-500/20 text-emerald-300/80"
                                                        : "bg-white/[0.04] border-white/10 text-white/60"
                                                )}
                                            >
                                                {badgeLabel}
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent side="bottom" className="bg-slate-900 border border-white/15 text-slate-200 text-xs px-3 py-1.5 rounded-lg shadow-xl max-w-xs z-[100]">
                                            {badgeTooltip}
                                          </TooltipContent>
                                        </Tooltip>
                                    )}

                                    {/* MW-88-T2: Studio Elevation Ratchet — Cross-Surface Editing Authority Chrome */}
                                    {!isRehearsalFlight && !isDemoMode && (
                                        isFiresideFlexible ? (
                                            <>
                                                <Tooltip>
                                                  <TooltipTrigger asChild>
                                                    <span
                                                        tabIndex={0}
                                                        title="Originated on Fireside Mobile — Currently in flexible mobile-capture status."
                                                        data-testid="mobile-flexible-badge"
                                                        data-hotspot-id="HS_STUDIO_MOBILE_FLEXIBLE_BADGE"
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-medium tracking-wide bg-white/[0.04] border border-white/10 text-teal-200/75 shadow-none whitespace-nowrap select-none cursor-default shrink-0"
                                                    >
                                                        📱 Mobile Recording &bull; Flexible
                                                    </span>
                                                  </TooltipTrigger>
                                                  <TooltipContent side="bottom" className="bg-slate-900 border border-teal-500/30 text-teal-200 text-xs px-3 py-1.5 rounded-lg shadow-xl max-w-xs z-[100]">
                                                    Originated on Fireside Mobile — Currently in flexible mobile-capture status.
                                                  </TooltipContent>
                                                </Tooltip>

                                                <Tooltip>
                                                  <TooltipTrigger asChild>
                                                    <button
                                                        type="button"
                                                        title="Promote this mobile recording to a 5-Act Desktop Studio Master with AI weaving and directorial polish."
                                                        data-testid="elevate-studio-master-btn"
                                                        data-hotspot-id="HS_STUDIO_ELEVATE_MASTER_BTN"
                                                        onClick={() => {
                                                            pendingNextActRef.current = false;
                                                            setIsElevationModalOpen(true);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 xl:px-3 xl:py-1.5 rounded-xl text-[10px] sm:text-xs font-mono font-bold tracking-wide bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)] transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[32px] xl:min-h-[36px]"
                                                    >
                                                        ✨ Elevate to Studio Master &rarr;
                                                    </button>
                                                  </TooltipTrigger>
                                                  <TooltipContent side="bottom" className="bg-slate-900 border border-amber-500/30 text-amber-200 text-xs px-3 py-1.5 rounded-lg shadow-xl max-w-xs z-[100]">
                                                    Promote this mobile recording to a 5-Act Desktop Studio Master with AI weaving and directorial polish.
                                                  </TooltipContent>
                                                </Tooltip>
                                            </>
                                        ) : (
                                            <Tooltip>
                                              <TooltipTrigger asChild>
                                                <span
                                                    tabIndex={0}
                                                    title="Studio Master Mode — Authoring directly on the Desktop Soundstage with full 5-Act directorial controls and cross-device sync."
                                                    data-testid="desktop-studio-master-badge"
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-medium tracking-wide bg-white/[0.04] border border-white/10 text-white/60 shadow-none whitespace-nowrap select-none cursor-default shrink-0"
                                                >
                                                    🔒 Studio Master
                                                </span>
                                              </TooltipTrigger>
                                              <TooltipContent side="bottom" className="bg-slate-900 border border-white/15 text-slate-200 text-xs px-3 py-1.5 rounded-lg shadow-xl max-w-xs z-[100]">
                                                Studio Master Mode — Authoring directly on the Desktop Soundstage with full 5-Act directorial controls and cross-device sync.
                                              </TooltipContent>
                                            </Tooltip>
                                        )
                                    )}
                                  </div>
                                </TooltipProvider>

                                {/* Right Cluster: Hardware Privacy Shield & Studio Utilities */}
                                <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 min-w-0 ml-auto">
                                    {/* Studio Surface Switcher Pill */}
                                    <StudioSurfaceSwitcher
                                      currentSurface="soundstage"
                                      currentSceneId={memoryData?.id || memoryData?.promptId}
                                      actStage={currentStage + 1}
                                      isRecording={isRecording}
                                    />
                                    {/* Milestone MW-89: Universal Hardware Privacy Shield (OPTICS SEVERED / LIVE / INACTIVE) */}
                                    <OpticsPrivacyShield compact />
                                  {/* CLEAN READ MODE / SENSORY VIEW TOGGLE (HEADER HOTSPOT) */}
                                  <TooltipProvider delayDuration={200}>
                                      <Tooltip>
                                          <TooltipTrigger asChild>
                                              <button
                                                  data-hotspot-id="HS_HEADER_CLEAN_READ_BTN"
                                                  data-state={isCleanView ? "off" : "on"}
                                                  onClick={() => {
                                                      const nextCleanView = !isCleanView;
                                                      toggleCleanView();
                                                      toast.info(
                                                          nextCleanView 
                                                              ? "📖 Clean Read Mode Active" 
                                                              : "👁 Sensory Overlays Restored",
                                                          { 
                                                              description: nextCleanView 
                                                                  ? "Floating catalyst icons and underlines hidden for clean manuscript reading." 
                                                                  : "Sensory anchor icons and hotspots restored." 
                                                          }
                                                      );
                                                  }}
                                                  className={cn(
                                                      "flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer shadow-md shrink-0",
                                                      isCleanView 
                                                          ? "bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)] hover:bg-amber-500/30" 
                                                          : "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 hover:border-emerald-500/60"
                                                  )}
                                                  aria-label="Toggle Clean Read Mode"
                                              >
                                                  {isCleanView ? (
                                                      <>
                                                          <BookOpen className="w-4 h-4 text-amber-400" />
                                                          <span className="hidden sm:inline">Clean Read</span>
                                                      </>
                                                  ) : (
                                                      <>
                                                          <Eye className="w-4 h-4 text-emerald-400" />
                                                          <span className="hidden sm:inline">Sensory View On</span>
                                                      </>
                                                  )}
                                              </button>
                                          </TooltipTrigger>
                                          <TooltipContent side="bottom" sideOffset={8} className="bg-slate-950 border border-white/10 text-xs px-3 py-1.5 rounded-lg shadow-xl z-[100]">
                                              <p>{isCleanView ? "Clean Read Mode Active (Icons Hidden) • Click to show Sensory Overlays" : "Sensory Overlays Active (Icons Shown) • Click for Clean Read Mode"}</p>
                                          </TooltipContent>
                                      </Tooltip>
                                  </TooltipProvider>

                                 <TooltipProvider delayDuration={200}>
                                     <Tooltip>
                                         <TooltipTrigger asChild>
                                             <button
                                                 onClick={onToggleLayout}
                                                 className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-white/70 hover:text-white transition-all cursor-pointer"
                                                 aria-label="Switch Layout Mode"
                                             >
                                                 {layoutMode === 'takeover' ? <Monitor className="w-5 h-5 text-[var(--room-accent)]" /> : <Maximize className="w-5 h-5 text-[var(--room-accent)]" />}
                                             </button>
                                         </TooltipTrigger>
                                         <TooltipContent side="bottom" sideOffset={8} className="bg-slate-950 border border-[var(--room-accent)] text-[var(--room-accent)] font-medium text-xs">
                                             <p>Switch to {layoutMode === 'takeover' ? 'Side Drawer' : 'Full-Screen'} Layout</p>
                                         </TooltipContent>
                                     </Tooltip>
                                 </TooltipProvider>

                                 <TooltipProvider delayDuration={200}>
                                     <Tooltip>
                                         <TooltipTrigger asChild>
                                             <button
                                                 onClick={async () => {
                                                     if (isDemoMode) {
                                                         toast.info("Exited Demo Mode");
                                                         await handleExit();
                                                         return;
                                                     }
                                                     toast.info("Securing Draft...", { duration: 1500 });
                                                     await handleExit();
                                                     toast.success("Draft Saved", { description: "Your progress is secure." });
                                                 }}
                                                 className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-rose-500/20 hover:border-rose-500/30 text-white/70 hover:text-rose-300 transition-all cursor-pointer"
                                                 aria-label="Close Studio Deck"
                                             >
                                                 <X className="w-5 h-5 text-zinc-300 hover:text-rose-300" />
                                             </button>
                                         </TooltipTrigger>
                                         <TooltipContent side="bottom" sideOffset={8} className="bg-slate-950 border border-rose-500/40 text-rose-300 font-medium text-xs">
                                             <p>Close Studio Deck &amp; Return</p>
                                         </TooltipContent>
                                     </Tooltip>
                                 </TooltipProvider>
                             </div>
                        </header>
                    );
                })()}

                    {/* ROW 2: Stage Canvas & Production Rail (Sole Scroll Domain) */}
                    <main
                        className={cn(
                            "min-h-0 min-w-0 w-full flex-1 grid relative overflow-hidden h-full",
                            !isDragging && "transition-[grid-template-columns] duration-500 ease-in-out"
                        )}
                        style={{
                            gridTemplateColumns: `${sidebarActualWidth}px 6px minmax(0, 1fr)`,
                            cursor: isDragging ? 'col-resize' : 'default'
                        }}
                    >
                        {/* THE PRODUCTION RAIL: THE SIDEBAR SPINE */}
                        <ProductionRail
                            data-blueprint="ProductionRail"
                            currentStage={currentStage}
                            onStageChange={handleStageJump}
                            isRetracted={isRailRetracted}
                            onToggleRetract={() => {
                                const newState = !isRailRetracted;
                                setIsRailRetracted(newState);
                                // If unretracting and width is too small, jump to a healthy default
                                if (!newState && sidebarWidth < 220) {
                                    setSidebarWidth(320);
                                }
                            }}
                            modality={modality}
                            customWidth={sidebarActualWidth}
                            wordCount={wordCount}
                            mentorActive={mentorModeActive}
                            onToggleMentor={toggleMentor}
                            memory={memoryData}
                            isAct1LiveValid={act1LiveValidity !== null ? act1LiveValidity.isValid : isActComplete}
                        />

                        {/* DIRECTOR'S DRAG: THE RESIZABLE DIVIDER */}
                        {modality !== null && (
                            <ResizableDivider
                                onDragStart={handleDragStart}
                                onDoubleClick={handleSnapGoldenRatio}
                                isDragging={isDragging}
                                isSnapActive={isSnapActive}
                            />
                        )}

                        {/* THE STAGE: CONTENT AREA WITH BLACK OUT GUARD */}
                         <div className={cn(
                             "relative flex-1 min-w-0 min-h-0 h-full overflow-hidden flex flex-col transition-all duration-1000 ease-in-out bg-gradient-to-b from-slate-900 via-[#030303] to-black",
                             modality === null && (hoveredInstrument ? "blur-md brightness-50" : "blur-xl brightness-50 pointer-events-none")
                         )} data-blueprint="StageArea">
                               {currentStage === 2 && !lobbyConfirmed && !hasUnsavedTake && !memoryData?.videoUrl && !isRehearsalFlight ? (
                                   <StudioLobby
                                       isFlightSimulator={isRehearsalFlight}
                                       onConfirm={() => {
                                           setLobbyConfirmed(true);
                                           setActiveRoom('solo');
                                       }}
                                   />
                               ) : (
                                  renderRoom()
                              )}

                            {/* HUD Watermark Label - Bottom Left */}
                            {modality !== null && (
                                <div className="absolute bottom-4 left-6 select-none z-10 group cursor-help">
                                    <div className="flex items-center gap-3 border-l border-white/10 pl-4 py-1 transition-all duration-500 group-hover:border-[var(--room-accent)] group-hover:pl-6 bg-black/0 group-hover:bg-black/20 rounded-r-lg">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--room-accent)] animate-pulse shadow-[0_0_8px_var(--room-accent)] group-hover:scale-125 transition-transform" />
                                        <span className="font-mono text-[10px] tracking-[0.4em] text-white/20 group-hover:text-white/80 uppercase whitespace-nowrap transition-colors">
                                            Studio // Deck // MOD-10
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </main>

                    {/* ROW 3: Pinned Production Control Bar Dock */}
                    {currentStage >= 0 && (
                        <footer className={cn(
                            "w-full min-w-0 z-20 shrink-0 border-t border-white/10 bg-slate-950/95 backdrop-blur-2xl py-2 px-2 sm:px-4 lg:px-6 flex items-center justify-center transition-all duration-500",
                            isDirectorOpen && "opacity-20 blur-sm pointer-events-none"
                        )}>
                            <ProductionControlBar
                                currentStage={currentStage}
                                isComplete={isActComplete}
                                isLowClarity={isLowClarity}
                                missingRequirements={missingRequirements}
                                onNext={handleNextAct}
                                onPrev={handlePrevAct}
                                onRetake={() => setStage(2)}
                                onPublish={handlePublish}
                                charge={currentStage === 0 ? hotClarity : totalCharge}
                                wordCount={wordCount}
                                isDocked={true}
                                mentorActive={mentorModeActive}
                                isSaving={isSavingNext}
                                isProductionLocked={!!isProductionLocked}
                                isTheaterOpen={isTheaterActive}
                                activeRoom={activeRoom}
                                onSelectRoom={() => {
                                  setLobbyConfirmed(true);
                                  setActiveRoom('solo');
                                }}
                                onOpenWirelessCamera={handleOpenWirelessCamera}
                                isLobbyConfirmed={isRehearsalFlight || Boolean(memoryData?.videoUrl) ? true : lobbyConfirmed}
                                hasExistingVideo={Boolean(memoryData?.videoUrl)}
                            />
                        </footer>
                    )}
                 </div>
            </PerspectiveWrapper>

            {/* Global Overlays */}
            <StudioBlueprint />
            <ProductionPreFlight
                isOpen={showPreFlight}
                onClose={() => setShowPreFlight(false)}
                onConfirm={handleNextAct}
                charge={totalCharge}
                anchors={anchors}
                dominantType={dominantType}
                storyData={{
                    title: memoryData?.title || '',
                    hook: memoryData?.description || ''
                }}
            />

            {/* STUDIO MENTOR OVERLAY (LIFELINE) */}
            <MentorGuide 
                active={isOverlayOpen && !isProductionLocked}
                onClose={closeOverlay}
                whisper={getWhisper(currentStage)}
                onApplySeed={(seed) => {
                    if (isProductionLocked) {
                        toast.error("Scriptorium Draft Sealed", {
                            description: "Release Draft Lock to edit monologue prose."
                        });
                        closeOverlay();
                        return;
                    }
                    handleUpdate((prev: any) => ({ ...prev, description: (prev.description || '') + (prev.description ? '\n\n' : '') + seed }));
                    closeOverlay();
                    toast.success("Inspiration Seed Sown", {
                        description: "The Mentor has added a sensory anchor to your hook."
                    });
                }}
            />

            {/* MODALITY SELECTION: STUDIO ENTRANCE */}
            <AnimatePresence>
                {modality === null && !searchParams.get('modality') && (
                    <InstrumentSelection
                        onSelect={(selectedModality) => {
                            setModality(selectedModality);
                            handleUpdate({ modality: selectedModality });
                        }}
                        onHoverChange={setHoveredInstrument}
                    />
                )}
            </AnimatePresence>

            {/* DIRECTOR'S BRIEFING ONBOARDING */}
            <OnboardingOverlay 
                isOpen={showOnboarding}
                onClose={handleOnboardingClose}
            />

            <DirectorialUpsellDialog 
                isOpen={isUpsellOpen}
                onClose={() => setIsUpsellOpen(false)}
                requiredFeature={upsellFeature}
            />

            {/* STUDIO ELEVATION RATCHET CONFIRMATION MODAL (MW-88-T2) */}
            <AnimatePresence>
                {isElevationModalOpen && (
                    <div
                        data-testid="studio-elevation-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="studio-elevation-modal-title"
                        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 12 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="w-full max-w-lg rounded-3xl bg-[#121214] border border-amber-500/40 p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.85)] text-left"
                        >
                            <div className="flex items-start justify-between gap-4 mb-4">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-mono font-bold">
                                    <span>🔒 One-Way Studio Elevation</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        pendingNextActRef.current = false;
                                        pendingElevationUpdateRef.current = null;
                                        setIsElevationModalOpen(false);
                                    }}
                                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-stone-400 hover:text-white transition-colors cursor-pointer"
                                    aria-label="Close elevation confirmation modal"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <h3
                                id="studio-elevation-modal-title"
                                className="text-xl sm:text-2xl font-serif text-white mb-3"
                            >
                                Elevate to Studio Master
                            </h3>

                            <p className="text-sm text-stone-300 leading-relaxed mb-4">
                                Elevating this Mobile Fireside recording promotes it to a permanent{' '}
                                <span className="text-amber-300 font-semibold">Studio Master</span> on the Desktop Soundstage.
                                Once elevated, your master reel is synchronised across all devices, and primary retakes are locked on mobile so your theatrical cut and Scriptorium prose are never accidentally overwritten.
                            </p>

                            <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/25 text-xs text-teal-200 leading-relaxed mb-6">
                                ✨ <strong className="font-semibold">Universal Playback &amp; Archival Notes Preserved:</strong> You can still watch your theatrical reel and attach new archival footnotes or heirloom photos from your phone at any time.
                            </div>

                            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
                                <button
                                    type="button"
                                    data-testid="cancel-elevate-studio-master-btn"
                                    onClick={() => {
                                        pendingNextActRef.current = false;
                                        pendingElevationUpdateRef.current = null;
                                        setIsElevationModalOpen(false);
                                    }}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-stone-300 hover:text-white text-xs font-mono font-semibold uppercase tracking-wider transition-all cursor-pointer"
                                >
                                    Keep Mobile Flexible
                                </button>
                                <button
                                    type="button"
                                    data-testid="confirm-elevate-studio-master-btn"
                                    data-hotspot-id="HS_STUDIO_CONFIRM_ELEVATE_BTN"
                                    onClick={handleConfirmStudioElevation}
                                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-stone-950 text-xs font-mono font-bold uppercase tracking-wider shadow-lg shadow-amber-500/25 transition-all cursor-pointer"
                                >
                                    ✨ Confirm &amp; Elevate to Studio Master
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
});

ProductionDeck.displayName = 'ProductionDeck';

export default ProductionDeck;

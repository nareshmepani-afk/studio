import React, { useState, useEffect, useRef, useCallback, useMemo, useImperativeHandle } from 'react';
import { Scriptorium } from './Scriptorium/Scriptorium';
import { SentenceWrapper } from './Scriptorium/SentenceWrapper';
import { ScriptBlock } from '@/types';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { 
  PenTool, Mic, Sparkles, MapPin, Calendar, Tag, ArrowRight, ArrowLeft, 
  Save, Rocket, AlertCircle, Loader2, Edit3, ChevronRight, ChevronDown, Maximize2, 
  Trash2, Plus, Minus, Info, Layout, Layers, Wand2, Music, Wind, Coffee, Zap,
  FileText, ImageIcon, Video, Share2, MoreHorizontal, Square, History, UserCircle,
  RotateCcw, Lock, Eye, Film, Headphones, Play, Pause, Volume2, CheckCircle2, Clock
} from 'lucide-react';
import { Memory, SensoryPromptTemplate, ActionResponse, CatalystType, StructuredScript } from '@/types';
import { useDictionary } from '@/hooks/use-dictionary';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { CinemaPoster } from '@/components/memory/CinemaPoster';
import { analyzeSentiment, PulseState } from '@/utils/sentimentScore';
import { polishDescription, expandWithAI, getAtmosphericPolish } from '@/actions/aiWeaver';
import { publishMemoryAction, unpublishMemoryAction } from '@/actions/memoryActions';
import { useStudioState as useGlobalStudioState } from '@/hooks/studio/useStudioState';
import { useStudioState } from '@/hooks/useStudioState';
import { DirectorNoteDrawer } from './DirectorNoteDrawer';
import { ArchitectDrawer } from './ArchitectDrawer';
import { cn } from '@/lib/utils';
import { useDirectorInk, getAnchorAtCaret, filterDominantSensoryAnchors } from '@/hooks/studio/useDirectorInk';
import { useProductionCharge } from '@/hooks/studio/useProductionCharge';
import { usePrimaryFocus } from '@/hooks/studio/usePrimaryFocus';
import { MentorshipHotspot } from './MentorshipHotspot';
import { useMemoryPersistence } from '@/hooks/studio/useMemoryPersistence';
import { resolveSceneFromPromptId, getSceneById, MASTER_STORY_STRUCTURE } from '@/lib/curriculum/masterStoryStructure';
import { teardownActiveMediaStreams } from '@/utils/mediaTeardown';
import { FilofaxDesktopSpine } from '@/components/navigation/folio/FilofaxDesktopSpine';
import type { FolioSceneToken } from '@/components/navigation/folio/folioTokens';
import type { ScriptSyncMessage } from '@/components/studio/shared/NarrativeScriptInput';
import { ScribesMargin } from '@/components/studio/shared/ScribesMargin';
import { useScriptCadence, type ScribeSuggestion } from '@/hooks/studio/useScriptCadence';
import { splitSentenceAtHinge, clearCadenceMarkers } from '@/utils/scriptFormatter';
import { stripHtmlWrapper } from '@/types/curriculum';
import { 
  SelectionDeck, 
  SynthesizingOverlay, 
  ScriptLightBox 
} from './Scriptorium/Ceremony/SelectionDeck';
import { stripScreenplayCues } from '@/lib/sanitizer';
import { ArchiveDrawer } from './ArchiveDrawer';
import { ResetDraftModal } from '@/components/modals/ResetDraftModal';
import { isDraftResetAllowed, executeDraftReset } from '@/lib/draftReset';
import { ScopeToggleGroup } from './ScopeToggleGroup';
import { TimeframeScope } from '@/types';
import { mockPromptGroups } from '@/lib/mockData';
import { validateAct1RequiredFields } from '@/lib/curriculum/actValidation';

const SEED_CATALOG: Record<string, string[]> = {
  'p1': [
    "The kitchen was always thick with the aroma of my mother's cooking...",
    "We sat at the dinner table, the air filled with the familiar sounds of our language...",
    "The wooden floorboards creaked underfoot as I walked into the old family house...",
    "Sunlight streamed through the window, catching the dancing dust motes...",
    "The cold winter wind rattled the glass, but inside the hearth burned bright..."
  ],
  'p2': [
    "The smell of the living room was a mixture of old carpet and wood polish...",
    "Outside the window, I could always hear the distant sounds of the neighborhood...",
    "The front door handle felt cold and familiar, marking the boundary of my world..."
  ],
  'p3': [
    "The scent of old schoolbooks always brings back the feeling of...",
    "In the distance, the sounds of the playground echoed like...",
    "I still remember the texture of my favorite toy, a comfort in the quiet moments..."
  ],
  'generic': [
    "The first thing I remember about this moment was the lighting...",
    "I can still hear the ambient hum of the background...",
    "There was a specific texture to the air that day..."
  ]
};

import { MONTHS, formatMonthShort } from '@/utils/dateFormatter';
export { formatMonthShort };
const DAYS = Array.from({ length: 31 }, (_, i) => (i + 1).toString());
const YEARS = Array.from({ length: 150 }, (_, i) => (2026 - i).toString());

export const ACT_TITLES = [
  "Act I: The Inciting Memory",
  "Act II: The Weave",
  "Act III: Capture",
  "Act IV: The Cut",
  "Act V: Premiere"
];


interface MemoryFormProps {
  data: Partial<Memory>;
   update: (data: Partial<Memory> | ((prev: Partial<Memory>) => Partial<Memory>)) => void;
  productionStage?: number;
  setProductionStage?: (stage: number) => void;
  modality?: 'pen' | 'voice' | null;
  setModality?: (val: 'pen' | 'voice' | null) => void;
  forceAct?: string;
  onWordCountChange?: (count: number) => void;
  mentorActive?: boolean;
  onToggleMentor?: (manual?: boolean) => void;
  onClarityChange?: (clarity: number) => void;
  highlightClarity?: boolean;
  onboardingJustClosed?: boolean;
  isUntouched?: boolean;
  onActivity?: () => void;
  onNext?: () => void;
  onSavingChange?: (isSaving: boolean) => void;
  onValidityChange?: (isValid: boolean, missing: string[]) => void;
}

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { MemoryCoordinatesBar } from './MemoryCoordinatesBar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const RequiredIndicator = () => (
  <span className="ml-2 text-[9px] font-black text-rose-500/60 uppercase tracking-[0.2em]">
    * Required
  </span>
);

const StudioSelect = ({ 
  value, 
  onChange, 
  items, 
  placeholder = "-",
  disabled = false
}: { 
  value: string, 
  onChange: (v: string) => void, 
  items: { value: string, label: string }[], 
  placeholder?: string,
  disabled?: boolean
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastFocusedRef = useRef<string | null>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const selectedItem = items.find(i => 
    i.value === value || 
    i.label.toLowerCase() === value?.toLowerCase() ||
    (typeof value === 'string' && value.length >= 3 && i.label.toLowerCase() === value.substring(0, 3).toLowerCase())
  );

  return (
    <div className="relative" ref={containerRef}>
      <button 
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "flex items-center gap-2 text-[13px] font-black uppercase tracking-[0.3em] text-white hover:text-emerald-400 transition-all focus:outline-none min-w-[32px] justify-start",
          disabled && "opacity-40 cursor-not-allowed pointer-events-none"
        )}
      >
        <span className={cn(value === 'none' && "text-white/20")}>
          {selectedItem ? selectedItem.label : placeholder}
        </span>
        <ChevronDown className={cn("w-3 h-3 text-white/20 transition-transform duration-300", isOpen && "rotate-180 text-emerald-400")} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="absolute top-full left-0 mt-3 z-[100] min-w-[120px] max-h-64 overflow-y-auto bg-slate-950/90 backdrop-blur-2xl border border-white/10 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] ring-1 ring-white/5 custom-scrollbar"
          >
            <div className="p-1.5 space-y-0.5">
              <button
                type="button"
                onClick={() => { onChange('none'); setIsOpen(false); }}
                className="w-full text-left px-3 py-2 text-[10px] font-black uppercase tracking-widest text-white/30 hover:bg-white/5 hover:text-white/60 rounded-lg transition-all"
              >
                {placeholder}
              </button>
              {items.map(item => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => { onChange(item.value); setIsOpen(false); }}
                  className={cn(
                    "w-full text-left px-3 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all flex items-center justify-between group",
                    value === item.value 
                      ? "text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 shadow-[inset_0_0_10px_rgba(16,185,129,0.1)]" 
                      : "text-white/50 hover:bg-white/5 hover:text-white"
                  )}
                >
                  {item.label}
                  {value === item.value && (
                    <motion.div 
                      layoutId="active-dot"
                      className="w-1 h-1 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]" 
                    />
                  )}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export function resolveMemoryLocation(data?: Partial<Memory> | null): string {
  if (!data) return '';
  if (typeof data.location === 'string' && data.location.trim().length > 0) {
    return data.location;
  }
  if (typeof data.narratorLocationAtEvent === 'string' && data.narratorLocationAtEvent.trim().length > 0) {
    return data.narratorLocationAtEvent;
  }
  return data.location ?? data.narratorLocationAtEvent ?? '';
}

export const MemoryForm = React.forwardRef<any, MemoryFormProps>(({ 
  data, 
  update, 
  modality: propModality, 
  setModality: propSetModality, 
  onWordCountChange,
  productionStage = 0,
  setProductionStage,
  forceAct,
  mentorActive,
  onToggleMentor,
  onClarityChange,
  highlightClarity,
  onboardingJustClosed,
  isUntouched,
  onActivity,
  onNext,
  onSavingChange,
  onValidityChange
}, ref) => {
  const [showUnlockConfirm, setShowUnlockConfirm] = useState(false);
  // Prose snapshot taken at unlock time — used to detect if user made changes before re-locking.
  // If prose hasn't changed, re-lock silently without AI re-generation.
  const unlockedAtProseSnapshot = useRef<string | null>(null);

  const router = useRouter();
  // Lifted state management: use props if provided, otherwise local state

  const [internalModality, setInternalModality] = useState<'pen' | 'voice' | null>(data?.modality || null);
  const modality = propModality !== undefined ? propModality : internalModality;
  const setModality = propSetModality || setInternalModality;

  // THE INVISIBLE GUIDE: Focus the primary input for Act I
  // We use a callback ref to handle asynchronous mounting during transitions.
  const storyHookFocusRef = usePrimaryFocus(productionStage === 0 && modality !== null, 300, modality);
  const storyHookRef = useRef<HTMLTextAreaElement | null>(null);
  const lastPolishedRef = useRef<string>(data?.description || '');
  
  const setStoryHookRef = useCallback((node: HTMLTextAreaElement | null) => {
    storyHookRef.current = node;
    storyHookFocusRef(node);
  }, [storyHookFocusRef]);

  // Desktop Spoken Memory Parity Resolver (AUDIT-MW-147)
  const spokenAudioTake = useMemo(() => {
    if (!data) return null;
    // CRITICAL: If scene already has video (videoUrl or video take), it is a video master reel.
    // Suppress the audio-only banner so video scenes never show "Upgrade to Video Recording".
    const hasVideoTake = Array.isArray(data.takes) && data.takes.some((t: any) => t.mediaMode === 'video' || Boolean(t.videoUrl));
    if (Boolean(data.videoUrl) || hasVideoTake) {
      return null;
    }

    if (Array.isArray(data.takes) && data.takes.length > 0) {
      const preferred = data.takes.find((t: any) => t.mediaMode === 'audio' && t.isPreferred);
      if (preferred) return preferred;
      const anyAudio = data.takes.find((t: any) => t.mediaMode === 'audio');
      if (anyAudio) return anyAudio;
      return null;
    }
    if (data.audioUrl) {
      return {
        id: 'spoken_audio_root',
        mediaUrl: data.audioUrl,
        mediaMode: 'audio',
        durationSeconds: (data as any).duration || 0,
        createdAt: data.createdAt,
      };
    }
    return null;
  }, [data]);

  const [isPlayingSpokenReel, setIsPlayingSpokenReel] = useState(false);
  const spokenAudioRef = useRef<HTMLAudioElement | null>(null);
  const toggleSpokenPlayback = useCallback(() => {
    if (!spokenAudioRef.current) return;
    if (isPlayingSpokenReel) {
      spokenAudioRef.current.pause();
      setIsPlayingSpokenReel(false);
    } else {
      spokenAudioRef.current.play().then(() => {
        setIsPlayingSpokenReel(true);
      }).catch((err) => {
        console.warn('[MemoryForm] Spoken reel play failed:', err);
        setIsPlayingSpokenReel(false);
      });
    }
  }, [isPlayingSpokenReel]);

  // ONBOARDING: Focus Handshake
  useEffect(() => {
    if (highlightClarity && storyHookRef.current) {
      // 50ms buffer to ensure overlay is gone and browser is ready
      const timer = setTimeout(() => {
        storyHookRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [highlightClarity]);

  // ONBOARDING: Narrative Seed Injection Handshake
  useEffect(() => {
    if (onboardingJustClosed) {
      const promptId = data?.promptId || 'generic';
      const seeds = SEED_CATALOG[promptId] || SEED_CATALOG['generic'];
      
      // Inject the seeds into the Script Supervisor HUD
      setAtmosphericSuggestions(seeds);
      
      toast("Director's Seeds Injected", {
        description: "The Script Supervisor has prepared some atmospheric takes.",
        icon: <History className="w-4 h-4 text-emerald-400" />
      });
    }
  }, [onboardingJustClosed, data?.promptId]);
  const [title, setTitle] = useState(data?.title || '');
  const [description, setDescription] = useState(data?.description || '');

  const currentPrompt = React.useMemo(() => {
    if (!data?.promptId) return null;
    for (const g of mockPromptGroups) {
      const p = g.prompts.find(p => p.id === data.promptId);
      if (p) return p;
    }
    return null;
  }, [data?.promptId]);
  const [location, setLocation] = useState(() => resolveMemoryLocation(data));
  const [country, setCountry] = useState(data?.country && data.country !== 'none' ? data.country : '');
  const [tags, setTags] = useState<string[]>(data?.tags || []);
  const [day, setDay] = useState(data?.dateComponents?.day ? String(data.dateComponents.day) : 'none');
  const [month, setMonth] = useState(data?.dateComponents?.month ? String(data.dateComponents.month) : 'none');
  const [year, setYear] = useState(data?.dateComponents?.year ? String(data.dateComponents.year) : (data?.year ? String(data.year) : 'none'));
  const [timeframeScope, setTimeframeScopeLocal] = useState<TimeframeScope>(data?.timeframeScope || 'Year');
  const [durationQuantity, setDurationQuantityLocal] = useState<number>(data?.durationQuantity || 1);
  const [durationUnit, setDurationUnitLocal] = useState<'days' | 'months' | 'years'>(data?.durationUnit || 'years');
  const [narratorAgeAtTime, setNarratorAgeAtTimeLocal] = useState<number>(() => {
    const val = data?.narratorAgeAtTime !== undefined ? data.narratorAgeAtTime : (data?.age !== undefined ? data.age : 0);
    console.log("[MemoryForm] Initializing narratorAgeAtTimeLocal:", val, "for data.id:", data?.id);
    return val;
  });
  const [prose, setProse] = useState(data?.prose || '');
  const [previousDraftState, setPreviousDraftState] = useState<string>(() => {
    return (data as any)?.previousDraftState || 
      ((data as any)?.productionTakes && (data as any).productionTakes.length > 0
        ? (typeof (data as any).productionTakes[0] === 'string'
            ? (data as any).productionTakes[0]
            : (data as any).productionTakes[0]?.prose || (data as any).productionTakes[0]?.text)
        : '');
  });
  const [isDictating, setIsDictating] = useState(false);
  const [isPolishingDesc, setIsPolishingDesc] = useState(false);
  const [activeWhisper, setActiveWhisper] = useState<any>(null);

  const handleCaretUpdate = useCallback((e: any) => {
    const index = e.target.selectionStart;
    const anchor = getAnchorAtCaret(description, index);
    setActiveWhisper(anchor);
  }, [description]);
  const [appliedCatalysts, setAppliedCatalysts] = useState<CatalystType[]>([]);
  const [lastAppliedType, setLastAppliedType] = useState<CatalystType | null>(null);
  
  const { 
    actions: { 
      setIsDirectorOpen, 
      setTimeframeScope: setGlobalTimeframeScope,
      setDurationQuantity: setGlobalDurationQuantity,
      setDurationUnit: setGlobalDurationUnit,
      setNarratorAgeAtTime: setGlobalNarratorAgeAtTime,
      ...globalActions 
    }, 
    activeDrawer, 
    pendingAnchor, 
    draggingCatalyst,
    isReviewing,
    reviewDrafts,
    isGeneratingDrafts,
    synthesisError,
    selectedVision,
    polishedOriginalHook,
    isDirectorOpen,
    mentorContext,
    isCleanView
  } = useGlobalStudioState();

  const isCleanMode = productionStage === 0 && !isReviewing;

  const [selectedDraftForPreview, setSelectedDraftForPreview] = useState<any>(null);

  const [isPublishing, setIsPublishing] = useState(false);
  const [isUnpublishing, setIsUnpublishing] = useState(false);
  const [prevDescription, setPrevDescription] = useState<string | null>(null);
  const [lastFocusedField, setLastFocusedField] = useState<'title' | 'description' | 'script' | 'metadata' | 'location' | null>(null);
  const lastSyncedDescription = useRef(data?.description || '');
  const lastSyncedProse = useRef(data?.prose || '');

  // ARCH-MW-136: Bidirectional Cross-Surface Script Sync Bridge
  const desktopInstanceIdRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `desk_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`
  );
  const desktopChannelRef = useRef<BroadcastChannel | null>(null);

  const canonicalSceneId = useMemo(() => {
    const rawId = (data as any)?.sceneId || data?.promptId || data?.id || 'part-1-scene-1';
    const resolvedScene = resolveSceneFromPromptId(rawId);
    return resolvedScene?.id || (data as any)?.sceneId || rawId;
  }, [data?.id, data?.promptId, (data as any)?.sceneId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window) || !canonicalSceneId) {
      return;
    }

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('mw_script_sync');
      desktopChannelRef.current = channel;

      channel.onmessage = (event: MessageEvent<ScriptSyncMessage>) => {
        const msg = event.data;
        if (!msg || msg.sourceInstanceId === desktopInstanceIdRef.current) return;

        // Check if message targets the same canonical scene
        const msgCanonical = resolveSceneFromPromptId(msg.sceneId)?.id || msg.sceneId;
        const isSceneMatch =
          msgCanonical === canonicalSceneId ||
          msg.sceneId === data?.id ||
          Boolean(msg.docId && msg.docId === data?.id);
        if (!isSceneMatch) return;

        // Origin Tagging Caret Shield:
        // Only protect typing caret if actively focused in this document's Story Hook and not an explicit cross-surface save
        const isActivelyTypingHere =
          lastFocusedField === 'description' &&
          !msg.isExplicitSave &&
          typeof document !== 'undefined' &&
          Boolean(storyHookRef.current && document.activeElement === storyHookRef.current);
        if (isActivelyTypingHere) return;

        const cleanIncoming = stripHtmlWrapper(msg.prose) || msg.prose;
        if (cleanIncoming !== description) {
          setDescription(cleanIncoming);
          setProse(cleanIncoming);
          lastSyncedDescription.current = cleanIncoming;
          lastSyncedProse.current = cleanIncoming;
          setScriptBlocks((prev) => {
            if (prev.length > 0) {
              const updated = [...prev];
              updated[0] = { ...updated[0], text: cleanIncoming };
              return updated;
            }
            return [{ id: 'story-hook', text: cleanIncoming, type: 'hook', catalysts: [] }];
          });
        }
        if (false) {
        if (msgCanonical !== canonicalSceneId) return;

        // Origin Tagging Caret Shield:
        // If actively focused on Desktop's Story Hook, protect typing caret!
        if (lastFocusedField === 'description') return;

        if (msg.prose !== description) {
          setDescription(msg.prose);
          setProse(msg.prose);
          lastSyncedDescription.current = msg.prose;
          setScriptBlocks((prev) => {
            if (prev.length > 0) {
              const updated = [...prev];
              updated[0] = { ...updated[0], text: msg.prose };
              return updated;
            }
            return [{ id: 'story-hook', text: msg.prose, type: 'hook', catalysts: [] }];
          });
        }
        }
        if (false) {
          setScriptBlocks(() => {
            return [{ id: 'story-hook', text: msg.prose, type: 'hook', catalysts: [] }];
          });
        }
      };
    } catch {}

    return () => {
      try { channel?.close(); } catch {}
      desktopChannelRef.current = null;
    };
  }, [canonicalSceneId, lastFocusedField, description, data?.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || !canonicalSceneId) return;
    const onCustomSync = (e: Event) => {
      const msg = (e as CustomEvent<ScriptSyncMessage>).detail;
      if (!msg || msg.sourceInstanceId === desktopInstanceIdRef.current) return;
      const msgCanonical = resolveSceneFromPromptId(msg.sceneId)?.id || msg.sceneId;
      const isSceneMatch =
        msgCanonical === canonicalSceneId ||
        msg.sceneId === data?.id ||
        Boolean(msg.docId && msg.docId === data?.id);
      if (!isSceneMatch) return;
      const isActivelyTypingHere =
        lastFocusedField === 'description' &&
        !msg.isExplicitSave &&
        typeof document !== 'undefined' &&
        Boolean(storyHookRef.current && document.activeElement === storyHookRef.current);
      if (isActivelyTypingHere) return;
      const cleanIncoming = stripHtmlWrapper(msg.prose) || msg.prose;
      if (cleanIncoming !== description) {
        setDescription(cleanIncoming);
        setProse(cleanIncoming);
        lastSyncedDescription.current = cleanIncoming;
        lastSyncedProse.current = cleanIncoming;
        setScriptBlocks((prev) => {
          if (prev.length > 0) {
            const updated = [...prev];
            updated[0] = { ...updated[0], text: cleanIncoming };
            return updated;
          }
          return [{ id: 'story-hook', text: cleanIncoming, type: 'hook', catalysts: [] }];
        });
      }
    };
    window.addEventListener('mw:script-sync', onCustomSync);
    return () => window.removeEventListener('mw:script-sync', onCustomSync);
  }, [canonicalSceneId, lastFocusedField, description, data?.id]);

  const broadcastDesktopScript = useCallback((text: string) => {
    if (!desktopChannelRef.current || !canonicalSceneId) return;
    try {
      desktopChannelRef.current.postMessage({
        sceneId: canonicalSceneId,
        prose: text,
        sourceInstanceId: desktopInstanceIdRef.current,
        timestamp: Date.now(),
      });
    } catch {}
  }, [canonicalSceneId]);

  const folioScenes: FolioSceneToken[] = useMemo(() => {
    let globalIndex = 0;
    return MASTER_STORY_STRUCTURE.flatMap((part) =>
      part.scenes.map((scene) => {
        const isCurrent = canonicalSceneId === scene.id;
        const token: FolioSceneToken = {
          id: scene.id,
          index: globalIndex++,
          sceneNumber: scene.sceneNumber,
          title: scene.title,
          partNumber: part.partNumber,
          partTitle: part.title,
          hasCompletedReel: isCurrent ? Boolean((data as any)?.takes?.length) : false,
          hasDraftProse: isCurrent ? Boolean(description || (data as any)?.prose) : false,
          takesCount: isCurrent ? ((data as any)?.takes?.length ?? 0) : 0,
        };
        return token;
      })
    );
  }, [canonicalSceneId, data, description]);

  const [isFolioCollapsed, setIsFolioCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('mw_folio_spine_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleFolioCollapse = useCallback(() => {
    setIsFolioCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('mw_folio_spine_collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);

  const [scriptBlocks, setScriptBlocks] = useState<ScriptBlock[]>(data?.scriptBlocks || []);
  
  // Poster State
  const [usePoster, setUsePoster] = useState(data?.usePoster ?? true);
  const [posterStyle, setPosterStyle] = useState(data?.posterStyle || 'cinematic');
  const [chapterTitle, setChapterTitle] = useState(data?.chapterTitle || '');
  const [director, setDirector] = useState(data?.credits?.director || '');
  const [producer, setProducer] = useState(data?.credits?.producer || '');
  const [starring, setStarring] = useState(data?.credits?.starring || '');
  const [billingLine, setBillingLine] = useState(data?.credits?.billingLine || 'A Chronicle Cinema Production');
  const [posterImageUrl, setPosterImageUrl] = useState(data?.posterImageUrl || '');
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);

  // Sensory State
  const [sensoryValues, setSensoryValues] = useState<Record<string, string>>(data?.sensory || {});
  const [isExpanding, setIsExpanding] = useState(false);
  const [expansionError, setExpansionError] = useState<string | null>(null);
  
  // UI States
  const [isGuideFullyClosed, setIsGuideFullyClosed] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [atmosphericSuggestions, setAtmosphericSuggestions] = useState<string[]>(data?.atmosphericSuggestions || []);
  const [isFetchingSuggestions, setIsFetchingSuggestions] = useState(false);
  const [isSaturated, setIsSaturated] = useState(false);
  const [aiTakes, setAiTakes] = useState<{ poetic?: string, direct?: string, nostalgic?: string, master?: string } | null>(null);
  const [structuredScript, setStructuredScript] = useState<StructuredScript | undefined>(data?.structuredScript || undefined);
  const [originalHook, setOriginalHook] = useState<string>(data?.originalHook || '');
  const [scriptHistory, setScriptHistory] = useState<any[]>(data?.scriptHistory || []);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isReviewingSensory, setIsReviewingSensory] = useState(false);
  const [showOriginalSparkModal, setShowOriginalSparkModal] = useState(false);
  const [showResetDraftModal, setShowResetDraftModal] = useState(false);
  const [isResettingDraft, setIsResettingDraft] = useState(false);
  const { isProductionLocked: globalLocked, actions: { setIsProductionLocked: setGlobalLocked } } = useGlobalStudioState();
  
  // Local sync for persistence
  const isProductionLocked = data?.isProductionLocked !== false && (data?.isProductionLocked || globalLocked || (data?.productionStage || 0) >= 1);
  const resetEligibility = isDraftResetAllowed(data, isProductionLocked);
  const isResetDisabled = !resetEligibility.allowed;
  const activeVisionVal = data?.activeVision || data?.activeVisionLabel || selectedVision?.type || selectedVision?.label;
  const isSensory = !!activeVisionVal && ['poetic', 'direct', 'nostalgic', 'master', 'sensory', 'cinematic', 'original', 'The Poetic Weave', 'The Direct Weave', 'The Generational Weave', 'The Atmospheric Weave', 'The Flow', 'The Memory Weave'].includes(activeVisionVal);

  // Initialize Persistence

  const { flush, isSaving: isCloudSaving, cancelAutosave } = useMemoryPersistence({
    data,
    update,
    title,
    description,
    location,
    country,
    tags,
    day,
    month,
    year,
    sensoryValues,
    scriptBlocks,
    chapterTitle,
    usePoster,
    posterStyle,
    posterImageUrl,
    director,
    producer,
    starring,
    billingLine,
    aiTakes,
    structuredScript,
    originalHook,
    scriptHistory,
    isProductionLocked,
    setDescription,
    isGeneratingDrafts,
    productionStage,
    prose,
    timeframeScope,
    durationQuantity,
    durationUnit,
    narratorAgeAtTime,
    modality,
    activeVision: data?.activeVision || selectedVision?.type || undefined,
    activeVisionLabel: data?.activeVisionLabel || selectedVision?.label || undefined,
    productionTakes: data?.productionTakes,
    isReviewing
  });

  // Sync Saving State to Parent
  useEffect(() => {
    onSavingChange?.(isCloudSaving);
  }, [isCloudSaving, onSavingChange]);

  const scriptoriumRef = useRef<any>(null);

  // SPEC-MW-178 (2A): Inline Desktop Scribe's Margin & Cadence HUD parity
  const [isDesktopMarginOpen, setIsDesktopMarginOpen] = useState(false);
  const activeDesktopScript = productionStage === 0 ? (description || '') : (prose || description || '');
  const { metrics: desktopCadenceMetrics, suggestions: desktopScribeSuggestions } = useScriptCadence(activeDesktopScript);

  const applyDesktopScriptMutation = useCallback((nextText: string) => {
    if (isProductionLocked || nextText === activeDesktopScript) return;
    setDescription(nextText);
    setProse(nextText);
    broadcastDesktopScript(nextText);
    const nextBlocks: ScriptBlock[] = [
      {
        id: scriptBlocks[0]?.id || 'story-hook',
        text: nextText,
        type: (scriptBlocks[0]?.type || 'beat') as any,
        catalysts: scriptBlocks[0]?.catalysts || [],
      },
    ];
    setScriptBlocks(nextBlocks);
    scriptoriumRef.current?.resetBlocks?.(nextBlocks);
    onActivity?.();
  }, [isProductionLocked, activeDesktopScript, broadcastDesktopScript, scriptBlocks, onActivity]);

  const handleDesktopApplySuggestion = useCallback((suggestion: ScribeSuggestion) => {
    if (!suggestion.replacement) return;
    if (suggestion.range) {
      const [start, end] = suggestion.range;
      const nextText = `${activeDesktopScript.substring(0, start)}${suggestion.replacement}${activeDesktopScript.substring(end)}`;
      applyDesktopScriptMutation(nextText);
    } else {
      const rx = new RegExp(`\\b${suggestion.original}\\b`, 'i');
      applyDesktopScriptMutation(activeDesktopScript.replace(rx, suggestion.replacement));
    }
  }, [activeDesktopScript, applyDesktopScriptMutation]);

  const handleDesktopInsertMarker = useCallback((marker: '/' | '//') => {
    const trimmed = activeDesktopScript.trimEnd();
    const nextText = trimmed ? `${trimmed} ${marker} ` : `${marker} `;
    applyDesktopScriptMutation(nextText);
  }, [activeDesktopScript, applyDesktopScriptMutation]);

  const handleDesktopSplitBreathRun = useCallback((runIndex?: number) => {
    const updated = splitSentenceAtHinge(activeDesktopScript, runIndex, '/');
    if (updated !== activeDesktopScript) {
      applyDesktopScriptMutation(updated);
    }
  }, [activeDesktopScript, applyDesktopScriptMutation]);

  const handleDesktopClearMarkers = useCallback(() => {
    const updated = clearCadenceMarkers(activeDesktopScript);
    if (updated !== activeDesktopScript) {
      applyDesktopScriptMutation(updated);
    }
  }, [activeDesktopScript, applyDesktopScriptMutation]);

  useImperativeHandle(ref, () => ({
    validate: () => {
      return validateAct1RequiredFields({
        title,
        location,
        country,
        year: year && year !== 'none' ? year : (data?.dateComponents?.year || data?.year),
        prose,
        description
      });
    },
    flush: async (overrides?: any) => {
      let finalOverrides = { ...overrides };
      if (scriptoriumRef.current?.flush) {
        const latestBlocks = scriptoriumRef.current.flush();
        if (latestBlocks) {
          finalOverrides.scriptBlocks = latestBlocks;
          const joinedProse = latestBlocks.map((b: any) => b.text).join('\n\n');
          finalOverrides.prose = joinedProse;
          setProse(joinedProse);
          console.log("[MemoryForm:flush] Scriptorium flushed. Appending scriptBlocks and prose to finalOverrides:", { blocksCount: latestBlocks.length, proseLength: joinedProse.length, proseSnippet: joinedProse.substring(0, 80) + "..." });
        }
      }
      console.log("[MemoryForm:flush] Calling useMemoryPersistence flush with overrides:", finalOverrides);
      const res = await flush(finalOverrides);
      console.log("[MemoryForm:flush] useMemoryPersistence flush returned:", res);
      return res;
    },
    isSaving: isCloudSaving
  }));

  // Save-First Scene Navigation & Clean Hard Reload (ARCH-MW-140 / UI-MW-141 / BUG-MW-141)
  const handleSelectScene = useCallback(
    async (targetSceneId: string) => {
      if (targetSceneId === canonicalSceneId) return;
      const targetScene = getSceneById(targetSceneId);
      if (!targetScene) return;

      // 1. Invalidate pending autosave debounces prior to flush
      cancelAutosave?.();

      // 2. Release MediaStream hardware tracks (camera/mic) before navigation to prevent device lockups
      teardownActiveMediaStreams();

      // Extract current prose from Scriptorium or local state
      let currentProse = prose || description || '';
      let finalOverrides: any = {};
      if (scriptoriumRef.current?.flush) {
        const latestBlocks = scriptoriumRef.current.flush();
        if (latestBlocks) {
          finalOverrides.scriptBlocks = latestBlocks;
          const joinedProse = latestBlocks.map((b: any) => b.text).join('\n\n');
          finalOverrides.prose = joinedProse;
          currentProse = joinedProse;
        }
      }

      // 3. 2.5-second network timeout race & localStorage scratchpad backup if Firestore write stalls
      let saveSucceeded = false;
      try {
        const flushPromise = flush(finalOverrides);
        const timeoutPromise = new Promise<{ timedOut: boolean }>((resolve) =>
          setTimeout(() => resolve({ timedOut: true }), 2500)
        );
        const raceResult = await Promise.race([
          flushPromise.then((res) => ({ timedOut: false, res })),
          timeoutPromise,
        ]);

        if (!raceResult.timedOut && (raceResult as any).res?.success !== false) {
          saveSucceeded = true;
        }
      } catch (err) {
        console.warn('[MemoryForm:handleSelectScene] Pre-navigation flush error or timeout:', err);
      }

      // If Firestore write stalled or failed, back up to localStorage scratchpad fail-safe
      if (typeof window !== 'undefined' && currentProse) {
        if (!saveSucceeded) {
          try {
            localStorage.setItem(`mw_draft_${canonicalSceneId}`, currentProse);
            localStorage.setItem(`draft_hook_${canonicalSceneId}`, currentProse);
            if (data?.id) {
              localStorage.setItem(`mw_draft_${data.id}`, currentProse);
              localStorage.setItem(`draft_hook_${data.id}`, currentProse);
            }
          } catch (storageErr) {
            console.warn('[MemoryForm:handleSelectScene] Failed to write localStorage scratchpad:', storageErr);
          }
        }
      }

      // Clean hard navigation (clean document lifecycle, 0 caret/stream leaks)
      if (typeof window !== 'undefined') {
        window.location.assign(`/studio/production/${targetSceneId}?act=1`);
      }
    },
    [canonicalSceneId, cancelAutosave, data?.id, description, flush, prose]
  );

  const onValidityChangeRef = useRef(onValidityChange);
  useEffect(() => {
    onValidityChangeRef.current = onValidityChange;
  });

  // Validation Shield: Report Act I live validity to parent
  useEffect(() => {
    const result = validateAct1RequiredFields({
      title,
      location,
      country,
      year: year && year !== 'none' ? year : (data?.dateComponents?.year || data?.year),
      prose,
      description
    });
    onValidityChangeRef.current?.(result.isValid, result.missing);
  }, [title, location, country, year, prose, description, data?.dateComponents?.year, data?.year]);

  // 🏛️ Draft Reset Handler (Ticket MW-272)
  const handleConfirmDraftReset = useCallback(async () => {
    try {
      setIsResettingDraft(true);
      const resetDelta = executeDraftReset(data, isProductionLocked);

      // 1. Synchronously update local form states (0ms UI feedback)
      setGlobalLocked(false);
      setLocation('');
      setCountry('');
      setDay('none');
      setMonth('none');
      setYear('none');
      lastSyncedLocationRef.current = '';
      lastSyncedCountryRef.current = '';
      lastSyncedDayRef.current = 'none';
      lastSyncedMonthRef.current = 'none';
      lastSyncedYearRef.current = 'none';
      setAiTakes(null);

      const targetProse = resetDelta.prose || '';
      setProse(targetProse);
      setDescription(targetProse);
      setOriginalHook(targetProse);

      const targetBlocks = resetDelta.scriptBlocks || [];
      setScriptBlocks(targetBlocks);
      scriptoriumRef.current?.resetBlocks?.(targetBlocks);

      globalActions.setSelectedVision?.(null as any, null);

      // 2. Clear local storage draft cache keys
      if (typeof window !== 'undefined') {
        const id = data?.id || data?.promptId || 'unknown';
        localStorage.removeItem(`draft_hook_${id}`);
        localStorage.removeItem(`draft_prose_${id}`);
        localStorage.removeItem('draft_hook_unknown');
      }

      // 3. Sync lifted stage if controller provided
      setProductionStage?.(0);

      // 4. Dual-sync persistence to parent and Firestore
      update(resetDelta);
      await flush(resetDelta as any);

      setShowResetDraftModal(false);
      toast.success(
        resetEligibility.isRehearsal ? "Rehearsal Baseline Restored" : "Draft Reset to Blank Canvas",
        {
          description: resetEligibility.isRehearsal
            ? "Canonical rehearsal monologue restored. Coordinates cleared."
            : "Manuscript and volatile takes have been cleared for a fresh start."
        }
      );
    } catch (err: any) {
      toast.error("Failed to Reset Draft", {
        description: err?.message || "An unexpected error occurred while resetting the draft."
      });
    } finally {
      setIsResettingDraft(false);
    }
  }, [data, isProductionLocked, resetEligibility.isRehearsal, setProductionStage, update, flush, globalActions]);

  const lastPropsId = useRef(data?.id || data?.promptId);
  const lastPromptId = useRef(data?.promptId);
  const lastSyncedTitleRef = useRef<string | undefined>(data?.title);
  const lastSyncedLocationRef = useRef<string | undefined>(
    data?.location !== undefined || data?.narratorLocationAtEvent !== undefined
      ? resolveMemoryLocation(data)
      : undefined
  );
  const lastSyncedCountryRef = useRef<string | undefined>(
    data?.country !== undefined ? (data.country && data.country !== 'none' ? data.country : '') : undefined
  );
  const lastSyncedDayRef = useRef<string | undefined>(
    data?.dateComponents?.day !== undefined ? String(data.dateComponents.day || 'none') : undefined
  );
  const lastSyncedMonthRef = useRef<string | undefined>(
    data?.dateComponents?.month !== undefined ? String(data.dateComponents.month || 'none') : undefined
  );
  const lastSyncedYearRef = useRef<string | undefined>(
    data?.dateComponents?.year !== undefined
      ? String(data.dateComponents.year || 'none')
      : data?.year !== undefined
      ? String(data.year || 'none')
      : undefined
  );
  const lastSyncedAgeRef = useRef<number | undefined>(
    data?.narratorAgeAtTime !== undefined ? data.narratorAgeAtTime : data?.age
  );
  const lastSyncedScopeRef = useRef<any>(data?.timeframeScope);
  const lastSyncedDurationQtyRef = useRef<number | undefined>(data?.durationQuantity);
  const lastSyncedDurationUnitRef = useRef<any>(data?.durationUnit);

  // CRITICAL: Sync local state when external data changes (e.g. Mentor injection)
  useEffect(() => {
    const currentId = data?.id || data?.promptId;
    const currentPromptId = data?.promptId;
    
    // NAVIGATION VS TRANSITION: 
    // Navigation is when we move to a different prompt (different story).
    // Transition is when we are in the same prompt but just got an ID (assigned after first save).
    const isPromptChange = currentPromptId !== lastPromptId.current;
    const isDocIdSwitch = Boolean(
      data?.id && lastPropsId.current && data.id !== lastPropsId.current && lastPropsId.current !== currentPromptId
    );
    const isNavigation = isPromptChange || isDocIdSwitch;

    if (isNavigation) {
      if (data?.title !== undefined) {
        setTitle(data.title);
        lastSyncedTitleRef.current = data.title;
      }
      if (data?.description !== undefined) {
        setDescription(data.description);
       setScriptBlocks((prev) => {
         if (prev.length > 0) {
           const updated = [...prev];
           updated[0] = { ...updated[0], text: data.description! };
           return updated;
         }
         return [{ id: 'story-hook', text: data.description!, type: 'hook', catalysts: [] }];
       });
        lastSyncedDescription.current = data.description;
      }
      if (data?.prose !== undefined) {
        setProse(data.prose);
        lastSyncedProse.current = data.prose;
      }
      if (data?.location !== undefined || data?.narratorLocationAtEvent !== undefined) {
        const navLoc = resolveMemoryLocation(data);
        setLocation(navLoc);
        lastSyncedLocationRef.current = navLoc;
      }
      if (data?.country !== undefined) {
        const navCountry = data.country && data.country !== 'none' ? data.country : '';
        setCountry(navCountry);
        lastSyncedCountryRef.current = navCountry;
      }
      if (data?.tags !== undefined) setTags(data.tags);
      if (data?.dateComponents) {
        const navDay = data.dateComponents.day ? String(data.dateComponents.day) : 'none';
        const navMonth = data.dateComponents.month ? String(data.dateComponents.month) : 'none';
        const navYear = data.dateComponents.year ? String(data.dateComponents.year) : 'none';
        setDay(navDay);
        setMonth(navMonth);
        setYear(navYear);
        lastSyncedDayRef.current = navDay;
        lastSyncedMonthRef.current = navMonth;
        lastSyncedYearRef.current = navYear;
      } else if (data?.year !== undefined) {
        const navYear = data.year ? String(data.year) : 'none';
        setDay('none');
        setMonth('none');
        setYear(navYear);
        lastSyncedDayRef.current = 'none';
        lastSyncedMonthRef.current = 'none';
        lastSyncedYearRef.current = navYear;
      } else {
        setDay('none');
        setMonth('none');
        setYear('none');
        lastSyncedDayRef.current = 'none';
        lastSyncedMonthRef.current = 'none';
        lastSyncedYearRef.current = 'none';
      }
      if (data?.narratorAgeAtTime !== undefined) {
        setNarratorAgeAtTimeLocal(data.narratorAgeAtTime);
      } else if (data?.age !== undefined) {
        setNarratorAgeAtTimeLocal(data.age);
      } else {
        setNarratorAgeAtTimeLocal(0);
      }
      lastSyncedAgeRef.current =
        data?.narratorAgeAtTime !== undefined ? data.narratorAgeAtTime : data?.age;
      lastSyncedScopeRef.current = data?.timeframeScope;
      lastSyncedDurationQtyRef.current = data?.durationQuantity;
      lastSyncedDurationUnitRef.current = data?.durationUnit;
      if (data?.scriptBlocks) setScriptBlocks(data.scriptBlocks);
      if (data?.chapterTitle !== undefined) setChapterTitle(data.chapterTitle);
      if (data?.posterStyle) setPosterStyle(data.posterStyle);
      
      lastPropsId.current = currentId;
      lastPromptId.current = currentPromptId;
      return;
    }

    // Update refs without returning so incremental sync can still happen if needed
    lastPropsId.current = currentId;
    lastPromptId.current = currentPromptId;


    // Incremental Sync (Protect active fields & prevent stale prop snap-back before/after 2s autosave)
    if (data?.title !== undefined && data.title !== lastSyncedTitleRef.current) {
      lastSyncedTitleRef.current = data.title;
      if (data.title !== title && lastFocusedField !== 'title') setTitle(data.title);
    }
    
    // THE "SPLIT-BRAIN" SHIELD: Only sync if it's a major change or we aren't focused.
    // We also HARD-BLOCK sync during AI Synthesis or Review to prevent the "Vanishing Script" bug.
    const isFocusedOnDescription = lastFocusedField === 'description';
    const isVolatileState = isGeneratingDrafts || isReviewing;

    if (data?.description !== undefined && data.description !== lastSyncedDescription.current && !isFocusedOnDescription && !isVolatileState) {
       lastSyncedDescription.current = data.description;
       const textarea = storyHookRef.current;
       const start = textarea?.selectionStart;
       const end = textarea?.selectionEnd;
       
       setDescription(data.description);
       setScriptBlocks((prev) => {
         if (prev.length > 0) {
           const updated = [...prev];
           updated[0] = { ...updated[0], text: data.description! };
           return updated;
         }
         return [{ id: 'story-hook', text: data.description!, type: 'hook', catalysts: [] }];
       });
       
       // Restore focus/selection after sync if possible
       setTimeout(() => {
         if (textarea && start !== undefined && end !== undefined) {
           textarea.setSelectionRange(start, end);
         }
       }, 0);
    }

    const hasIncomingLoc = data?.location !== undefined || data?.narratorLocationAtEvent !== undefined;
    const loc = hasIncomingLoc ? resolveMemoryLocation(data) : undefined;
    if (loc !== undefined && loc !== lastSyncedLocationRef.current) {
      lastSyncedLocationRef.current = loc;
      if (loc !== location && lastFocusedField !== 'metadata') setLocation(loc);
    }

    const incomingCountry =
      data?.country !== undefined ? (data.country && data.country !== 'none' ? data.country : '') : undefined;
    if (incomingCountry !== undefined && incomingCountry !== lastSyncedCountryRef.current) {
      lastSyncedCountryRef.current = incomingCountry;
      if (incomingCountry !== country && lastFocusedField !== 'metadata') setCountry(incomingCountry);
    }
    
    if (data?.dateComponents) {
      const incomingDay =
        data.dateComponents.day !== undefined ? String(data.dateComponents.day || 'none') : undefined;
      if (incomingDay !== undefined && incomingDay !== lastSyncedDayRef.current) {
        lastSyncedDayRef.current = incomingDay;
        if (incomingDay !== day && lastFocusedField !== 'metadata') setDay(incomingDay);
      }
      const incomingMonth =
        data.dateComponents.month !== undefined ? String(data.dateComponents.month || 'none') : undefined;
      if (incomingMonth !== undefined && incomingMonth !== lastSyncedMonthRef.current) {
        lastSyncedMonthRef.current = incomingMonth;
        if (incomingMonth !== month && lastFocusedField !== 'metadata') setMonth(incomingMonth);
      }
      const incomingYear =
        data.dateComponents.year !== undefined ? String(data.dateComponents.year || 'none') : undefined;
      if (incomingYear !== undefined && incomingYear !== lastSyncedYearRef.current) {
        lastSyncedYearRef.current = incomingYear;
        if (incomingYear !== year && lastFocusedField !== 'metadata') setYear(incomingYear);
      }
    } else if (data?.year !== undefined) {
      const incomingYear = String(data.year || 'none');
      if (incomingYear !== lastSyncedYearRef.current) {
        lastSyncedYearRef.current = incomingYear;
        if (incomingYear !== year && lastFocusedField !== 'metadata') setYear(incomingYear);
      }
    }

    // RC1.1 Age/Scope Snap-Back Shield: only overwrite local edits when the external
    // prop actually changed relative to the last synced value (never snap back to stale 5).
    if (data?.timeframeScope !== undefined && data.timeframeScope !== lastSyncedScopeRef.current) {
      lastSyncedScopeRef.current = data.timeframeScope;
      if (data.timeframeScope !== timeframeScope) setTimeframeScopeLocal(data.timeframeScope);
    }
    if (data?.durationQuantity !== undefined && data.durationQuantity !== lastSyncedDurationQtyRef.current) {
      lastSyncedDurationQtyRef.current = data.durationQuantity;
      if (data.durationQuantity !== durationQuantity) setDurationQuantityLocal(data.durationQuantity);
    }
    if (data?.durationUnit !== undefined && data.durationUnit !== lastSyncedDurationUnitRef.current) {
      lastSyncedDurationUnitRef.current = data.durationUnit;
      if (data.durationUnit !== durationUnit) setDurationUnitLocal(data.durationUnit);
    }
    const incomingPropAge =
      data?.narratorAgeAtTime !== undefined ? data.narratorAgeAtTime : data?.age;
    if (incomingPropAge !== undefined && incomingPropAge !== lastSyncedAgeRef.current) {
      lastSyncedAgeRef.current = incomingPropAge;
      if (incomingPropAge !== narratorAgeAtTime) {
        console.log("[MemoryForm] Syncing age FROM prop:", incomingPropAge, "CURRENT local:", narratorAgeAtTime);
        setNarratorAgeAtTimeLocal(incomingPropAge);
      }
    }

    if (data?.scriptBlocks && JSON.stringify(data.scriptBlocks) !== JSON.stringify(scriptBlocks)) {
       // Only sync blocks if we aren't editing script content
       if (lastFocusedField !== 'script') {
          setScriptBlocks(data.scriptBlocks);
       }
    }

    // Sync Production & Archival State (Zero-Loss Mandate)
    if (data?.structuredScript && JSON.stringify(data.structuredScript) !== JSON.stringify(structuredScript)) {
      setStructuredScript(data.structuredScript);
    }
    if (data?.originalHook !== undefined && data.originalHook !== originalHook) {
      setOriginalHook(data.originalHook);
    }
    if (data?.scriptHistory && JSON.stringify(data.scriptHistory) !== JSON.stringify(scriptHistory)) {
      setScriptHistory(data.scriptHistory);
    }
    if (data?.sensory && JSON.stringify(data.sensory) !== JSON.stringify(sensoryValues)) {
      setSensoryValues(data.sensory);
    }
    if (data?.prose !== undefined && data.prose !== lastSyncedProse.current && lastFocusedField !== 'script' && !isVolatileState) {
      const cleanProseSync = stripHtmlWrapper(data.prose);
      if (cleanProseSync && cleanProseSync !== lastSyncedDescription.current && !isFocusedOnDescription) {
        lastSyncedDescription.current = cleanProseSync;
        setDescription(cleanProseSync);
        setScriptBlocks((prev) => {
          if (prev.length > 0) {
            const updated = [...prev];
            updated[0] = { ...updated[0], text: cleanProseSync };
            return updated;
          }
          return [{ id: 'story-hook', text: cleanProseSync, type: 'hook', catalysts: [] }];
        });
      }
      lastSyncedProse.current = data.prose;
      setProse(data.prose);
    }
    if (data?.aiTakes && JSON.stringify(data.aiTakes) !== JSON.stringify(aiTakes)) {
      setAiTakes(data.aiTakes);
    }
  }, [
    data, lastFocusedField, title, description, location, scriptBlocks, 
    structuredScript, originalHook, scriptHistory, sensoryValues, aiTakes, prose
  ]);


  
  // Create refs for sensory inputs to allow programmatic focus
  const sensoryRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  
  // Refactored Dictation: Append to Story Hook only
  const { interimTranscript, isListening, startListening, stopListening, resetTranscript } = useDictionary((finalText) => {
    if (isDictating && productionStage === 0) {
      setDescription(prev => {
        const spacer = (prev && !prev.endsWith(' ') && !prev.endsWith('\n')) ? ' ' : '';
        return prev + spacer + finalText.trim();
      });
    }
  });

  // Logic: Act-Aware Sidebar Automation (respecting forceAct prop)
  useEffect(() => {
    if (forceAct === 'sensory') globalActions.setActiveDrawer('sensory');
    else if (forceAct === 'poster') globalActions.setActiveDrawer('poster');
  }, [forceAct, globalActions]);

  // Automatically open sensory review if AI takes are already synthesized but no sensory weave is selected yet in Act II
  useEffect(() => {
    if (productionStage === 1 && aiTakes && !isReviewingSensory) {
      const hasSelectedSensory = ['poetic', 'direct', 'nostalgic', 'master', 'sensory', 'cinematic', 'original', 'The Poetic Weave', 'The Direct Weave', 'The Generational Weave', 'The Atmospheric Weave', 'The Flow', 'The Memory Weave'].includes(data?.activeVision || data?.activeVisionLabel || '');
      if (!hasSelectedSensory) {
        setIsReviewingSensory(true);
      }
    }
  }, [productionStage, aiTakes, data?.activeVision, data?.activeVisionLabel, isReviewingSensory]);

  // THE PRELUDE: Sensory Anchor Auto-Injection
  useEffect(() => {
    if (pendingAnchor && activeDrawer === 'sensory') {
      const { text: word, type } = pendingAnchor;
      
      // 1. Inject the word if the field is empty or just has placeholders
      setSensoryValues(prev => ({
        ...prev,
        [type]: prev[type] ? `${prev[type]}, ${word}` : word
      }));

      // 2. Focus and select the field after a micro-task to ensure DOM is ready
      setTimeout(() => {
        const el = sensoryRefs.current[type];
        if (el) {
          el.focus();
          // Select the newly added word
          const val = el.value;
          const start = val.lastIndexOf(word);
          if (start !== -1) {
            el.setSelectionRange(start, start + word.length);
          }
        }
        // 3. Clear the pending state so it doesn't re-fire
        globalActions.clearPendingAnchor();
      }, 50);

      toast("Anchor Prime-Loaded", {
        description: `"${word}" has been injected into your ${type} catalyst.`,
        icon: <Sparkles className="w-4 h-4 text-emerald-400" />
      });
    }
  }, [pendingAnchor, activeDrawer, globalActions]);

  // Auto-start dictation when modality is 'voice'
  const hasAutoStartedDictation = useRef(false);

  useEffect(() => {
    if (modality === 'voice' && !hasAutoStartedDictation.current && !isListening && productionStage === 0) {
      startListening();
      setIsDictating(true);
      hasAutoStartedDictation.current = true;
      toast("Sonic Modality Active", {
        description: "Microphone activated. Your voice is now the scribe's ink.",
        icon: <Mic className="w-4 h-4 text-amber-500" />
      });
    }
  }, [modality, isListening, startListening, productionStage]);

  // Smart Context-Aware Auto Shutdown
  useEffect(() => {
    if (modality !== 'voice' || productionStage !== 0) {
      if (isListening) {
        stopListening();
        setIsDictating(false);
        hasAutoStartedDictation.current = false; // allow re-trigger if they return
      }
    }
  }, [modality, productionStage, isListening, stopListening]);

  // Dynamic Global Cursor based on Modality
  useEffect(() => {
    const penCursor = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="%2338bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>') 2 2, auto`;
    const micCursor = `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="%23fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line></svg>') 12 12, auto`;

    if (modality === 'pen') {
      document.body.style.cursor = penCursor;
    } else if (modality === 'voice') {
      document.body.style.cursor = micCursor;
    } else {
      document.body.style.cursor = 'auto';
    }

    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [modality]);

  // We removed the old transcript effect since we now append via the onFinalize callback above.

  const toggleDictation = () => {
    if (isListening) {
      stopListening();
      setIsDictating(false);
    } else {
      resetTranscript();
      startListening();
      setIsDictating(true);
      toast("Sonic Modality Active", {
        description: "Your voice is now the scribe's ink.",
        icon: <Mic className="w-4 h-4 text-amber-500" />
      });
    }
  };

  // FAIL-SAFE: Ensure dragging state is cleared if the user releases anywhere
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (draggingCatalyst) {
        globalActions.setDraggingCatalyst(null);
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [draggingCatalyst, globalActions]);

  const handleToggleColumn = (col: 'sensory' | 'poster' | null) => {
    globalActions.setActiveDrawer(activeDrawer === col ? null : col as any);
    if (col !== null) {
      setIsGuideFullyClosed(false);
      globalActions.setDrafting(false); // Signal "Production Mode"
    }
  };


  useEffect(() => {
    setWordCount(description.trim() ? description.trim().split(/\s+/).length : 0);
  }, [description]);

  useEffect(() => {
    if (productionStage === 0) {
      const count = description.trim().split(/\s+/).filter(Boolean).length;
      setWordCount(count);
      onWordCountChange?.(count);
    }
  }, [description, onWordCountChange, productionStage]);

  const handleRejuvenatePoster = async () => {
    setIsGeneratingPoster(true);
    try {
      // In a real app, this calls an API to analyze tags/description and pick/generate an image
      // Here we simulate a polish to the metadata
      setChapterTitle(title || "The Unspoken Chapter");
      setBillingLine(`A Chronicle Cinema Production • Filmed on location in ${location || 'the mind'}`);
      
      toast.success("Poster Rejuvenated", {
        description: "AI has polished your theatrical metadata based on the story's soul."
      });
    } catch (error) {
      toast.error("Poster AI Failed", { description: "The theatrical agent is busy. Try again later." });
    } finally {
      setIsGeneratingPoster(false);
    }
  };

  const handleSensoryChange = (id: string, value: string) => {
    setSensoryValues((prev: Record<string, string>) => ({ ...prev, [id]: value }));
  };

  const defaultSensoryConfig: SensoryPromptTemplate[] = [
    { id: 'aroma', label: 'Aroma', placeholder: 'e.g. Pine needles, rain...' },
    { id: 'soundscape', label: 'Soundscape', placeholder: 'e.g. Distant thunder...' },
    { id: 'texture', label: 'Texture', placeholder: 'e.g. Rough bark...' }
  ];
  const sensoryConfigToUse = (data?.sensoryConfig && data.sensoryConfig.length > 0) ? data.sensoryConfig : defaultSensoryConfig;
  
  const [pulse, setPulse] = useState<PulseState>('neutral');

  const { decoratedHtml: descDecorated, detectedAnchors: descAnchors } = useDirectorInk(description || '');
  const { totalCharge: descCharge, isReady: isDescReady } = useProductionCharge({ 
    text: description || '', 
    anchors: descAnchors 
  });

  const act1AnchorJumpIdxRef = useRef<Record<string, number>>({});
  const act1SensoryCounts = React.useMemo(() => {
    const dominantAnchors = filterDominantSensoryAnchors(descAnchors);
    const map: Record<string, { count: number; word?: string; words: string[] }> = {
      soundscape: { count: 0, words: [] },
      visual: { count: 0, words: [] },
      aroma: { count: 0, words: [] }
    };
    dominantAnchors.forEach(a => {
      const type = (a.type || '').toLowerCase();
      if (map[type]) {
        map[type].count += 1;
        if (!map[type].word) map[type].word = a.word;
      }
    });
    descAnchors.forEach(a => {
      const type = (a.type || '').toLowerCase();
      if (map[type] && !map[type].words.includes(a.word.toLowerCase())) {
        map[type].words.push(a.word.toLowerCase());
      }
    });
    return map;
  }, [descAnchors]);

  const scrollToStoryHookAnchor = useCallback((modality: string) => {
    const modLower = modality.toLowerCase();
    const allTypeEls = Array.from(document.querySelectorAll<HTMLElement>(`[data-anchor-type="${modLower}"]`));
    let el: HTMLElement | null = null;
    if (allTypeEls.length > 0) {
      const idx = (act1AnchorJumpIdxRef.current[modLower] || 0) % allTypeEls.length;
      el = allTypeEls[idx];
      act1AnchorJumpIdxRef.current[modLower] = idx + 1;
    } else if (act1SensoryCounts[modLower]?.words.length > 0) {
      for (const w of act1SensoryCounts[modLower].words) {
        el = document.querySelector<HTMLElement>(`[data-anchor-word="${w}"]`);
        if (el) break;
      }
    }

    if (!el) return;

    el.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const highlightClasses = {
      soundscape: ['ring-4', 'ring-sky-400', 'bg-sky-400/40', 'text-white', 'shadow-[0_0_30px_rgba(56,189,248,0.9)]'],
      visual: ['ring-4', 'ring-emerald-400', 'bg-emerald-400/40', 'text-white', 'shadow-[0_0_30px_rgba(16,185,129,0.9)]'],
      aroma: ['ring-4', 'ring-amber-400', 'bg-amber-400/40', 'text-white', 'shadow-[0_0_30px_rgba(245,158,11,0.9)]']
    }[modLower] || ['ring-4', 'ring-amber-400', 'bg-amber-400/40', 'text-white'];

    el.style.display = 'inline-block';
    el.style.position = 'relative';
    el.style.zIndex = '60';
    el.style.transform = 'scale(1.18)';
    el.style.transition = 'all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)';
    el.classList.add(...highlightClasses);

    const anchorWord = el.getAttribute('data-anchor-word') || el.textContent?.trim() || '';

    window.dispatchEvent(new CustomEvent('mw:pulse-anchor', {
      detail: { modality: modLower, word: anchorWord }
    }));

    const parentBlock = el.closest('[data-sentence-block], [data-block-id]');
    const textarea = parentBlock?.querySelector('textarea');
    if (textarea && anchorWord) {
      const idx = textarea.value.toLowerCase().indexOf(anchorWord.toLowerCase());
      if (idx !== -1) {
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(idx, idx + anchorWord.length);
      }
    }

    setTimeout(() => {
      if (el) {
        el.classList.remove(...highlightClasses);
        el.style.transform = '';
        el.style.zIndex = '';
      }
    }, 2200);
  }, [act1SensoryCounts]);

  // DIRECTOR'S CUT: Ceremony State
  // (Consolidated into top-level hook call)


  // Hot Clarity Bridge: Update parent immediately for real-time control bar feedback
  useEffect(() => {
    onClarityChange?.(descCharge);
  }, [descCharge, onClarityChange]);

  const [highestClarityScript, setHighestClarityScript] = useState<string>('');
  
  useEffect(() => {
    if (typeof window === 'undefined' || !data?.id) return;
    const keyScore = `highest_clarity_score_${data.id}`;
    const keyScript = `soul_print_script_${data.id}`;
    
    const savedScore = parseFloat(localStorage.getItem(keyScore) || '0');
    const currentScore = descCharge || 0;
    
    if (currentScore > savedScore && description && description.length > 20) {
      localStorage.setItem(keyScore, currentScore.toString());
      localStorage.setItem(keyScript, description);
      setHighestClarityScript(description);
    } else {
      const savedScript = localStorage.getItem(keyScript);
      if (savedScript) {
        setHighestClarityScript(savedScript);
      }
    }
  }, [descCharge, description, data?.id]);

  const handlePolishDescription = useCallback(async (sensoryType?: CatalystType | 'polish', value?: string) => {
    if (value) {
      // Direct Injection Mode: Append the specific evocative detail
      setDescription(prev => prev.trim() + " " + value);
      
      if (sensoryType && sensoryType !== 'polish' && !appliedCatalysts.includes(sensoryType)) {
        setAppliedCatalysts(prev => [...prev, sensoryType]);
        setLastAppliedType(sensoryType);
        setTimeout(() => setLastAppliedType(null), 1500);
      }

      toast(`Infused ${sensoryType?.toUpperCase() || 'Catalyst'}`, {
        description: `"${value}" has been anchored to your story.`,
        icon: <Sparkles className="w-4 h-4 text-emerald-400" />
      });
      return;
    }

    if (isPolishingDesc) return;
    
    // Catalysts can be applied even if the full polish threshold isn't met
    const isFullPolish = !sensoryType || sensoryType === 'polish';
    if (isFullPolish && !isDescReady) return;
    
    // Saturation Check: Prevent redundant polishing for already infused layers
    if (sensoryType && sensoryType !== 'polish' && appliedCatalysts.includes(sensoryType)) {
      setIsSaturated(true);
      setTimeout(() => setIsSaturated(false), 1000);
      toast("Sensory Saturation Reached", {
        description: `This beat is already rich with ${sensoryType} details. Drag Soundscape or Texture to further deepen the memory.`,
        icon: <Zap className="w-4 h-4 text-amber-500" />
      });
      return;
    }
    
    setIsPolishingDesc(true);
    setIsDirectorOpen(true); // Reveal the Director's Note drawer
    setPrevDescription(description); // Store original for revert

    // IMMEDIATE FEEDBACK: Show the infusion overlay while AI works
    if (sensoryType && sensoryType !== 'polish') {
      setLastAppliedType(sensoryType);
    }

    try {        const snapshotBeforePolish = description;
        const polishOptions = sensoryType && sensoryType !== 'polish' ? { sensoryFocus: sensoryType } : {};
        const polished = await polishDescription(description, polishOptions);
        
        // COLLISION PROTECTION: Only apply AI polish if the user hasn't typed anything new
        if (description === snapshotBeforePolish) {
           setDescription(polished);
        } else {
           console.log("[MemoryForm] AI Polish Collision Detected: User typed during AI processing. Discarding AI result to protect local work.");
           // We keep the prevDescription for the toast so they can still see what it WAS, 
           // but we don't overwrite the fresh work.
        }

        // Fetch Atmospheric Suggestions if not already present
        if (atmosphericSuggestions.length === 0) {
          setIsFetchingSuggestions(true);
          getAtmosphericPolish(polished).then(suggestions => {
            setAtmosphericSuggestions(suggestions);
            setIsFetchingSuggestions(false);
          }).catch(() => setIsFetchingSuggestions(false));
        }
        // MARK AS APPLIED
        if (sensoryType && sensoryType !== 'polish' && !appliedCatalysts.includes(sensoryType)) {
          setAppliedCatalysts(prev => [...prev, sensoryType]);
        }
        
        // Let the "Infused" state linger for 2s after completion
        setTimeout(() => setLastAppliedType(null), 2000);

        toast(`Applied ${sensoryType && sensoryType !== 'polish' ? sensoryType.toUpperCase() : 'AI'} Polish`, {
          description: sensoryType && sensoryType !== 'polish' 
            ? `Narrative Architect has infused your hook with ${sensoryType} details.`
            : "Narrative Architect has refined your hook.",
          action: { label: "Revert", onClick: () => { setDescription(prevDescription || description); setPrevDescription(null); } }
       });
    } catch (error: any) {
       console.error("Failed to polish description:", error);
       toast.error("AI Polish Failed", { 
         description: error.message || "The Narrative Architect is currently offline. Please try again." 
       });
    } finally {
       setIsPolishingDesc(false);
    }
  }, [description, isDescReady, isPolishingDesc, setIsDirectorOpen, setPrevDescription, setDescription, prevDescription]);

  // Bridge the latest polishing logic to the stable dispatcher registration
  const polishCallbackRef = useRef(handlePolishDescription);
  useEffect(() => {
    polishCallbackRef.current = handlePolishDescription;
  }, [handlePolishDescription]);

  useEffect(() => {
    globalActions.setAppliedCatalysts(appliedCatalysts);
  }, [appliedCatalysts, globalActions]);

  useEffect(() => {
    const dispatcher = globalActions.setDispatcher;
    if (!dispatcher) return;

    if (productionStage === 0) {
      dispatcher({
        addCatalyst: (blockId, type, value) => {
          if (blockId === 'story-hook') {
            // Always call the latest version through the ref
            polishCallbackRef.current(type, value);
            return { collisionDetected: true };
          }
          return { collisionDetected: false };
        }
      });
    }
    
    return () => {
      if (productionStage === 0) {
        dispatcher(undefined);
      }
    };
  }, [productionStage, globalActions.setDispatcher]);

  useEffect(() => {
    const content = scriptBlocks.map(b => b.text).join(' ');
    const result = analyzeSentiment(content);
    setPulse(result.state);
  }, [scriptBlocks]);

  // THE LIVE SCRIPT SUPERVISOR: Updates suggestions based on your typing
  useEffect(() => {
    if (!description || description.length < 20 || description === lastPolishedRef.current) return;

    const analyzeHandler = setTimeout(async () => {
       setIsFetchingSuggestions(true);
       try {
         const suggestions = await getAtmosphericPolish(description);
         setAtmosphericSuggestions(suggestions);
         lastPolishedRef.current = description;
       } catch (err) {
         console.error("Supervisor failed to listen:", err);
       } finally {
         setIsFetchingSuggestions(false);
       }
    }, 2500); // 2.5s pause in typing triggers the supervisor

    return () => clearTimeout(analyzeHandler);
  }, [description]);




  // --- AI HANDLERS ---

  const handleAIExpand = useCallback(async () => {
    setIsExpanding(true);
    setExpansionError(null);
    toast("Weaving Script...", {
      description: "The Director is expanding your memory hook into a full narrative sequence.",
      icon: <Sparkles className="w-4 h-4 text-sky-400" />
    });
    
    try {
      const results = await expandWithAI(
        description,
        sensoryConfigToUse,
        sensoryValues,
        tags,
        '', // currentProse is empty for initial expansion
        false,
        selectedVision
      );

      if (results) {
        setAiTakes(results);
        setIsReviewingSensory(true);
        toast.success("Sensory Weave Completed", {
          description: "The Director has generated the sensory takes. Review and select your performance blueprint."
        });
      } else {
        throw new Error("The Weaver returned no sensory takes. Recalibrating...");
      }
    } catch (error: any) {
      console.error("AI Expansion Failure:", error);
      setExpansionError(error?.message || "The Director was unable to weave the sensory layers. Check your connection.");
      toast.error("Expansion Failed", { description: "The Director was unable to weave the narrative. Try again." });
    } finally {
      setIsExpanding(false);
    }
  }, [description, sensoryConfigToUse, sensoryValues, tags, selectedVision]);

  const handleScriptPolish = useCallback((blockId: string) => {
    handleAIExpand();
  }, [handleAIExpand]);

  const handleScriptWordCount = useCallback((count: number) => {
    if (productionStage === 1) {
      setWordCount(count);
      onWordCountChange?.(count);
    }
  }, [productionStage, onWordCountChange]);


  const handlePublish = async () => {
    if (!data?.id) {
       toast.error("Save Required", { description: "Wait a moment for the initial auto-save to finish." });
       return;
    }
    
    const missingFields = [];
    if (!title?.trim()) missingFields.push("Title");
    if (!description?.trim()) missingFields.push("Description");
    if (year === 'none') missingFields.push("Date (Year required)");
    if (!data?.videoUrl) missingFields.push("Video Recording");

    if (missingFields.length > 0) {
       toast.error("Requirements Missing", { 
         description: `To publish to Cinema, please provide: ${missingFields.join(", ")}.`,
         icon: <AlertCircle className="w-4 h-4 text-white" />,
         className: "text-white"
       });
       return;
    }

    setIsPublishing(true);
    try {
       const res = await publishMemoryAction(data.id);
       if (res.success) {
          toast.success("Success!", { 
            description: "Your memory is now live in the Cinema.",
            icon: <Rocket className="w-4 h-4 text-green-500" />
          });
          update(prev => ({ ...prev, status: 'published' }));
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

  const handleRevertToDraft = async () => {
    if (!data?.id) return;
    setIsUnpublishing(true);
    try {
      const res = await unpublishMemoryAction(data.id);
      if (res.success) {
        toast.success("Moved to Pre-Release", { 
          description: "This memory has been removed from Cinema and returned to pre-release.",
          icon: <Edit3 className="w-4 h-4 text-amber-500" />
        });
        update(prev => ({ ...prev, status: 'pre-release' }));
      } else {
        toast.error("Failed to unpublish", { description: res.message });
      }
    } catch (e) {
      toast.error("Error", { description: "An unexpected error occurred." });
    } finally {
      setIsUnpublishing(false);
    }
  };


  return (
    <div
      data-testid="memory-form-workstation-shell"
      className={cn(
        'relative w-full min-w-0 z-10 pl-2 sm:pl-4 xl:pl-8 pr-2 sm:pr-4 pb-24 pt-2 sm:pt-4 overflow-visible transition-[padding] duration-300',
        isFolioCollapsed ? 'md:pr-16 lg:pr-20' : 'md:pr-16 lg:pr-[17.5rem]'
      )}
    >
    <LayoutGroup>
      <div className="w-full min-w-0 relative">
        {/* --- PERSISTENT PRODUCTION HEADER (Sole Authority: Top Chrome) --- */}
        {productionStage === 0 && modality !== null && !isReviewing && (
          <div className="mb-6 sm:mb-8 flex items-center justify-end w-full">
            
            <div className="flex items-center gap-4">
              {modality && (
                <motion.div 
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1 rounded-full border backdrop-blur-md",
                    modality === 'pen' ? "bg-sky-500/10 border-sky-500/30 text-sky-400" : "bg-amber-500/10 border-amber-500/30 text-amber-400"
                  )}
                >
                  {modality === 'pen' ? <PenTool className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  <span className="text-[9px] font-black uppercase tracking-widest">
                    {modality === 'pen' ? 'Scribe' : 'Vocal'} Mode
                  </span>
                </motion.div>
              )}

              {/* Director's Note Hidden for Version X */}
              {/* 
              <button 
                onClick={() => setIsDirectorOpen(!isDirectorOpen)}
                className={cn(
                  "p-2 rounded-lg border transition-all flex items-center gap-2 relative pointer-events-auto",
                  isDirectorOpen 
                    ? "bg-emerald-500 border-emerald-400 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]" 
                    : "bg-white/5 border-white/10 text-white/40 hover:text-white hover:border-white/20",
                  wordCount >= 50 && !isDirectorOpen && "animate-pulse border-emerald-400/50 text-emerald-400"
                )}
              >
                <Sparkles className={cn("w-3.5 h-3.5", wordCount >= 50 && !isDirectorOpen && "text-emerald-400")} />
                <span className="text-[9px] font-black uppercase tracking-widest px-1">Director's Note</span>
                {wordCount >= 50 && !isDirectorOpen && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full shadow-[0_0_10px_#10b981]" />
                )}
              </button>
              */}
            </div>
          </div>
        )}

        <AnimatePresence onExitComplete={() => setIsGuideFullyClosed(true)}>
          <DirectorNoteDrawer 
            isOpen={isDirectorOpen}
            onClose={() => setIsDirectorOpen(false)}
            modality={modality}
            onPolish={handlePolishDescription}
            isPolishing={isPolishingDesc}
            wordCount={wordCount}
            scriptBlocks={scriptBlocks.length > 0 ? scriptBlocks : (description ? [{ id: 'story-hook', text: description, type: 'hook', catalysts: [] }] : [])}
          />

          {activeDrawer && (
            <>
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => handleToggleColumn(null)}
                className="fixed inset-0 bg-black/90 backdrop-blur-xl z-[150]"
              />
            
            {activeDrawer === 'sensory' && (
              <motion.div 
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="fixed inset-y-0 right-0 w-full lg:w-[450px] z-[1000] flex flex-col shadow-[-20px_0_100px_rgba(0,0,0,0.8)] bg-slate-950/95 backdrop-blur-3xl border-l border-white/10"
              >
                <div className="p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-indigo-500/10 rounded-2xl text-indigo-400">
                      <Zap className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-headline text-white italic">Sensory Catalyst</h2>
                      <p className="text-[10px] font-black text-indigo-400/60 uppercase tracking-[0.3em]">Atmospheric Deepening</p>
                    </div>
                  </div>
                  <button onClick={() => handleToggleColumn(null)} className="p-3 hover:bg-white/5 rounded-full text-white/20 hover:text-white transition-all">
                    <Plus className="w-6 h-6 rotate-45" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                  {(sensoryConfigToUse as SensoryPromptTemplate[]).map((config, idx) => (
                    <div key={config.id || `sensory-${idx}`} className="space-y-4">
                      <h3 className="text-[11px] font-black text-white/40 uppercase tracking-[0.2em]">{config.label}</h3>
                      <textarea 
                        lang="en-GB"
                        spellCheck={true}
                        value={sensoryValues[config.id] || ''}
                        onChange={(e) => handleSensoryChange(config.id, e.target.value)}
                        placeholder={config.placeholder}
                        className="w-full bg-white/5 border border-white/10 rounded-3xl p-6 text-white/80 placeholder:text-white/5 focus:border-indigo-500/50 outline-none transition-all text-sm leading-relaxed min-h-[120px] resize-none italic"
                      />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeDrawer === 'poster' && (
              <motion.div 
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="fixed inset-y-0 right-0 w-full lg:w-[450px] z-[1000] flex flex-col shadow-[-20px_0_100px_rgba(0,0,0,0.8)] bg-slate-950/95 backdrop-blur-3xl border-l border-white/10"
              >
                <div className="p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-rose-500/10 rounded-2xl text-rose-400">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-headline text-white italic">Theatrical Poster</h2>
                      <p className="text-[10px] font-black text-rose-400/60 uppercase tracking-[0.3em]">Visual Identity</p>
                    </div>
                  </div>
                  <button onClick={() => handleToggleColumn(null)} className="p-3 hover:bg-white/5 rounded-full text-white/20 hover:text-white transition-all">
                    <Plus className="w-6 h-6 rotate-45" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                  {/* Poster Config UI */}
                  <div className="space-y-4">
                    <h3 className="text-[11px] font-black text-white/40 uppercase tracking-[0.2em]">Theatrical Title</h3>
                    <input type="text" lang="en-GB" spellCheck={true} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white italic outline-none focus:border-rose-500/50" />
                  </div>
                  {/* Additional poster fields could go here */}
                </div>
              </motion.div>
            )}

            {activeDrawer === 'architect' && (
              <ArchitectDrawer 
                isOpen={activeDrawer === 'architect'}
                onClose={() => handleToggleColumn(null)}
                originalHook={originalHook || description}
                activeVisionLabel={data?.activeVisionLabel || selectedVision?.label || undefined}
                activeVision={data?.activeVision || selectedVision?.type || undefined}
              />
            )}
          </>
        )}
        </AnimatePresence>

        {/* --- MAIN THEATRICAL STAGES --- */}
        <div className="flex-1 min-w-0 px-1 sm:px-2 xl:px-0">
          {/* Desktop Spoken Memory Secured Banner (Parity with Fireside — AUDIT-MW-147) */}
          {spokenAudioTake && productionStage !== 2 && (
            <div className="mb-6 max-w-[95vw] xl:max-w-screen-2xl mx-auto rounded-2xl bg-gradient-to-r from-amber-950/40 via-stone-900/90 to-amber-950/30 border border-amber-500/40 p-4 sm:p-5 shadow-2xl backdrop-blur-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3 duration-300">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0 mt-0.5 text-amber-400">
                  <Headphones className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
                      Spoken Memory Secured in Generational Vault ✓
                    </span>
                    {spokenAudioTake.durationSeconds ? (
                      <span className="text-[11px] font-mono text-stone-400">
                        • {Math.floor(spokenAudioTake.durationSeconds / 60)}m {Math.round(spokenAudioTake.durationSeconds % 60)}s
                      </span>
                    ) : null}
                    {spokenAudioTake.createdAt ? (
                      <span className="text-[11px] font-mono text-stone-500 hidden sm:inline">
                        • {new Date(spokenAudioTake.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-stone-300 leading-relaxed font-sans">
                    Oral history voice take recorded and preserved. You can audition the spoken reel below or upgrade to a full cinematic video recording anytime.
                  </p>
                  {spokenAudioTake.mediaUrl?.startsWith('blob:') && (
                    <p className="text-[11px] text-amber-400/90 flex items-center gap-1 font-mono pt-0.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Notice: Audio take recorded in an earlier local session. Record a fresh take to secure permanently in the Generational Vault.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto justify-end">
                {spokenAudioTake.mediaUrl && !spokenAudioTake.mediaUrl.startsWith('blob:') && (
                  <>
                    <audio
                      ref={spokenAudioRef}
                      src={spokenAudioTake.mediaUrl}
                      preload="metadata"
                      onEnded={() => setIsPlayingSpokenReel(false)}
                      onError={() => setIsPlayingSpokenReel(false)}
                    />
                    <button
                      type="button"
                      onClick={toggleSpokenPlayback}
                      data-testid="listen-spoken-reel-btn"
                      className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-bold tracking-tight flex items-center gap-2 transition-all cursor-pointer"
                    >
                      {isPlayingSpokenReel ? (
                        <>
                          <Pause className="w-4 h-4 fill-amber-300 text-amber-300" />
                          <span>Pause Reel</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-amber-300 text-amber-300" />
                          <span>Listen to Spoken Reel</span>
                        </>
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setProductionStage?.(2)}
                  data-testid="upgrade-to-video-btn"
                  className="px-3.5 py-2 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/40 text-primary-foreground text-xs font-bold tracking-tight flex items-center gap-2 transition-all cursor-pointer shadow-lg hover:shadow-primary/20"
                >
                  <Video className="w-4 h-4 text-emerald-400" />
                  <span>Upgrade to Video Recording</span>
                </button>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* ACT 1: THE CORE MEMORY (Title & Visual Hook) */}
            {productionStage === 0 && modality !== null && (
              <motion.div
                key="act-1"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="w-full min-w-0 max-w-full xl:max-w-screen-2xl mx-auto flex flex-col pt-2 sm:pt-4 pb-0"
              >
                {isGeneratingDrafts ? (
                  <SynthesizingOverlay 
                    error={synthesisError} 
                    onRetry={onNext}
                    onCancel={() => globalActions.setIsGeneratingDrafts(false)}
                    sourceExcerpt={prose || description}
                  />
                ) : isReviewing ? (
                  <SelectionDeck 
                    drafts={reviewDrafts || []} 
                    onBackToEditor={async () => {
                      setIsReviewingSensory(false);
                      globalActions.setIsReviewing(false);
                      await flush({
                        isReviewing: false
                      });
                    }}
                    onSelect={async (text, type, label, structured) => {
                      // COMMIT HANDSHAKE (Director's Lock)
                      globalActions.setIsReviewing(false);
                      setOriginalHook(text || polishedOriginalHook || description);
                      globalActions.setSelectedTake(text || '');
                      
                      const newHistoryItem = {
                        timestamp: new Date().toISOString(),
                        text: description,
                        visionType: type,
                        visionLabel: label
                      };
                      setScriptHistory((prev: any[]) => [...prev, newHistoryItem]);
                      
                      setDescription(text || '');
                      if (structured) {
                        setStructuredScript(structured);
                      }
                      
                      setGlobalLocked(true);

                       // Manual Flush to ensure Firestore sync (with overrides to avoid stale state)
                       // We MUST await flush first to satisfy the Sync-Before-Advance Rule
                       const result = await flush({
                         description: text || '',
                         prose: text || '',
                         structuredScript: structured || undefined,
                         productionStage: 1,
                         originalHook: text || polishedOriginalHook || description,
                         activeVision: type,
                         activeVisionLabel: label,
                         isReviewing: false,
                         isProductionLocked: true,
                         reviewDrafts: [],
                         productionTakes: (reviewDrafts && reviewDrafts.length > 0) ? reviewDrafts : ((data as any)?.productionTakes || [])
                       });

                      if (result && !result.success) {
                        toast.error("Failed to Seal Vision", {
                          description: "The Director could not persist your choice to the cloud. Please try again."
                        });
                        return;
                      }

                      // Only upon successful persistence, transition global states and advance UI stage
                      globalActions.setSelectedVision(type as any, label);
                      globalActions.setIsReviewing(false);
                      globalActions.setReviewDrafts([]); // Clear drafts after selection
                      mentorContext?.closeOverlay();
                      setProductionStage?.(1); 
                    }} 
                    onPreview={(draft) => setSelectedDraftForPreview(draft)}
                    selectedText={description || ''}
                    originalHook={polishedOriginalHook || description}
                  />
                ) : (
                  <div className={cn(
                    "act-1-content transition-all duration-500",
                    isProductionLocked && (data?.productionStage || 0) >= 1 && "border border-amber-500/30 bg-amber-950/10 backdrop-blur-md rounded-[2.5rem] p-8 lg:p-12 shadow-[0_0_50px_rgba(245,158,11,0.05)] relative overflow-hidden"
                  )}>
                    {isProductionLocked && (data?.productionStage || 0) >= 1 && (
                      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500/0 via-amber-500/60 to-amber-500/0" />
                    )}
                    {isProductionLocked && (data?.productionStage || 0) >= 1 && (
                      <div className="mb-8 flex items-center justify-between bg-amber-500/10 border border-amber-500/20 rounded-2xl px-6 py-4 backdrop-blur-sm">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-amber-500/20 rounded-lg border border-amber-500/30 text-amber-400">
                            <Lock className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-[11px] font-black text-amber-400 uppercase tracking-[0.2em]">Picture Lock Active</div>
                            <div className="text-[10px] text-amber-500/70 font-sans tracking-wide">Act I has been sealed. Modifications are locked to preserve Fusion Protocol sync.</div>
                          </div>
                        </div>
                        <div className="text-[9px] font-mono text-amber-500/40 uppercase tracking-widest hidden md:block">
                          Engine V6.5 LOCK
                        </div>
                      </div>
                    )}
                    {/* Centered Scriptorium Content */}
                    <div className="flex-1 flex flex-col justify-start space-y-16">
                  <div className="space-y-6">
                    <div className="space-y-2 relative">
                      {mentorActive && productionStage === 0 && (
                        <MentorshipHotspot 
                          number={1} 
                          label="Title your Remembrance" 
                          hotspotId="HS_ACT1_MENTOR_STEP1"
                          isAct1Guard={true}
                          isCompleted={Boolean(title && title.trim().length > 0)}
                          className="-top-8 -left-8" 
                        />
                      )}
                      <span className="text-[10px] font-black text-emerald-400/40 uppercase tracking-[0.4em] ml-1 flex items-center">
                        Title <RequiredIndicator />
                      </span>
                      <input 
                        type="text"
                        id="catalyst-title"
                        lang="en-GB"
                        spellCheck={true}
                        value={title}
                        onChange={(e) => { setTitle(e.target.value); onActivity?.(); }}
                        onFocus={() => { setLastFocusedField('title'); onActivity?.(); }}
                        placeholder="GIVE YOUR MEMORY A CINEMATIC TITLE..."
                        readOnly={isProductionLocked}
                        className={cn(
                          "w-full bg-transparent border-none text-2xl sm:text-3xl xl:text-5xl font-serif text-white/90 placeholder:text-white/5 focus:outline-none focus:ring-0 italic transition-all cursor-[inherit]",
                          isProductionLocked && "opacity-60 cursor-not-allowed"
                        )}
                      />
                    </div>

                    {/* MEMORY ORIGIN & CONTEXT (Act I Metadata) */}
                    <div className="pt-8 border-t border-white/5 space-y-12 relative">
                       <div className="flex items-center gap-6">
                         <div className="px-5 py-1.5 bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-[0.4em] rounded-full shadow-[0_5px_15px_rgba(16,185,129,0.3)]">
                            Memory
                         </div>

                         {/* STUDIO MENTOR (PERSISTENT LIFELINE) */}
                         <TooltipProvider>
                           <Tooltip>
                             <TooltipTrigger asChild>
                               <span className="inline-block">
                                 <motion.button 
                                   whileHover={{ scale: 1.05 }}
                                   whileTap={{ scale: 0.95 }}
                                   onClick={() => onToggleMentor?.(true)}
                                   className={cn(
                                     "px-5 py-1.5 rounded-full border transition-all flex items-center gap-2 relative group/mentor pointer-events-auto",
                                     mentorActive 
                                       ? "bg-emerald-500 border-emerald-400 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]" 
                                       : "bg-white/5 border-white/10 text-white/40 hover:text-white hover:border-white/20"
                                   )}
                                 >
                                   <UserCircle className={cn("w-3.5 h-3.5", mentorActive && "animate-pulse")} />
                                   <span className="text-[9px] font-black uppercase tracking-[0.3em]">Mentor</span>
                                   {mentorActive && (
                                     <span className="absolute -top-1 -right-1 w-2 h-2 bg-amber-400 rounded-full shadow-[0_0_8px_rgba(251,191,36,0.6)] animate-pulse" />
                                   )}
                                 </motion.button>
                               </span>
                             </TooltipTrigger>
                             <TooltipContent side="bottom" className="bg-slate-900 border-white/10 text-[9px] font-black tracking-widest uppercase py-2 px-3">
                                Invoke the Lifeline
                             </TooltipContent>
                           </Tooltip>
                          </TooltipProvider>

                          <div className="h-px flex-1 bg-gradient-to-r from-emerald-500/30 to-transparent" />
                        </div>

                                                <MemoryCoordinatesBar
                          location={location}
                          country={country}
                          day={day}
                          month={month}
                          year={year}
                          narratorAgeAtTime={narratorAgeAtTime}
                          onChangeLocation={(loc) => {
                            setLocation(loc);
                            onActivity?.();
                          }}
                          onChangeCountry={(c) => {
                            setCountry(c);
                            onActivity?.();
                          }}
                          onChangeDay={(d) => {
                            setDay(d);
                            onActivity?.();
                          }}
                          onChangeMonth={(m) => {
                            setMonth(m);
                            onActivity?.();
                          }}
                          onChangeYear={(y) => {
                            setYear(y);
                            onActivity?.();
                          }}
                          onChangeAge={(newAge) => {
                            setNarratorAgeAtTimeLocal(newAge);
                            setGlobalNarratorAgeAtTime(newAge);
                            onActivity?.();
                          }}
                          isProductionLocked={isProductionLocked}
                          onActivity={onActivity}
                          onFocusField={() => setLastFocusedField('metadata')}
                          onBlurField={() => {
                            void flush();
                          }}
                          variant="soundstage"
                        />
                        <div className="flex flex-wrap gap-x-8 xl:gap-x-16 gap-y-6 xl:gap-y-10 pl-2 relative z-[1000]">
                        {/* Narrative Scope */}
                        <div className="space-y-4 pointer-events-auto">
                          <span className="text-[11px] font-black text-emerald-400/70 uppercase tracking-[0.4em] flex items-center">
                            Narrative Scope <Info className="w-3 h-3 ml-2 opacity-40" />
                          </span>
                          <ScopeToggleGroup 
                            value={timeframeScope}
                            onChange={(v) => { 
                              setTimeframeScopeLocal(v); 
                              setGlobalTimeframeScope(v);
                              onActivity?.(); 
                            }}
                            durationQuantity={durationQuantity}
                            onDurationChange={(v) => {
                              setDurationQuantityLocal(v);
                              setGlobalDurationQuantity(v);
                              onActivity?.();
                            }}
                            durationUnit={durationUnit}
                            onUnitChange={(v) => {
                              setDurationUnitLocal(v);
                              setGlobalDurationUnit(v);
                              onActivity?.();
                            }}
                            disabled={isProductionLocked}
                          />
                        </div>
                      </div>
                    </div>

                  <div className="relative group">
                    {/* Instrument Watermark */}
                    {modality && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden opacity-[0.02] mix-blend-screen transition-all duration-1000">
                        {modality === 'pen' ? (
                          <PenTool className="w-64 h-64 -rotate-12 text-sky-400" strokeWidth={0.5} />
                        ) : (
                          <Mic className="w-64 h-64 -rotate-12 text-amber-400" strokeWidth={0.5} />
                        )}
                      </div>
                    )}

                    <div id="catalyst-hook" className="relative z-10 space-y-6 sm:space-y-8 w-full min-w-0">
                      <div className="flex items-center justify-between w-full min-w-0">
                        <div className="flex items-center gap-4 w-full min-w-0">
                            <div className="flex flex-col gap-2 relative w-full min-w-0">
                              {mentorActive && productionStage === 0 && (
                                <MentorshipHotspot 
                                  number={2} 
                                  label="Cast the Story Hook" 
                                  hotspotId="HS_ACT1_MENTOR_STEP2"
                                  isAct1Guard={true}
                                  isCompleted={Boolean(description && description.trim().length > 20)}
                                  className="top-full mt-4 left-0" 
                                />
                              )}
                              <h3 className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em] flex items-center justify-between gap-4 w-full flex-wrap">
                                <div className="flex items-center gap-3 flex-wrap">
                                  <span>Story Hook <RequiredIndicator /></span>
                                  
                                  {/* AI PROVENANCE BADGE */}
                                  <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[8px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.1)]">
                                    <Sparkles className="w-3 h-3 text-emerald-400" />
                                    <span>
                                      {(data?.activeVisionLabel || data?.activeVision || selectedVision?.label)
                                        ? `🎬 CINEMATIC WEAVE: ${(data?.activeVisionLabel || data?.activeVision || selectedVision?.label || 'THE FLOW').toUpperCase().replace(/-/g, ' ')}`
                                        : (prose && originalHook && prose !== originalHook)
                                          ? '✨ ENHANCED BY MEMORY WEAVER AI'
                                          : '✍️ AUTHENTIC USER SPARK'}
                                    </span>
                                  </div>

                                  {/* VIEW ORIGINAL SPARK TRIGGER BUTTON */}
                                  {(originalHook || description) && (
                                    <button
                                      type="button"
                                      data-hotspot-id="HS_ACT1_VIEW_ORIGINAL_SPARK_BTN"
                                      onClick={() => setShowOriginalSparkModal(true)}
                                      className="px-3 py-1.5 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-400 text-[8px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-[0_0_15px_rgba(56,189,248,0.1)] transition-all cursor-pointer"
                                      title="Compare raw original spark text against enhanced monologue"
                                    >
                                      <Eye className="w-3 h-3 text-sky-400" />
                                      <span>View Original Spark</span>
                                    </button>
                                  )}
                                </div>
                                
                                <div className="flex items-center gap-2 pointer-events-auto">
                                  {isProductionLocked && (
                                    <TooltipProvider>
                                      <Tooltip delayDuration={0}>
                                        <TooltipTrigger asChild>
                                          <span className="inline-block">
                                            <motion.button
                                              data-hotspot-id="HS_ACT2_RELEASE_LOCK_BTN"
                                              initial={{ opacity: 0, scale: 0.9 }}
                                              animate={{ opacity: 1, scale: 1 }}
                                              whileHover={{ scale: 1.05 }}
                                              whileTap={{ scale: 0.95 }}
                                              onClick={() => setShowUnlockConfirm(true)}
                                              className="px-4 py-2 bg-amber-500/20 border border-amber-500/50 hover:bg-amber-500/30 text-amber-400 text-[9px] font-black uppercase tracking-widest rounded-full flex items-center gap-3 shadow-[0_0_20px_rgba(245,158,11,0.2)] transition-all animate-pulse hover:animate-none"
                                            >
                                              <Lock className="w-3 h-3" />
                                              Release Draft Lock
                                            </motion.button>
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="bg-amber-950 border-amber-500/30 text-amber-100 text-[10px] font-bold tracking-widest uppercase py-3 px-4 mb-2 max-w-[280px] shadow-2xl">
                                          <div className="space-y-2">
                                            <p className="flex items-center gap-2">
                                              <AlertCircle className="w-3 h-3 text-amber-400" />
                                              DRAFT LOCK ACTIVE
                                            </p>
                                            <p className="text-[8px] opacity-70 normal-case font-normal leading-relaxed">
                                              Draft prose is sealed to protect your text during AI synthesis. Release this lock to enable manual text editing.
                                            </p>
                                          </div>
                                        </TooltipContent>
                                      </Tooltip>
                                    </TooltipProvider>
                                  )}

                                  <AlertDialog open={showUnlockConfirm} onOpenChange={setShowUnlockConfirm}>
                                    <AlertDialogContent className="bg-slate-950/90 backdrop-blur-3xl border border-amber-500/20 max-w-md p-8 shadow-[0_0_50px_rgba(245,158,11,0.1)]">
                                      <AlertDialogHeader className="space-y-4">
                                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-2 mx-auto sm:mx-0">
                                          <Lock className="w-6 h-6 text-amber-400" />
                                        </div>
                                        <AlertDialogTitle className="text-2xl font-headline text-white italic">
                                          Release Draft Lock?
                                        </AlertDialogTitle>
                                        <AlertDialogDescription className="text-white/60 text-sm leading-relaxed">
                                          Warning: Releasing the lock will re-enable manual text editing in the Scriptorium.
                                          <br /><br />
                                          Are you sure you want to proceed with manual control?
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter className="mt-8 gap-3">
                                        <AlertDialogCancel className="bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:text-white rounded-xl px-6 py-2 h-auto text-[10px] font-black uppercase tracking-widest transition-all">
                                          Cancel
                                        </AlertDialogCancel>
                                        <AlertDialogAction 
                                          onClick={async () => {
                                            console.log("[MemoryForm] Unlock confirmed. Capturing prose snapshot...");
                                            // Capture current prose at unlock time for unchanged-content re-lock guard
                                            unlockedAtProseSnapshot.current = prose || description || '';
                                            setGlobalLocked(false);
                                            await flush({ isProductionLocked: false });
                                            update({ isProductionLocked: false });
                                            setShowUnlockConfirm(false);
                                            toast.success("Draft Lock Released", {
                                              description: "Manual text control in the Scriptorium is now enabled. Re-lock when done."
                                            });
                                          }}

                                          className="bg-amber-500 hover:bg-amber-400 text-black rounded-xl px-8 py-2 h-auto text-[10px] font-black uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:scale-105 active:scale-95"
                                        >
                                          Confirm Release
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>

                                  {/* SIDE-BY-SIDE SPARK COMPARISON MODAL */}
                                  <AlertDialog open={showOriginalSparkModal} onOpenChange={setShowOriginalSparkModal}>
                                    <AlertDialogContent className="bg-slate-950/95 backdrop-blur-3xl border border-sky-500/30 max-w-3xl p-8 shadow-[0_0_50px_rgba(56,189,248,0.15)] rounded-[2rem]">
                                      <AlertDialogHeader className="space-y-3">
                                        <div className="flex items-center gap-3">
                                          <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
                                            <Eye className="w-5 h-5" />
                                          </div>
                                          <div>
                                            <AlertDialogTitle className="text-xl font-headline text-white italic">
                                              Original Spark vs. Enhanced Monologue
                                            </AlertDialogTitle>
                                            <AlertDialogDescription className="text-white/60 text-xs tracking-wide font-sans">
                                              Compare your authentic raw recollection against the AI-synthesised monologue.
                                            </AlertDialogDescription>
                                          </div>
                                        </div>
                                      </AlertDialogHeader>

                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-6">
                                        {/* Original Spark (Raw Input) */}
                                        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
                                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-400 flex items-center gap-1.5">
                                              ✍️ Original Spark (Raw Input)
                                            </span>
                                            <span className="text-[8px] font-mono text-white/40">USER PROMPT</span>
                                          </div>
                                          <p className="text-xs text-white/80 leading-relaxed italic font-serif max-h-60 overflow-y-auto custom-scrollbar">
                                            "{originalHook || description || 'No raw prompt stashed.'}"
                                          </p>
                                        </div>

                                        {/* Enhanced Monologue (Active Weave) */}
                                        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-5 space-y-3">
                                          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400 flex items-center gap-1.5">
                                              🎬 Active Monologue (Synthesised)
                                            </span>
                                            <span className="text-[8px] font-mono text-emerald-400/60">
                                              {(data?.activeVisionLabel || data?.activeVision || selectedVision?.label || 'THE WEAVE').toUpperCase()}
                                            </span>
                                          </div>
                                          <p className="text-xs text-white/90 leading-relaxed font-sans max-h-60 overflow-y-auto custom-scrollbar">
                                            "{prose || description || originalHook || ''}"
                                          </p>
                                        </div>
                                      </div>

                                      <AlertDialogFooter className="gap-3 flex items-center justify-between flex-wrap">
                                        <button
                                          type="button"
                                          data-hotspot-id="HS_ACT1_RESTORE_PREVIOUS_TAKE_BTN"
                                          onClick={() => {
                                            const rawText = originalHook || description || '';
                                            if (rawText) {
                                              setDescription(rawText);
                                              setOriginalHook(rawText);
                                              const newBlocks: ScriptBlock[] = [{ id: crypto.randomUUID(), text: rawText, type: 'beat', catalysts: [] }];
                                              setScriptBlocks(newBlocks);
                                              flush({ description: rawText, prose: rawText, originalHook: rawText });
                                              toast.success("Original Spark Restored", { description: "Reverted active Scriptorium text to raw user prompt." });
                                            }
                                            setShowOriginalSparkModal(false);
                                          }}
                                          className="px-5 py-3 rounded-full font-black text-[10px] uppercase tracking-[0.2em] bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all flex items-center gap-2 cursor-pointer"
                                        >
                                          <RotateCcw className="w-3.5 h-3.5" />
                                          <span>Restore Original Spark</span>
                                        </button>

                                        <AlertDialogCancel
                                          onClick={() => setShowOriginalSparkModal(false)}
                                          className="bg-white/10 hover:bg-white/20 text-white border-white/10 rounded-full text-xs font-bold uppercase tracking-wider px-6"
                                        >
                                          Close View
                                        </AlertDialogCancel>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                  
                                  <button 
                                    onClick={() => setIsArchiveOpen(true)}
                                    className="px-3 py-1 bg-white/5 border border-white/10 hover:bg-white/10 text-white/40 hover:text-white text-[8px] font-black uppercase tracking-widest rounded-full flex items-center gap-2 transition-all"
                                  >
                                    <History className="w-2.5 h-2.5" />
                                    Archive
                                  </button>

                                  {/* RESET DRAFT TRIGGER BUTTON (Ticket MW-272) */}
                                  <button 
                                    type="button"
                                    data-hotspot-id="HS_ACT1_RESET_DRAFT_BTN"
                                    onClick={() => setShowResetDraftModal(true)}
                                    disabled={isResetDisabled}
                                    className={cn(
                                      "px-3.5 py-1.5 rounded-full flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest transition-all",
                                      isResetDisabled 
                                        ? "opacity-35 cursor-not-allowed border border-stone-800 bg-stone-900/40 text-stone-500" 
                                        : "bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 hover:border-amber-400 text-amber-300 hover:text-amber-100 shadow-[0_0_15px_rgba(245,158,11,0.15)] hover:scale-105 active:scale-95 cursor-pointer"
                                    )}
                                    title={resetEligibility.reason || "Reset manuscript and unselected takes to clean slate"}
                                  >
                                    <RotateCcw className={cn("w-3 h-3", isResetDisabled ? "text-stone-500" : "text-amber-400")} />
                                    <span>Reset Draft</span>
                                  </button>
                                </div>
                                
                                {(() => {
                                  if (typeof window === 'undefined') return null;
                                  const id = data?.id || data?.promptId || 'unknown';
                                  const backup = localStorage.getItem(`mw_draft_${canonicalSceneId}`) ||
                                                localStorage.getItem(`mw_draft_${id}`) ||
                                                localStorage.getItem(`draft_hook_${canonicalSceneId}`) ||
                                                localStorage.getItem(`draft_hook_${id}`) || 
                                                localStorage.getItem('draft_hook_unknown');
                                  const currentDesc = description || '';
                                  
                                  const isDefault = !currentDesc.trim() || 
                                                  currentDesc.includes("Your birthplace, family roots") || 
                                                  currentDesc.includes("Enter the core of your memory") ||
                                                  currentDesc.includes("Select a prompt to begin") ||
                                                  currentDesc.includes("Select a Sensory Seed") ||
                                                  currentDesc.length < 50; // Threshold for "lost" script
                                  
                                  // If we have a backup and it's meaningfully different/longer than current default
                                  const hasSignificantBackup = backup && backup.length > currentDesc.length && backup.length > 50;

                                  if (hasSignificantBackup && isDefault) {
                                    return (
                                      <motion.button
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        whileHover={{ scale: 1.02 }}
                                        whileTap={{ scale: 0.98 }}
                                        onClick={() => {
                                          console.log("[MemoryForm] Executing manual recovery from button...");
                                          setDescription(backup!);
                                          setProse(backup!);
                                          toast.success("Script Restored", {
                                            description: "We've re-anchored your lost prose from the local black box.",
                                            icon: <Sparkles className="w-4 h-4" />
                                          });
                                        }}
                                        className="ml-4 px-4 py-2 bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 text-emerald-300 text-[9px] font-black uppercase tracking-[0.2em] rounded-lg flex items-center gap-2 transition-all shadow-[0_0_20px_rgba(16,185,129,0.1)] group/restore"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5 group-hover/restore:rotate-[-45deg] transition-transform" />
                                        Restore Lost Script?
                                      </motion.button>
                                    );
                                  }
                                  return null;
                                })()}
                              </h3>
                              
                              {/* Director's Lexicon (Interactive Golden Trio Counters) */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-2 flex-wrap"
                              >
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    scrollToStoryHookAnchor('soundscape');
                                  }}
                                  disabled={act1SensoryCounts.soundscape.count === 0}
                                  className={cn(
                                    "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-bold transition-all",
                                    act1SensoryCounts.soundscape.count > 0
                                      ? "bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(56,189,248,0.15)]"
                                      : "bg-white/5 border-white/5 text-white/30 cursor-default"
                                  )}
                                  title={act1SensoryCounts.soundscape.count > 0 ? `Jump to Soundscape anchor "${act1SensoryCounts.soundscape.word}"` : "No soundscape anchors detected"}
                                >
                                  <Headphones className="w-3 h-3 text-sky-400" />
                                  <span>Soundscape ({act1SensoryCounts.soundscape.count})</span>
                                </button>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    scrollToStoryHookAnchor('visual');
                                  }}
                                  disabled={act1SensoryCounts.visual.count === 0}
                                  className={cn(
                                    "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-bold transition-all",
                                    act1SensoryCounts.visual.count > 0
                                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                                      : "bg-white/5 border-white/5 text-white/30 cursor-default"
                                  )}
                                  title={act1SensoryCounts.visual.count > 0 ? `Jump to Visual anchor "${act1SensoryCounts.visual.word}"` : "No visual anchors detected"}
                                >
                                  <Eye className="w-3 h-3 text-emerald-400" />
                                  <span>Visual ({act1SensoryCounts.visual.count})</span>
                                </button>
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    scrollToStoryHookAnchor('aroma');
                                  }}
                                  disabled={act1SensoryCounts.aroma.count === 0}
                                  className={cn(
                                    "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-bold transition-all",
                                    act1SensoryCounts.aroma.count > 0
                                      ? "bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.15)]"
                                      : "bg-white/5 border-white/5 text-white/30 cursor-default"
                                  )}
                                  title={act1SensoryCounts.aroma.count > 0 ? `Jump to Aroma anchor "${act1SensoryCounts.aroma.word}"` : "No aroma anchors detected"}
                                >
                                  <Coffee className="w-3 h-3 text-amber-400" />
                                  <span>Aroma ({act1SensoryCounts.aroma.count})</span>
                                </button>
                              </div>
                            </div>
                          </div>
                           
                           {/* Vocal Command Console */}
                           {modality === 'voice' && productionStage === 0 && (
                             <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full backdrop-blur-sm shadow-[0_0_15px_rgba(251,191,36,0.1)]">
                               <button 
                                 onClick={(e) => {
                                   e.preventDefault();
                                   if (isListening && isDictating) {
                                      stopListening();
                                      setIsDictating(false);
                                   } else {
                                      startListening();
                                      setIsDictating(true);
                                   }
                                 }}
                                 className={cn("p-1.5 rounded-full transition-all flex items-center gap-2", 
                                   isListening && isDictating ? "text-amber-400 bg-amber-500/20" : "text-amber-500/40 hover:text-amber-400 hover:bg-amber-500/10"
                                 )}
                               >
                                 <Mic className={cn("w-3 h-3", isListening && isDictating && "animate-pulse")} />
                                 <span className="text-[8px] font-black uppercase tracking-widest">
                                   {isListening && isDictating ? "Recording" : "Paused"}
                                 </span>
                               </button>
                               
                               <div className="w-px h-3 bg-amber-500/20 mx-1" />
                               
                               <button 
                                 onClick={(e) => { e.preventDefault(); setModality('pen'); }}
                                 title="Switch to Pen Mode"
                                 className="p-1.5 rounded-full hover:bg-amber-500/20 text-amber-500/40 hover:text-amber-400 transition-all flex items-center gap-2"
                               >
                                 <Square className="w-2 h-2" fill="currentColor" />
                                 <span className="text-[8px] font-black uppercase tracking-widest">Off</span>
                               </button>
                             </div>
                           )}

                        {/* AI POLISH BUTTON (Act I Ceremony) */}
                        {!isCleanMode && (
                          <button 
                            onClick={() => handlePolishDescription()}
                            disabled={!isDescReady || isPolishingDesc}
                          className={cn(
                            "group relative flex items-center gap-3 px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] transition-all border overflow-hidden",
                            isDescReady 
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20" 
                              : "bg-white/10 text-white/80 border-white/10 grayscale",
                            highlightClarity && "animate-pulse border-emerald-400/60 shadow-[0_0_25px_rgba(16,185,129,0.4)] bg-emerald-500/20 text-emerald-400"
                          )}
                        >
                           {/* Charge Glow Overlay */}
                           {isDescReady && (
                             <motion.div 
                               className="absolute inset-0 bg-gradient-to-r from-emerald-500/0 via-emerald-500/10 to-emerald-500/0"
                               initial={{ x: '-100%' }}
                               animate={{ x: ['-100%', '200%'] }}
                               transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                             />
                           )}

                           {isPolishingDesc ? (
                             <Loader2 className="w-3 h-3 animate-spin" />
                           ) : (
                             <Wand2 className={cn("w-3 h-3 transition-transform", isDescReady && "group-hover:rotate-12")} />
                           )}
                           
                           <span className="relative z-10">
                             {isPolishingDesc ? 'Polishing...' : isDescReady ? 'Apply AI Polish' : `Clarity ${descCharge}%`}
                           </span>

                           {isDescReady && !isPolishingDesc && (
                             <motion.div 
                               className="absolute inset-0 rounded-full border border-emerald-500/50"
                               initial={{ scale: 1, opacity: 0.5 }}
                               animate={{ scale: [1, 1.1], opacity: [0.5, 0] }}
                               transition={{ duration: 1.5, repeat: Infinity }}
                             />
                           )}
                        </button>
                        )}
                      </div>
                    </div>
                  </div>
                      
                      <div className="relative group">
                        {/* THE WHISPER BAR: Cinematic Context */}
                        <div className="absolute -top-10 left-0 right-0 flex justify-center pointer-events-none">
                          <AnimatePresence mode="wait">
                            {activeWhisper ? (
                              <motion.div 
                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                                className={cn(
                                  "px-4 py-1.5 rounded-full border backdrop-blur-md flex items-center gap-2 shadow-lg",
                                  activeWhisper.type === 'visual' ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" :
                                  activeWhisper.type === 'aroma' ? "bg-amber-500/10 border-amber-500/30 text-amber-400" :
                                  activeWhisper.type === 'soundscape' ? "bg-sky-500/10 border-sky-500/30 text-sky-400" :
                                  "bg-red-500/10 border-red-500/30 text-red-400"
                                )}
                              >
                                <div className="flex items-center gap-2 px-2 py-0.5 rounded-l-full bg-white/10 border-r border-white/10">
                                  <Sparkles className="w-2.5 h-2.5 animate-pulse" />
                                  <span className="text-[8px] font-black uppercase tracking-tighter">{activeWhisper.type}</span>
                                </div>
                                <span className="text-[9px] font-bold text-white/90 pr-2">
                                  {activeWhisper.reason}
                                </span>
                              </motion.div>
                            ) : (
                               <TooltipProvider>
                                 <Tooltip>
                                   <TooltipTrigger asChild>
                                     <span className="inline-block cursor-help">
                                       <motion.div 
                                         initial={{ opacity: 0 }}
                                         animate={{ opacity: 1 }}
                                         className="px-4 py-1.5 rounded-full border border-white/5 bg-white/5 text-white/20"
                                       >
                                         <span className="text-[9px] font-black uppercase tracking-[0.2em]">The Architect is listening...</span>
                                       </motion.div>
                                     </span>
                                   </TooltipTrigger>
                                   <TooltipContent side="top" className="bg-slate-900 border-white/10 text-[9px] font-black tracking-widest uppercase py-2 px-3">
                                      The AI Script Supervisor is analyzing your memory for sensory anchors in real-time.
                                   </TooltipContent>
                                 </Tooltip>
                               </TooltipProvider>
                            )}
                          </AnimatePresence>
                        </div>

                <AnimatePresence>
                  {lastAppliedType && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.2 }}
                      className={cn(
                        "absolute inset-0 z-50 pointer-events-none rounded-2xl border-2 flex items-center justify-center overflow-hidden",
                        lastAppliedType === 'aroma' ? "border-amber-500/50 bg-amber-500/5" :
                        lastAppliedType === 'soundscape' ? "border-sky-500/50 bg-sky-500/5" :
                        "border-emerald-500/50 bg-emerald-500/5"
                      )}
                    >
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex flex-col items-center gap-2"
                      >
                        <Sparkles className={cn(
                          "w-12 h-12",
                          lastAppliedType === 'aroma' ? "text-amber-400" :
                          lastAppliedType === 'soundscape' ? "text-sky-400" :
                          "text-emerald-400"
                        )} />
                        <span className={cn(
                          "text-xl font-headline italic tracking-wide",
                          lastAppliedType === 'aroma' ? "text-amber-400" :
                          lastAppliedType === 'soundscape' ? "text-sky-400" :
                          "text-emerald-400"
                        )}>
                          {isPolishingDesc ? `Synthesizing ${lastAppliedType}...` : `${lastAppliedType} Infused`}
                        </span>
                      </motion.div>
                      
                      {/* Ripple Effect */}
                      <motion.div 
                        initial={{ scale: 0, opacity: 0.5 }}
                        animate={{ scale: 4, opacity: 0 }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className={cn(
                          "absolute w-40 h-40 rounded-full border border-current",
                          lastAppliedType === 'aroma' ? "text-amber-500" :
                          lastAppliedType === 'soundscape' ? "text-sky-500" :
                          "text-emerald-500"
                        )}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div 
                        data-block-id="story-hook"
                        onClick={(e) => {
                          if (!storyHookRef.current) return;
                          const el = storyHookRef.current;
                          const len = el.value.length;
                          const trimLen = el.value.trimEnd().length;
                          if (e.target !== el) {
                            el.focus();
                            el.setSelectionRange(len, len);
                          } else if (el.selectionStart === el.selectionEnd && el.selectionStart >= trimLen) {
                            el.focus();
                            el.setSelectionRange(len, len);
                          }
                        }}
                        className={cn(
                          "relative transition-all duration-700 rounded-3xl p-4 sm:p-6 lg:p-8 mx-0 group/hook min-h-[180px] flex flex-col justify-between gap-6 cursor-text",
                          "hover:bg-white/[0.02] focus-within:bg-white/[0.04]",
                          "ring-1 ring-transparent focus-within:ring-white/10",
                          isSaturated && "ring-4 ring-amber-500/50 bg-amber-500/10 scale-[1.02] shadow-[0_0_60px_rgba(245,158,11,0.2)]",
                          isListening && isDictating && modality === 'voice' && productionStage === 0 && "shadow-[0_0_30px_rgba(251,191,36,0.15)] ring-1 ring-amber-500/30 bg-amber-500/5",
                          mentorActive && productionStage === 0 && "ring-2 ring-emerald-400/50 shadow-[0_0_50px_rgba(16,185,129,0.2)] bg-emerald-500/5 scale-[1.01]",
                          draggingCatalyst && "ring-2 ring-cyan-500/50 bg-cyan-500/5 shadow-[0_0_40px_rgba(6,182,212,0.15)] scale-[1.005]"
                        )}>
                        
                        {/* 0. DROP ZONE OVERLAY */}
                        <AnimatePresence>
                          {draggingCatalyst && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              className="absolute inset-0 z-50 rounded-3xl flex items-center justify-center bg-cyan-500/5 border-2 border-dashed border-cyan-400/30 backdrop-blur-[2px] pointer-events-none"
                            >
                              <div className="flex flex-col items-center gap-3">
                                <motion.div 
                                  animate={{ y: [0, -10, 0] }}
                                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                                  className="w-12 h-12 rounded-full bg-cyan-500/20 flex items-center justify-center border border-cyan-400/50"
                                >
                                  <Sparkles className="w-6 h-6 text-cyan-400" />
                                </motion.div>
                                <span className="text-[10px] font-black uppercase tracking-[0.4em] text-cyan-400 drop-shadow-glow">
                                  {appliedCatalysts.includes(draggingCatalyst as any) 
                                    ? "Sensory Saturation Reached" 
                                    : `Drop to Anchor ${draggingCatalyst.toUpperCase()}`}
                                </span>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        {/* 1. THE UNIFIED APEX LAYER (V4.6) */}
                        <div className="relative pointer-events-auto">
                          <SentenceWrapper 
                             ref={setStoryHookRef}
                             block={{ id: 'story-hook', text: description, type: 'hook' }} 
                             isActive={productionStage === 0}
                             hideAnchors={false}
                             onUpdate={(text: string) => {
                               setDescription(text);
                               broadcastDesktopScript(text);
                               onActivity?.(); // Reset idle timer
                               // Update first script block title if it's the story hook
                               if (scriptBlocks.length > 0) {
                                 const updatedBlocks = [...scriptBlocks];
                                 updatedBlocks[0] = { ...updatedBlocks[0], text };
                                 setScriptBlocks(updatedBlocks);
                               }
                             }}
                             onFocus={() => setLastFocusedField('description')}
                             onBlur={(e: any) => {
                               handleCaretUpdate(e);
                               setLastFocusedField(null);
                             }}
                             readOnly={isProductionLocked}
                             actions={globalActions}
                           />
                        </div>
                        {isListening && isDictating && interimTranscript && (
                          <div className="absolute bottom-4 left-4 right-4 p-4 bg-amber-500/10 border-t border-amber-500/20 text-amber-400 font-mono italic text-lg animate-pulse backdrop-blur-md rounded-b-xl pointer-events-none">
                            {interimTranscript}
                          </div>
                        )}

                        {/* ACT I INSTRUMENTS TRAY: Sensory Palette Key & Modality Counters */}
                        {!isCleanView && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="pt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-4 cursor-default"
                          >
                            <div
                              data-testid="sensory-palette-key"
                              className="flex items-center gap-2 p-2 sm:p-2.5 rounded-2xl bg-slate-900/60 border border-white/10 backdrop-blur-md shadow-lg flex-wrap"
                            >
                              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/40 pl-1.5 hidden sm:inline">
                                Sensory Key:
                              </span>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToStoryHookAnchor('soundscape');
                                }}
                                disabled={act1SensoryCounts.soundscape.count === 0}
                                className={cn(
                                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[10px] font-bold transition-all",
                                  act1SensoryCounts.soundscape.count > 0
                                    ? "bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(56,189,248,0.15)]"
                                    : "bg-white/5 border-white/5 text-white/20 cursor-default"
                                )}
                                title={act1SensoryCounts.soundscape.count > 0 ? `Jump to Soundscape anchor "${act1SensoryCounts.soundscape.word}"` : "No soundscape anchors detected"}
                              >
                                <Headphones className="w-3.5 h-3.5 text-sky-400" />
                                <span>Soundscape ({act1SensoryCounts.soundscape.count})</span>
                              </button>

                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToStoryHookAnchor('visual');
                                }}
                                disabled={act1SensoryCounts.visual.count === 0}
                                className={cn(
                                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[10px] font-bold transition-all",
                                  act1SensoryCounts.visual.count > 0
                                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.15)]"
                                    : "bg-white/5 border-white/5 text-white/20 cursor-default"
                                )}
                                title={act1SensoryCounts.visual.count > 0 ? `Jump to Visual anchor "${act1SensoryCounts.visual.word}"` : "No visual anchors detected"}
                              >
                                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Visual ({act1SensoryCounts.visual.count})</span>
                              </button>

                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToStoryHookAnchor('aroma');
                                }}
                                disabled={act1SensoryCounts.aroma.count === 0}
                                className={cn(
                                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[10px] font-bold transition-all",
                                  act1SensoryCounts.aroma.count > 0
                                    ? "bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20 active:scale-95 cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.15)]"
                                    : "bg-white/5 border-white/5 text-white/20 cursor-default"
                                )}
                                title={act1SensoryCounts.aroma.count > 0 ? `Jump to Aroma anchor "${act1SensoryCounts.aroma.word}"` : "No aroma anchors detected"}
                              >
                                <Coffee className="w-3.5 h-3.5 text-amber-400" />
                                <span>Aroma ({act1SensoryCounts.aroma.count})</span>
                              </button>
                            </div>

                            {/* SPEC-MW-178 (2A): Desktop Act I Scribe's Margin Toggle */}
                            <div className="flex items-center gap-3 font-mono text-xs">
                              <button
                                type="button"
                                data-testid="desktop-act1-toggle-scribes-margin-btn"
                                onClick={() => setIsDesktopMarginOpen((prev) => !prev)}
                                title={isDesktopMarginOpen ? "Close Scribe's Margin drawer" : "Open Scribe's Margin & Cadence HUD drawer"}
                                className={cn(
                                  "px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition cursor-pointer font-bold",
                                  isDesktopMarginOpen
                                    ? "bg-purple-500/25 text-purple-200 border-purple-400/80 shadow-sm shadow-purple-500/20"
                                    : "bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border-purple-500/30"
                                )}
                              >
                                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                                <span>
                                  {desktopScribeSuggestions.length > 0
                                    ? `✨ ${desktopScribeSuggestions.length} Scribe Note${desktopScribeSuggestions.length > 1 ? 's' : ''}`
                                    : '✨ Scribe Clean'}
                                </span>
                                <span className="text-[10px] text-purple-400/80 font-normal ml-0.5">
                                  {isDesktopMarginOpen ? '▲ Close' : '▼ Open Margin'}
                                </span>
                              </button>
                              <span className="text-[11px] text-stone-400 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-amber-400" />
                                <span>~{Math.max(desktopCadenceMetrics.estimatedSpokenSeconds, 0)}s spoken</span>
                              </span>
                            </div>

                            {isDesktopMarginOpen && (
                              <div className="w-full pt-2">
                                <ScribesMargin
                                  metrics={desktopCadenceMetrics}
                                  suggestions={desktopScribeSuggestions}
                                  scriptText={activeDesktopScript}
                                  onApplySuggestion={isProductionLocked ? undefined : handleDesktopApplySuggestion}
                                  onInsertCadenceMarker={isProductionLocked ? undefined : handleDesktopInsertMarker}
                                  onSplitBreathRun={isProductionLocked ? undefined : handleDesktopSplitBreathRun}
                                  onClearCadenceMarkers={isProductionLocked ? undefined : handleDesktopClearMarkers}
                                  variant="drawer"
                                  isOpen={isDesktopMarginOpen}
                                  onClose={() => setIsDesktopMarginOpen(false)}
                                  testIdPrefix="desktop-scribes-margin"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      
                      {/* SCRIPT SUPERVISOR HUD (Act I Enhancements) */}
                      <AnimatePresence>
                        {atmosphericSuggestions.length > 0 && productionStage === 0 && !isCleanView && (
                          <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ 
                              opacity: 1, 
                              y: 0,
                              boxShadow: onboardingJustClosed ? [
                                "0 0 0px rgba(16, 185, 129, 0)",
                                "0 0 30px rgba(16, 185, 129, 0.3)",
                                "0 0 0px rgba(16, 185, 129, 0)"
                              ] : "0 0 0px rgba(0,0,0,0)"
                            }}
                            transition={{ 
                              opacity: { duration: 0.4 },
                              y: { duration: 0.4 },
                              boxShadow: { duration: 2, repeat: Infinity, ease: "easeInOut" }
                            }}
                            className="p-5 sm:p-6 lg:p-8 mt-8 sm:mt-12 bg-zinc-900/50 border border-emerald-500/20 rounded-[2rem] backdrop-blur-xl relative overflow-hidden group"
                          >
                            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-transparent opacity-50" />
                            <div className="relative z-10 space-y-6">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 pointer-events-auto">
                                  <div className="w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20 group-hover:border-emerald-500/40 transition-all shrink-0">
                                    <History className="w-5 h-5 text-emerald-400" />
                                  </div>
                                  <div>
                                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white">Script Supervisor</h4>
                                    <p className="text-[10px] text-emerald-400 font-mono uppercase tracking-[0.2em]">Atmospheric Enhancements // READY</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/10 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  <span className="text-[10px] font-black text-zinc-300 uppercase tracking-widest whitespace-nowrap">Scene Clarity: HIGH</span>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 lg:gap-4">
                                {atmosphericSuggestions.map((suggestion, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() => {
                                      setDescription(prev => isUntouched ? suggestion : prev + "\n\n" + suggestion);
                                      setAtmosphericSuggestions(prev => prev.filter((_, i) => i !== idx));
                                      toast("Enhancement Applied", {
                                        description: "Added to your Story Hook.",
                                        icon: <Sparkles className="w-4 h-4 text-emerald-400" />
                                      });
                                    }}
                                    className="text-left p-4 bg-black/40 border border-white/5 rounded-2xl hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all group/sug"
                                  >
                                    <div className="flex items-center gap-2 mb-2">
                                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 group-hover/sug:text-emerald-300" />
                                      <span className="text-[10px] font-black text-emerald-400/90 uppercase tracking-widest group-hover/sug:text-emerald-300">Take {idx + 1}</span>
                                    </div>
                                    <p className="text-xs text-zinc-300 group-hover/sug:text-white transition-colors leading-relaxed italic">
                                      "{suggestion}"
                                    </p>
                                  </button>
                                ))}
                              </div>
                              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                                <p className="text-xs text-zinc-200 font-medium tracking-wide">Click to weave these sensory anchors into your performance blueprint.</p>
                                <button onClick={() => setAtmosphericSuggestions([])} className="text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-rose-400 transition-colors whitespace-nowrap">Dismiss All</button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}

          {/* ACT 2: THE FULL NARRATIVE (Modern Editor) */}
          {productionStage === 1 && (
            <motion.div
              key="act-2"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="w-full max-w-[95vw] xl:max-w-screen-2xl mx-auto flex flex-col pt-4 pb-0 transition-all duration-500"
              >
                {/* Pinned Metadata Header */}
                <div className="mb-12">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 text-white/60 font-mono text-[10px] uppercase tracking-widest truncate max-w-md">
                      <Film className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                      <span className="truncate">{title || (data as any)?.title || 'Original Memory'}</span>
                    </div>
                    
                    {/* Compact Slate for Act II */}
                    <div className="flex items-center gap-8 px-6 py-2 bg-white/5 border border-white/10 rounded-full backdrop-blur-sm">
                        <div className="flex items-center gap-2">
                           <MapPin className="w-3 h-3 text-sky-400/50" />
                           <span className="text-[9px] font-black uppercase tracking-widest text-white/80">{location || 'UNTITLED LOCATION'}</span>
                           {country !== 'none' && country && (
                             <>
                               <span className="text-white/20 text-[9px]">/</span>
                               <span className="text-[9px] font-black uppercase tracking-widest text-white/60">{country}</span>
                             </>
                           )}
                        </div>
                        <div className="flex items-center gap-2">
                           <Calendar className="w-3 h-3 text-amber-400/50" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-white/80">
                              {day !== 'none' && day ? day : ''} {formatMonthShort(month)} {year !== 'none' && year ? year : 'UNDATED'}
                            </span>
                        </div>
                    </div>
                  </div>
                </div>
                {isExpanding || expansionError ? (
                  <div className="flex-1 flex flex-col items-center justify-center">
                    <SynthesizingOverlay 
                      title="Weaving Sensory Anchors"
                      subtitle="The AI Weaver is interlacing emotional resonance and atmospheric details into your scene blueprint."
                      error={expansionError}
                      onRetry={handleAIExpand}
                      sourceExcerpt={prose || description}
                      onCancel={() => {
                        setIsExpanding(false);
                        setExpansionError(null);
                      }}
                    />
                  </div>
                ) : (isReviewing || isReviewingSensory) ? (
                  <SelectionDeck 
                    drafts={
                      (reviewDrafts && reviewDrafts.length > 0) ? reviewDrafts :
                      ((data as any)?.reviewDrafts && (data as any)?.reviewDrafts.length > 0) ? (data as any).reviewDrafts :
                      ((data as any)?.productionTakes && (data as any)?.productionTakes.length > 0) ? (data as any).productionTakes :
                      ((aiTakes || (data as any)?.aiTakes) ? [
                        { type: 'original', title: 'The Official Record', visionType: 'The Official Record', cleanScript: stripScreenplayCues((aiTakes || (data as any)?.aiTakes)?.direct || prose || description || "") },
                        { type: 'poetic', title: 'The Soul-Print', visionType: 'The Soul-Print', cleanScript: stripScreenplayCues((aiTakes || (data as any)?.aiTakes)?.poetic || "") },
                        { type: 'nostalgic', title: 'The Atmospheric Weave', visionType: 'The Atmospheric Weave', cleanScript: stripScreenplayCues((aiTakes || (data as any)?.aiTakes)?.nostalgic || "") },
                        { type: 'cinematic', title: 'The Flow', visionType: 'The Flow', cleanScript: stripScreenplayCues((aiTakes || (data as any)?.aiTakes)?.cinematic || (aiTakes || (data as any)?.aiTakes)?.nostalgic || "") },
                        { type: 'master', title: 'The Memory Weave', visionType: 'The Memory Weave', cleanScript: stripScreenplayCues((aiTakes || (data as any)?.aiTakes)?.master || (aiTakes || (data as any)?.aiTakes)?.poetic || "") }
                      ] : [])
                    } 
                    onBackToEditor={async () => {
                      setIsReviewingSensory(false);
                      globalActions.setIsReviewing(false);
                      setGlobalLocked(false);
                      setProductionStage?.(0);
                      globalActions.setStage(0);
                      await flush({
                        isReviewing: false,
                        isProductionLocked: false,
                        productionStage: 0
                      });
                    }}
                    onSelect={async (text, type, label, structured) => {
                      const blocks: ScriptBlock[] = [
                        { id: crypto.randomUUID(), text: text, type: 'beat', catalysts: [] }
                      ];
                      setScriptBlocks(blocks);
                      // Rule 12: Synchronously flip state flags for zero-latency UI transition
                      setIsReviewingSensory(false);
                      globalActions.setIsReviewing(false);
                      globalActions.setSelectedVision(type as any, label);
                      globalActions.setSelectedTake(text || '');
                      
                      // Rule 14: Story Hook Fallback & Text Preservation Hierarchy
                      // Synchronise description to match prose so placeholders never survive
                      setDescription(text || '');
                      setProse(text || '');
                      if (structured) {
                        setStructuredScript(structured);
                      }
                      setGlobalLocked(true);
                      const preservedTakes =
                        (reviewDrafts && reviewDrafts.length > 0)
                          ? reviewDrafts
                          : ((data as any)?.reviewDrafts && (data as any).reviewDrafts.length > 0)
                            ? (data as any).reviewDrafts
                            : ((data as any)?.productionTakes || []);
                      globalActions.setReviewDrafts([]);

                      await flush({
                        prose: text,
                        description: text,
                        structuredScript: structured || undefined,
                        scriptBlocks: blocks,
                        activeVision: type,
                        activeVisionLabel: label,
                        isReviewing: false,
                        isProductionLocked: true,
                        reviewDrafts: [],
                        productionTakes: preservedTakes
                      });
                      
                      toast.success("Sensory Weave Sealed", {
                        description: `The Scriptorium has been updated with ${label}.`
                      });
                    }}
                    onPreview={(draft) => setSelectedDraftForPreview(draft)}
                    selectedText={scriptBlocks.map(b => b.text).join(' ')}
                    originalHook={originalHook || description}
                  />
                ) : (
                  /* Centered Editor Content */
                  <div className="flex-1 flex flex-col justify-start space-y-12">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-8">
                      <div className="flex flex-wrap items-center gap-3 md:gap-6">
                        <h2 className="text-4xl font-serif text-white/90 italic flex items-center">
                          Script & Dialogue <RequiredIndicator />
                        </h2>
                        {isProductionLocked && (data?.activeVisionLabel || data?.activeVision) && (
                          <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[8px] font-black uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.1)] animate-fade-in whitespace-nowrap">
                            <span className="opacity-40">
                              {isSensory ? "🎬 SENSORY WEAVE:" : "🎬 ESTHETIC CUT:"}
                            </span>
                            <span className="font-bold text-[9px]">
                              {(data?.activeVisionLabel || data?.activeVision || '').replace(/-/g, ' ')}
                            </span>
                          </div>
                        )}
                      </div>
                      {isSensory ? (
                        <div className="px-8 py-3.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-[0.15em] rounded-2xl flex items-center gap-3 shadow-[0_0_20px_rgba(245,158,11,0.05)] select-none animate-fade-in">
                          <Lock className="w-4 h-4 text-amber-400 animate-pulse" />
                          <span>Sensory Sealed</span>
                        </div>
                      ) : (
                        <button 
                          data-hotspot-id="HS_ACT2_SYNTHESIZE_BTN"
                          onClick={() => {
                            if (aiTakes) {
                              setIsReviewingSensory(true);
                            } else {
                              handleAIExpand();
                            }
                          }}
                          disabled={isExpanding}
                          className="group relative flex items-center gap-4 px-10 py-4 bg-white/5 hover:bg-white/10 rounded-2xl border border-white/10 transition-all overflow-hidden"
                        >
                           <div className="absolute inset-0 bg-gradient-to-r from-sky-500/10 to-indigo-500/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                           <Sparkles className="w-5 h-5 text-sky-400 group-hover:rotate-12 transition-transform" />
                           <span className="text-[11px] font-black text-white uppercase tracking-[0.2em] relative z-10">Synthesise Sensory Weave</span>
                        </button>
                      )}
                    </div>

                    <div className={cn(
                      "relative scriptorium-fade min-h-[600px] transition-all duration-700 rounded-[2.5rem]",
                      mentorActive && productionStage === 1 && "ring-2 ring-emerald-400/50 shadow-[0_0_50px_rgba(16,185,129,0.2)] bg-emerald-500/5 scale-[1.01] p-4 -m-4"
                    )}>
                      {isSensory && (
                        <div className="mb-8 flex items-center justify-between bg-amber-500/10 border border-amber-500/20 rounded-2xl px-6 py-4 backdrop-blur-sm relative z-20 animate-fade-in">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-amber-500/20 rounded-lg border border-amber-500/30 text-amber-400 animate-pulse">
                              <Lock className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="text-[11px] font-black text-amber-400 uppercase tracking-[0.2em]">Sensory Lock Active</div>
                              <div className="text-[10px] text-amber-500/70 font-sans tracking-wide">
                                Atmospheric layers have been successfully grafted. Scriptorium edit capabilities are sealed to preserve recording fidelity.
                              </div>
                            </div>
                          </div>
                          <button 
                            onClick={async () => {
                              // Release sensory lock with 0ms optimistic local UI flip
                              globalActions.setSelectedVision(null as any, null);
                              setGlobalLocked(false);
                              update({
                                activeVision: "",
                                activeVisionLabel: "",
                                isProductionLocked: false
                              });
                              await flush({
                                activeVision: "",
                                activeVisionLabel: "",
                                isProductionLocked: false
                              });
                              toast.success("Sensory Weave Unlocked", {
                                description: "You can now edit your script or select another sensory weave."
                              });
                            }}
                            className="px-5 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-[9px] font-black uppercase tracking-widest rounded-xl border border-amber-500/30 transition-all cursor-pointer relative z-30"
                          >
                            Release Sensory Lock
                          </button>
                        </div>
                      )}
                      <Scriptorium 
                        ref={scriptoriumRef}
                        data={{
                          ...data,
                          previousDraftState: previousDraftState || (data as any)?.previousDraftState
                        }} 
                        onSync={(blocks) => {
                          const joined = blocks.map(b => b.text).join('\n\n');
                          console.log("[MemoryForm:onSync] Syncing blocks to scriptBlocks and prose:", { blocksCount: blocks.length, joinedProseLength: joined.length, snippet: joined.substring(0, 80) + "..." });
                          if (prose && prose.trim() !== joined.trim() && prose.trim().length > 10 && !previousDraftState) {
                            setPreviousDraftState(prose);
                          }
                          setScriptBlocks(blocks);
                          setProse(joined);
                          setDescription(joined); // DUAL-SYNC: Ensure description matches Scriptorium prose!
                        }} 
                        onPolish={handleScriptPolish} 
                        onNext={onNext}
                        isProductionLocked={isProductionLocked}
                        onOpenArchive={() => setIsArchiveOpen(true)}
                        onMoodChange={(mood) => {
                          update({ moodTag: mood });
                          toast.success("Story Mood Updated", {
                            description: `Emotional resonance set to ${mood.charAt(0).toUpperCase() + mood.slice(1)}.`
                          });
                        }}
                        onRestorePreviousTake={async () => {
                          const textToRestore = previousDraftState || (data as any)?.previousDraftState || 
                            ((data as any)?.productionTakes && (data as any).productionTakes.length > 0
                              ? (typeof (data as any).productionTakes[0] === 'string'
                                  ? (data as any).productionTakes[0]
                                  : (data as any).productionTakes[0]?.prose || (data as any).productionTakes[0]?.text)
                              : null);

                          if (!textToRestore) {
                            toast.error("No Previous Take Available", {
                              description: "There is no previous draft take stashed to restore."
                            });
                            return;
                          }

                          const currentProseBeforeRestore = prose || description || '';
                          setPreviousDraftState(currentProseBeforeRestore);

                          setProse(textToRestore);
                          setDescription(textToRestore);
                          const restoredBlocks = [{ id: `restored-block-${Date.now()}`, text: textToRestore, type: 'beat' as const, catalysts: [] }];
                          setScriptBlocks(restoredBlocks);

                          await flush({ prose: textToRestore, description: textToRestore, previousDraftState: currentProseBeforeRestore });
                          update(prev => ({ ...prev, prose: textToRestore, description: textToRestore, previousDraftState: currentProseBeforeRestore }));

                          toast.success("Previous Take Restored", {
                            description: "Script text reverted to prior draft version."
                          });
                        }}
                        onUnlockProduction={async () => {
                          // Capture prose snapshot at unlock time for unchanged-content re-lock guard
                          unlockedAtProseSnapshot.current = prose || description || '';
                          setGlobalLocked(false);
                          await flush({ isProductionLocked: false });
                          update({ isProductionLocked: false });
                          toast.success("Production Lock Released", {
                            description: "Manual control is now enabled. Re-lock when done."
                          });
                        }}
                        onLockProduction={async () => {
                          const currentProse = prose || description || '';
                          const snapshot = unlockedAtProseSnapshot.current;
                          // UNCHANGED-CONTENT GUARD (Rule 1): If prose hasn't changed since unlock,
                          // re-lock silently without triggering AI re-generation or complex flows.
                          if (snapshot !== null && currentProse === snapshot) {
                            console.log('[MemoryForm] Re-lock: prose unchanged since unlock — applying silent re-lock.');
                            setGlobalLocked(true);
                            await flush({ isProductionLocked: true });
                            update({ isProductionLocked: true });
                            unlockedAtProseSnapshot.current = null;
                            toast.success("Script Re-Locked", {
                              description: "No changes detected. Your script has been re-sealed silently."
                            });
                            return;
                          }
                          // Prose has changed — proceed with standard lock flow
                          unlockedAtProseSnapshot.current = null;
                          setGlobalLocked(true);
                          await flush({ isProductionLocked: true });
                          update({ isProductionLocked: true });
                          toast.success("Production Sealed", {
                            description: "Script editor is now locked to preserve your changes."
                          });
                        }}

                      />

                      {/* SPEC-MW-178 (2A): Inline Scribe's Margin beneath Desktop Scriptorium */}
                      <div className="mt-4 pt-3 border-t border-white/5 space-y-2">
                        <div className="flex items-center justify-between font-mono text-xs flex-wrap gap-2">
                          <button
                            type="button"
                            data-testid="desktop-scriptorium-toggle-scribes-margin-btn"
                            onClick={() => setIsDesktopMarginOpen((prev) => !prev)}
                            className={cn(
                              "px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition cursor-pointer font-bold",
                              isDesktopMarginOpen
                                ? "bg-purple-500/25 text-purple-200 border-purple-400/80 shadow-sm shadow-purple-500/20"
                                : "bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border-purple-500/30"
                            )}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                            <span>
                              {desktopScribeSuggestions.length > 0
                                ? `✨ ${desktopScribeSuggestions.length} Scribe Note${desktopScribeSuggestions.length > 1 ? 's' : ''}`
                                : '✨ Scribe Clean'}
                            </span>
                            <span className="text-[10px] text-purple-400/80 font-normal ml-0.5">
                              {isDesktopMarginOpen ? '▲ Close' : '▼ Open Margin'}
                            </span>
                          </button>
                          <span className="text-[11px] text-stone-400 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            <span>~{Math.max(desktopCadenceMetrics.estimatedSpokenSeconds, 0)}s spoken</span>
                          </span>
                        </div>

                        {isDesktopMarginOpen && (
                          <ScribesMargin
                            metrics={desktopCadenceMetrics}
                            suggestions={desktopScribeSuggestions}
                            scriptText={activeDesktopScript}
                            onApplySuggestion={isProductionLocked ? undefined : handleDesktopApplySuggestion}
                            onInsertCadenceMarker={isProductionLocked ? undefined : handleDesktopInsertMarker}
                            onSplitBreathRun={isProductionLocked ? undefined : handleDesktopSplitBreathRun}
                            onClearCadenceMarkers={isProductionLocked ? undefined : handleDesktopClearMarkers}
                            variant="drawer"
                            isOpen={isDesktopMarginOpen}
                            onClose={() => setIsDesktopMarginOpen(false)}
                            testIdPrefix="desktop-scriptorium-scribes-margin"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* ACT 3: SENSORY & METADATA (Contextual Richness) */}
            {productionStage === 2 && (
              <motion.div
                key="act-3"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.05 }}
                className="w-full max-w-4xl mx-auto space-y-8 pb-8 pt-2"
              >
                <div className="text-center space-y-4 mb-12">
                    <p className="text-[10px] font-mono font-bold text-white/40 uppercase tracking-[0.4em]">
                      Anchor your memory with sensory textures and sounds
                    </p>
                    <h2 className="text-6xl font-serif text-white/90 italic">Atmospheric Details</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {(sensoryConfigToUse as SensoryPromptTemplate[]).map((config: SensoryPromptTemplate, idx) => (
                    <motion.div 
                      key={config.id || `sensory-act3-${idx}`}
                      whileHover={{ translateY: -5 }}
                      className="p-8 rounded-[2rem] bg-white/[0.03] border border-white/5 space-y-6 group hover:bg-white/[0.05] transition-all"
                    >
                      <div className="flex items-center gap-4">
                        <div className="p-3 bg-white/5 rounded-xl group-hover:bg-sky-500/10 group-hover:text-sky-400 transition-all">
                          {config.id === 'aroma' && <Wind className="w-5 h-5" />}
                          {config.id === 'soundscape' && <Music className="w-5 h-5" />}
                          {config.id === 'texture' && <Layers className="w-5 h-5" />}
                        </div>
                        <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em]">{config.label}</span>
                      </div>
                        <textarea 
                          ref={el => { sensoryRefs.current[config.id] = el; }}
                          lang="en-GB"
                          spellCheck={true}
                          value={sensoryValues[config.id] || ''}
                          onChange={(e) => handleSensoryChange(config.id, e.target.value)}
                          onFocus={() => globalActions.setDrafting(false)}
                          placeholder={config.placeholder}
                          className={cn(
                            "w-full bg-transparent border-none text-white/70 placeholder:text-white/10 focus:outline-none focus:ring-0 text-sm leading-relaxed min-h-[100px] resize-none italic font-mono cursor-[inherit] transition-all",
                            pendingAnchor?.type === config.id && "animate-pulse text-emerald-400"
                          )}
                        />
                    </motion.div>
                  ))}
                </div>

                <div className="p-12 rounded-[2rem] bg-indigo-500/5 border border-indigo-500/10 grid grid-cols-1 md:grid-cols-2 gap-12 mt-12">
                   <div className="space-y-6">
                      <div className="flex items-center gap-3">
                        <MapPin className="w-4 h-4 text-indigo-400" />
                        <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.4em]">Location & Country <RequiredIndicator /></span>
                      </div>
                      <div className="flex items-end gap-4">
                        <div className="flex-1">
                          <input 
                            type="text"
                            lang="en-GB"
                            spellCheck={true}
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            placeholder="CITY / VENUE"
                            className="w-full bg-transparent border-none text-3xl font-headline text-white placeholder:text-white/5 focus:outline-none focus:ring-0 italic cursor-[inherit]"
                          />
                        </div>
                        <div className="w-px h-8 bg-white/10 mb-2" />
                        <div className="flex-1">
                          <input 
                            type="text"
                            lang="en-GB"
                            spellCheck={true}
                            value={country}
                            onChange={(e) => setCountry(e.target.value)}
                            placeholder="COUNTRY"
                            className="w-full bg-transparent border-none text-xl font-headline text-white/40 placeholder:text-white/5 focus:outline-none focus:ring-0 italic cursor-[inherit]"
                          />
                        </div>
                      </div>
                   </div>
                   <div className="space-y-6">
                      <div className="flex items-center gap-3">
                        <Calendar className="w-4 h-4 text-indigo-400" />
                        <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.4em]">Date <RequiredIndicator /></span>
                      </div>
                      <div className="flex gap-4">
                         <select value={year} onChange={(e) => setYear(e.target.value)} className="bg-transparent border-none text-3xl font-headline text-white focus:outline-none focus:ring-0 italic">
                            <option value="none">Year</option>
                            {Array.from({ length: 50 }, (_, i) => 2026 - i).map(y => <option key={y} value={y}>{y}</option>)}
                         </select>
                         {/* Simple Day/Month selectors would go here */}
                      </div>
                   </div>
                </div>
              </motion.div>
            )}

            {/* ACT 4: THE POSTER & PUBLICATION (The Final Reveal) */}
            {productionStage === 3 && (
              <motion.div
                key="act-4"
                initial={{ opacity: 0, y: 100 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="w-full max-w-4xl mx-auto flex flex-col gap-24 pb-24 pt-4 items-center"
              >
                <div className="flex-1 space-y-12 max-w-xl">
                  <div className="space-y-4">
                    <h2 className="text-6xl font-serif text-white/90 italic leading-tight">Prepare for the Premiere</h2>
                    <p className="text-white/40 text-lg leading-relaxed font-serif italic">Your memory has been woven. The credits are set. All that remains is to release it to the world's collective soul.</p>
                  </div>

                  <div className="space-y-8 p-10 rounded-[2.5rem] bg-white/[0.02] border border-white/5">
                    <div className="flex items-center justify-between">
                       <h3 className="text-xs font-black text-white/20 uppercase tracking-[0.3em]">Theatrical Credits</h3>
                       <button 
                        onClick={handleRejuvenatePoster}
                        disabled={isGeneratingPoster}
                        className="p-2 text-sky-400 hover:bg-sky-500/10 rounded-lg transition-all"
                       >
                         {isGeneratingPoster ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                       </button>
                    </div>
                    <div className="grid grid-cols-2 gap-6">
                       <div className="space-y-2">
                          <label className="text-[9px] uppercase tracking-widest text-white/30 font-black ml-1">Director</label>
                          <input type="text" value={director} onChange={(e) => setDirector(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-5 py-3 text-white focus:border-emerald-500/50 outline-none transition-all font-mono" />
                       </div>
                       <div className="space-y-2">
                          <label className="text-[9px] uppercase tracking-widest text-white/30 font-black ml-1">Producer</label>
                          <input type="text" value={producer} onChange={(e) => setProducer(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-5 py-3 text-white focus:border-emerald-500/50 outline-none transition-all font-mono" />
                       </div>
                    </div>
                  </div>
                </div>

                <div className="relative group perspective-1000">
                   <div className="absolute -inset-10 bg-sky-500/10 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
                   <motion.div 
                    whileHover={{ scale: 1.02, rotateY: -10, rotateX: 5 }}
                    className="relative"
                   >
                     <CinemaPoster memory={{ 
                       ...data, 
                       description: description || '',
                       category: data.category || 'personal',
                       id: data.id || '', 
                       userId: data.userId || '', 
                       title, 
                        location: data.location || '',
                        emotionTags: data.emotionTags || [],
                        date: data.date || new Date().toISOString(),
                        createdAt: data.createdAt || new Date().toISOString(),
                        updatedAt: data.updatedAt || new Date().toISOString(), 
                       chapterTitle, 
                       usePoster, 
                       posterStyle, 
                       posterImageUrl, 
                       credits: { director, producer, starring, billingLine } 
                     }} />
                   </motion.div>

                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
        {/* Archive Drawer */}
        <ArchiveDrawer 
          isOpen={isArchiveOpen}
          onClose={() => setIsArchiveOpen(false)}
          originalHook={originalHook}
          scriptHistory={scriptHistory}
          isProductionLocked={isProductionLocked}
          isMediaLocked={!!data?.videoUrl}
          currentScript={description}
          highestClarityScript={highestClarityScript}
          promptTemplate={currentPrompt?.description || currentPrompt?.text?.en || ''}
          lastEchoScript={scriptHistory && scriptHistory.length > 0 ? scriptHistory[scriptHistory.length - 1].text : ''}
          onRestore={(text) => {
            setDescription(text);
            setIsArchiveOpen(false);
            toast.success("Script Version Restored");
          }}
        />

        {/* Reset Draft Confirmation Modal (Ticket MW-272) */}
        <ResetDraftModal
          isOpen={showResetDraftModal}
          onClose={() => setShowResetDraftModal(false)}
          onConfirm={handleConfirmDraftReset}
          isFlightSimulator={resetEligibility.isRehearsal}
          isLocked={resetEligibility.isLocked}
          isPending={isResettingDraft}
        />
      </LayoutGroup>

    {(() => {
      const existingReviewDrafts = (reviewDrafts && reviewDrafts.length >= 4) ? reviewDrafts : ((data as any)?.reviewDrafts || (data as any)?.productionTakes);
      const previewDraftsList = (existingReviewDrafts && existingReviewDrafts.length >= 4)
        ? existingReviewDrafts.map((d: any) => ({
            visionType: d.visionType,
            visionFocus: d.visionFocus || "Sensory narrative interpretation.",
            cleanScript: stripScreenplayCues(
              (d.visionType?.startsWith("Committed:") ? (prose || originalHook || description) : undefined) ||
              d.cleanScript ||
              (d.visionType === "The Memory Weave" || d.visionType?.includes("Crown") || d.visionType?.includes("Memory") ? (aiTakes?.master || aiTakes?.poetic || prose || description) : undefined) ||
              (d.visionType === "The Poetic Weave" || d.visionType?.includes("Soul") ? aiTakes?.poetic : undefined) ||
              (d.visionType === "The Direct Weave" || d.visionType?.includes("Atmospheric") ? aiTakes?.direct : undefined) ||
              (d.visionType === "The Flow" || d.visionType === "The Generational Weave" ? aiTakes?.nostalgic : undefined) ||
              ''
            ),
            beatSheet: d.beatSheet || ["Sensory Arc"],
            stageDirections: d.stageDirections || [],
            preFlightBrief: d.preFlightBrief || { sensoryAnchors: ["Directorial Lock"], vocalInstructions: ["Maintain original pacing"], heroMoment: "Core performance." },
            generatedSoundtrackUrl: d.generatedSoundtrackUrl
          }))
        : [
            {
              visionType: productionStage === 1 ? `Committed: ${data?.activeVisionLabel || selectedVision?.label || 'Act I Script'}` : "Original Polished",
              visionFocus: "Your locked Act I performance blueprint.",
              cleanScript: stripScreenplayCues(prose || originalHook || description || ""),
              beatSheet: ["Act I Committal", "Sealed Blueprint"],
              stageDirections: [],
              preFlightBrief: { sensoryAnchors: ["Directorial Lock"], vocalInstructions: ["Maintain original pacing"], heroMoment: "Committed core vision." }
            },
            {
              visionType: "The Poetic Weave",
              visionFocus: "Internal resonance and metaphorical depth.",
              cleanScript: stripScreenplayCues(aiTakes?.poetic || ""),
              beatSheet: ["Sensory Immersion", "Internal Landscapes", "Poetic Nuance"],
              stageDirections: [],
              preFlightBrief: { sensoryAnchors: ["Vivid Physical Details", "Emotional Tone"], vocalInstructions: ["Speak softly", "Take your time"], heroMoment: "A moment of deep internal clarity." }
            },
            {
              visionType: "The Direct Weave",
              visionFocus: "Documentary-style, authentic human weight.",
              cleanScript: stripScreenplayCues(aiTakes?.direct || ""),
              beatSheet: ["Human Persistence", "Documentary Integrity", "Authentic Recall"],
              stageDirections: [],
              preFlightBrief: { sensoryAnchors: ["Grounded Truths", "Realist Context"], vocalInstructions: ["Speak clearly", "Assertive delivery"], heroMoment: "Direct connection to your audience." }
            },
            {
              visionType: "The Flow",
              visionFocus: "Ancestral persistence and legacy values across oceans and tongues.",
              cleanScript: stripScreenplayCues(aiTakes?.nostalgic || ""),
              beatSheet: ["Generational Roots", "Inherited Strengths", "Mantra Reflection"],
              stageDirections: [],
              preFlightBrief: { sensoryAnchors: ["Legacy Anchors", "Family History"], vocalInstructions: ["Speak with pride", "Storyteller rhythm"], heroMoment: "The bridge of memory across generations." }
            },
            {
              visionType: "The Memory Weave",
              visionFocus: "Master synthesis fusing voice, emotion, atmosphere, and rhythm.",
              cleanScript: stripScreenplayCues(aiTakes?.master || aiTakes?.poetic || ""),
              beatSheet: ["Authentic Voice", "Emotional Depth", "Sensory Texture", "Cinematic Arc"],
              stageDirections: [],
              preFlightBrief: { sensoryAnchors: ["Master Fusion"], vocalInstructions: ["Harmonized rhythm"], heroMoment: "Definitive master performance." }
            }
          ];

      const currentPreviewIndex = selectedDraftForPreview
        ? Math.max(0, previewDraftsList.findIndex((d: any) => 
            d.visionType === selectedDraftForPreview.visionType || 
            (selectedDraftForPreview.visionType?.startsWith("Committed:") && d.visionType?.startsWith("Committed:"))
          ))
        : 0;

      const saveDraftEdits = (draftType: string, updatedScript: string) => {
        console.log("[MemoryForm] Preserving draft edits to Selection Deck for:", draftType);
        const updatesToPersist: Record<string, any> = {};

        if (draftType.startsWith("Committed:") || draftType === "Original Spark" || draftType === "Original Polished" || draftType === "Act I Script") {
          setProse(updatedScript);
          setDescription(updatedScript);
          setOriginalHook(updatedScript);
          updatesToPersist.prose = updatedScript;
          updatesToPersist.description = updatedScript;
          updatesToPersist.originalHook = updatedScript;
        }

        if (draftType === "The Poetic Weave" || draftType === "poetic") {
          const newTakes = { ...(aiTakes || {}), poetic: updatedScript };
          setAiTakes(newTakes);
          updatesToPersist.aiTakes = newTakes;
        } else if (draftType === "The Direct Weave" || draftType === "direct") {
          const newTakes = { ...(aiTakes || {}), direct: updatedScript };
          setAiTakes(newTakes);
          updatesToPersist.aiTakes = newTakes;
        } else if (draftType === "The Generational Weave" || draftType === "The Flow" || draftType === "nostalgic") {
          const newTakes = { ...(aiTakes || {}), nostalgic: updatedScript };
          setAiTakes(newTakes);
          updatesToPersist.aiTakes = newTakes;
        } else if (draftType === "The Memory Weave" || draftType === "master") {
          const newTakes = { ...(aiTakes || {}), master: updatedScript };
          setAiTakes(newTakes);
          updatesToPersist.aiTakes = newTakes;
        }

        const currentTakes = data?.productionTakes || [];
        if (currentTakes.length > 0) {
          const updated = currentTakes.map((d: any) => 
            (d.visionType === draftType || draftType.includes(d.visionType) || d.visionType.includes(draftType))
              ? { ...d, cleanScript: updatedScript, isCustomTuned: true } 
              : d
          );
          updatesToPersist.productionTakes = updated;
        }

        const currentReviewDrafts = (data as any)?.reviewDrafts || [];
        if (currentReviewDrafts.length > 0) {
          const updatedReview = currentReviewDrafts.map((d: any) =>
            (d.visionType === draftType || draftType.includes(d.visionType) || d.visionType.includes(draftType))
              ? { ...d, cleanScript: updatedScript, isCustomTuned: true }
              : d
          );
          (updatesToPersist as any).reviewDrafts = updatedReview;
        }

        if (Object.keys(updatesToPersist).length > 0) {
          update(updatesToPersist);
          toast.success("Draft Edits Preserved", { 
            description: "Your custom script updates have been saved to the Selection Deck." 
          });
        }
      };

      return (
        <ScriptLightBox 
          isOpen={!!selectedDraftForPreview}
          isSaving={isCloudSaving}
          allDrafts={previewDraftsList}
          currentIndex={currentPreviewIndex}
          onNavigateVision={(newIndex: number, updatedScript?: string) => {
            if (selectedDraftForPreview && updatedScript) {
              saveDraftEdits(selectedDraftForPreview.visionType, updatedScript);
            }
            setSelectedDraftForPreview(previewDraftsList[newIndex]);
          }}
          onClose={(updatedScript?: string) => {
            if (updatedScript && selectedDraftForPreview) {
              saveDraftEdits(selectedDraftForPreview.visionType, updatedScript);
            }
            setSelectedDraftForPreview(null);
          }}
          originalHook={productionStage === 1 ? (prose || originalHook || description) : (prose || polishedOriginalHook || description)}
          originalHookLabel={productionStage === 1 ? ("Committed: " + (data?.activeVisionLabel || selectedVision?.label || 'Act I Script')) : "Original Spark"}
          cleanScript={stripScreenplayCues(
            (selectedDraftForPreview?.visionType?.startsWith("Committed:") ? (prose || originalHook || description) : undefined) ||
            (selectedDraftForPreview?.visionType === "The Memory Weave" ? aiTakes?.master : undefined) ||
            (selectedDraftForPreview?.visionType === "The Poetic Weave" ? aiTakes?.poetic : undefined) ||
            (selectedDraftForPreview?.visionType === "The Direct Weave" ? aiTakes?.direct : undefined) ||
            (selectedDraftForPreview?.visionType === "The Generational Weave" ? aiTakes?.nostalgic : undefined) ||
            selectedDraftForPreview?.cleanScript || ''
          )}
          visionLabel={selectedDraftForPreview?.visionType || ''}
          visionFocus={selectedDraftForPreview?.visionFocus || ''}
          stageDirections={selectedDraftForPreview?.stageDirections || []}
          beatSheet={selectedDraftForPreview?.beatSheet || []}
          generatedSoundtrackUrl={selectedDraftForPreview?.generatedSoundtrackUrl}
          onApply={async (customScript?: string) => {
            if (selectedDraftForPreview) {
              if (productionStage === 1) {
            // ACT II: SENSORY WEAVE COMMITMENT
            const text = customScript || selectedDraftForPreview.cleanScript || '';
            const label = selectedDraftForPreview.visionType;
            
            const blocks: ScriptBlock[] = [
              { id: crypto.randomUUID(), text: text, type: 'beat', catalysts: [] }
            ];
            setScriptBlocks(blocks);
            setIsReviewingSensory(false);
            globalActions.setIsReviewing(false);
            setSelectedDraftForPreview(null);
            
            // Map label to activeVision key
            const type = (label.includes("Memory Weave") || label.includes("master") || label.includes("Crown") || label.includes("Fusion")) ? "master" :
                         (label.includes("Flow") || label.includes("Cadence") || label.includes("Cinematic") || label.includes("Generational") || label.includes("nostalgic")) ? "cinematic" :
                         (label.includes("Poetic") || label.includes("Soul") || label.includes("poetic")) ? "poetic" :
                         (label.includes("Direct") || label.includes("Atmospheric") || label.includes("Sensory") || label.includes("direct")) ? "sensory" :
                         (label.includes("Committed") || label.includes("Original") || label.includes("original")) ? "original" :
                         "master";

            // Sync with global state so navigation knows about the selection
            const structuredAct2 = {
              cleanScript: text,
              stageDirections: selectedDraftForPreview.stageDirections || [],
              beatSheet: selectedDraftForPreview.beatSheet || [],
              generatedSoundtrackUrl: selectedDraftForPreview.generatedSoundtrackUrl,
              preFlightBrief: selectedDraftForPreview.preFlightBrief
            };
            const preservedTakesAct2 =
              (reviewDrafts && reviewDrafts.length > 0)
                ? reviewDrafts
                : ((data as any)?.reviewDrafts && (data as any).reviewDrafts.length > 0)
                  ? (data as any).reviewDrafts
                  : ((data as any)?.productionTakes || []);

            setDescription(text || '');
            setProse(text || '');
            setStructuredScript(structuredAct2);
            setGlobalLocked(true);
            globalActions.setSelectedVision(type as any, label);
            globalActions.setSelectedTake(text || '');
            globalActions.setReviewDrafts([]);
            
            await flush({
              prose: text,
              description: text,
              structuredScript: structuredAct2,
              scriptBlocks: blocks,
              activeVision: type,
              activeVisionLabel: label,
              isReviewing: false,
              isProductionLocked: true,
              reviewDrafts: [],
              productionTakes: preservedTakesAct2
            });
            
            toast.success("Sensory Weave Sealed", {
              description: `The Scriptorium has been updated with ${label}.`
            });
            return;
          }

          // COMMIT HANDSHAKE (Director's Lock) - ACT I
          const cleanScriptText = selectedDraftForPreview.cleanScript || description;
          setOriginalHook(cleanScriptText);
          
          const newHistoryItem = {
            timestamp: new Date().toISOString(),
            text: description,
            visionType: selectedDraftForPreview.visionType.toLowerCase(),
            visionLabel: selectedDraftForPreview.visionType
          };
          setScriptHistory((prev: any[]) => [...prev, newHistoryItem]);
          setGlobalLocked(true);

          const type = selectedDraftForPreview.visionType.includes("Soul") ? "soul" : 
                       selectedDraftForPreview.visionType.includes("Atmospheric") ? "sensory" : 
                       selectedDraftForPreview.visionType.includes("Cinematic") ? "cinematic" : "sensory";
          
          const structured = {
            cleanScript: selectedDraftForPreview.cleanScript || '',
            stageDirections: selectedDraftForPreview.stageDirections || [],
            beatSheet: selectedDraftForPreview.beatSheet || [],
            generatedSoundtrackUrl: selectedDraftForPreview.generatedSoundtrackUrl,
            preFlightBrief: selectedDraftForPreview.preFlightBrief
          };

          setDescription(structured.cleanScript);
          setProse(structured.cleanScript); // Populate prose for Act II teleprompter
          setStructuredScript(structured);
          
           // Manual Flush to ensure Firestore sync
           // We MUST await flush first to satisfy the Sync-Before-Advance Rule
           const result = await flush({
             description: structured.cleanScript,
             prose: structured.cleanScript,
             structuredScript: structured,
             productionStage: 1,
             originalHook: cleanScriptText,
             activeVision: type,
             activeVisionLabel: selectedDraftForPreview.visionType,
             isReviewing: false,
             isProductionLocked: true,
             reviewDrafts: [],
             productionTakes: (reviewDrafts && reviewDrafts.length > 0) ? reviewDrafts : ((data as any)?.productionTakes || [])
           });

          if (result && !result.success) {
            toast.error("Failed to Seal Vision", {
              description: "The Director could not persist your choice to the cloud. Please try again."
            });
            return;
          }

          // Only upon successful persistence, transition global states and advance UI stage
          globalActions.setSelectedVision(type as any, selectedDraftForPreview.visionType);
          globalActions.setIsReviewing(false);
          globalActions.setReviewDrafts([]);
          setSelectedDraftForPreview(null);
          setProductionStage?.(1);
        }
      }}
    />
  );
})()}

      {/* The Viewport-Adaptive Filofax Spine (ARCH-MW-139 / SPEC-MW-139 Safeguards 2 & 4) */}
      <FilofaxDesktopSpine
        scenes={folioScenes}
        activeSceneId={canonicalSceneId}
        onSelectScene={handleSelectScene}
        collapsed={isFolioCollapsed}
        onToggleCollapse={handleToggleFolioCollapse}
      />
    </div>
  );
});

MemoryForm.displayName = 'MemoryForm';

// Export removed for named export migration


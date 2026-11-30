'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MentorshipHotspot } from './MentorshipHotspot';
import { Video, Disc, Square, AlertTriangle, UploadCloud, CheckCircle2, Scissors, Play, Pause, Camera, Loader2, Mic2, MessageSquare, Volume2, Sparkles, UserCircle, Languages, Layout, Zap, Settings2, RefreshCw, CheckCircle, Rocket, Circle, ChevronLeft, ChevronRight, ChevronDown, AlertCircle, Eye, EyeOff, User, Users, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { useStudioState } from '@/hooks/studio/useStudioState';
import { useAudioFeedback } from '@/hooks/studio/useAudioFeedback';
import { toast } from 'sonner';
import { scrollToFirstMissingCatalyst } from '@/lib/curriculum/actValidation';
import { OpticsPrivacyShield } from './OpticsPrivacyShield';
import { ReportIssueTrigger } from '@/components/feedback/ReportIssueTrigger';

interface ProductionControlBarProps {
  currentStage: number;
  isComplete: boolean;
  onNext: () => void;
  onPrev: () => void;
  onRetake?: () => void;
  onPublish?: () => void;
  charge?: number;
  wordCount?: number;
  isDocked?: boolean;
  missingRequirements?: string[];
  isLowClarity?: boolean;
  mentorActive?: boolean;
  isSaving?: boolean;
  isProductionLocked?: boolean;
  isTheaterOpen?: boolean;
  activeRoom?: 'solo' | 'collaborative' | 'guest';
  onSelectRoom?: (room: 'solo' | 'collaborative' | 'guest') => void;
  onOpenWirelessCamera?: () => void;
  isLobbyConfirmed?: boolean;
  hasExistingVideo?: boolean;
}

const SynapseTether = ({ type, xOffset = 0 }: { type: string, xOffset?: number }) => {
  const [dimensions, setDimensions] = React.useState({ width: 0, height: 0 });
  
  React.useEffect(() => {
    setDimensions({ width: window.innerWidth, height: window.innerHeight });
    const handleResize = () => setDimensions({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (dimensions.width === 0) return null;

  const color = type === 'aroma' ? '#fbbf24' : type === 'soundscape' ? '#38bdf8' : '#10b981';
  
  return (
    <div className="fixed inset-0 pointer-events-none z-[10000]">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0"
      >
        <svg className="w-full h-full overflow-visible">
          <motion.line
            x1={dimensions.width / 2 + xOffset}
            y1={dimensions.height * 0.45} 
            x2={dimensions.width / 2 + 250} 
            y2={dimensions.height * 0.52} 
            stroke={color}
            strokeWidth="3"
            strokeDasharray="4 4"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: [0, 1, 0.7] }}
            transition={{ 
              pathLength: { duration: 0.4 },
              opacity: { repeat: Infinity, duration: 0.8 }
            }}
          />
          <circle cx={dimensions.width / 2 + 250} cy={dimensions.height * 0.52} r="4" fill={color} className="animate-pulse" />
        </svg>
      </motion.div>
    </div>
  );
};

export const ProductionControlBar: React.FC<ProductionControlBarProps> = ({
  currentStage,
  isComplete,
  onNext,
  onPrev,
  onRetake,
  onPublish,
  charge = 0,
  wordCount = 0,
  isDocked = false,
  missingRequirements = [],
  isLowClarity = false,
  mentorActive = false,
  isSaving = false,
  isProductionLocked = false,
  isTheaterOpen = false,
  activeRoom = 'solo',
  onSelectRoom,
  onOpenWirelessCamera,
  isLobbyConfirmed = true,
  hasExistingVideo = false
}) => {
  const { 
    detectedAnchors, 
    draggingCatalyst, 
    actions,
    lastDetectedAnchor,
    isReviewing,
    isGeneratingDrafts,
    isDirectorOpen,
    isCleanView,
    selectedVision,
    selectedTake
  } = useStudioState();

  const getActModeLabel = (mode: 'solo' | 'collaborative' | 'guest', stage: number, isCompact: boolean = false) => {
    if (isCompact) {
      switch (mode) {
        case 'solo': return 'Solo';
        case 'collaborative': return 'Collab';
        case 'guest': return 'Guest Dir';
      }
    }
    switch (stage) {
      case 0:
        return mode === 'solo' ? '✍️ Solo Scripting' : mode === 'collaborative' ? '👥 Co-Scripting' : '🤖 AI Mentor';
      case 1:
        return mode === 'solo' ? '📐 Solo Weave' : mode === 'collaborative' ? '📱 Mobile Prompter' : '🎬 Remote Scout';
      case 2:
        return mode === 'solo' ? '📹 Solo Record' : mode === 'collaborative' ? '📱 Phone Remote' : '🎬 Remote Director';
      case 3:
        return mode === 'solo' ? '🍿 Solo Review' : mode === 'collaborative' ? '👥 Co-Review Cut' : '🎬 Retake Room';
      case 4:
        return mode === 'solo' ? '🌟 Solo Premiere' : mode === 'collaborative' ? '👥 Family Screening' : '🌐 Director Link';
      default:
        return mode === 'solo' ? 'Solo' : mode === 'collaborative' ? 'Collab' : 'Guest Dir';
    }
  };
  const [lastClickTime, setLastClickTime] = React.useState(0);
  const [isSurging, setIsSurging] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);

  // Reset pending state when stage or global loading states change
  React.useEffect(() => {
    setIsPending(false);
  }, [currentStage, isGeneratingDrafts, isReviewing, isSaving]);

  // Safety timeout guard: reset isPending after 5 seconds to prevent toolbar lockout on network delay/error
  React.useEffect(() => {
    if (isPending) {
      const safetyTimer = setTimeout(() => {
        setIsPending(false);
      }, 5000);
      return () => clearTimeout(safetyTimer);
    }
  }, [isPending]);

  // Sync surge effect with lastDetectedAnchor
  React.useEffect(() => {
    if (lastDetectedAnchor) {
      setIsSurging(true);
      const timer = setTimeout(() => setIsSurging(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [lastDetectedAnchor]);

  if (isTheaterOpen) return null;
  
  const steps = [
    { label: 'Inciting Memory', act: 'ACT I' },
    { label: 'Weave', act: 'ACT II' },
    { label: 'Capture', act: 'ACT III' },
    { label: "Director's Cut", act: 'ACT IV' },
    { label: 'Premiere', act: 'ACT V' },
  ];

  const shakeAnimation = {
    x: [0, -10, 10, -10, 10, 0],
    transition: { duration: 0.4 }
  };

  const isLobbyGate = currentStage === 2 && isLobbyConfirmed === false && !hasExistingVideo;
  const hasSelectedTreatment = Boolean(selectedVision?.label || selectedTake);
  const isStageReady = (isComplete && !isLowClarity) || isLobbyGate || (isReviewing && hasSelectedTreatment);

  const handleNextClick = () => {
    console.log("[ProductionControlBar] handleNextClick triggered", {
      currentStage,
      isComplete,
      isLowClarity,
      isPending,
      isGeneratingDrafts,
      isReviewing,
      isLobbyConfirmed,
      isLobbyGate,
      hasSelectedTreatment
    });

    if (isPending || isGeneratingDrafts || isSaving) {
      console.log("[ProductionControlBar] Click blocked: isPending, isSaving or isGeneratingDrafts is true");
      return;
    }

    if (isReviewing) {
      if (!hasSelectedTreatment) {
        toast.warning("TREATMENT SELECTION REQUIRED", {
          description: "Please select a sensory weave card from the deck above before proceeding to the Soundstage.",
          icon: <Sparkles className="w-4 h-4 text-amber-400" />
        });
        return;
      }
      setIsPending(true);
      onNext();
      return;
    }

    // Direct progression into recording booth when at the stage door lobby
    if (isLobbyGate) {
      console.log("[ProductionControlBar] Stepping into recording booth from stage door lobby");
      onSelectRoom?.(activeRoom || 'solo');
      return;
    }

    if (!isComplete && currentStage !== 4) {
      console.log("[ProductionControlBar] Act Incomplete. Missing:", missingRequirements);

      if (currentStage === 0) {
        const reqList = missingRequirements.length > 0 ? missingRequirements.join(', ') : "Mandatory narrative catalysts incomplete.";
        toast.error("CATALYSTS REQUIRED", {
          description: `Please complete required narrative anchors: ${reqList}`,
          icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
          action: {
            label: "Take Me There ↗",
            onClick: () => scrollToFirstMissingCatalyst(missingRequirements)
          },
          duration: 7000
        });
        return;
      }

      if (currentStage === 1) {
        toast.warning("WEAVE SELECTION REQUIRED", {
          description: "Please select a cinematic weave treatment card above before entering the recording studio.",
          icon: <Sparkles className="w-4 h-4 text-cyan-400" />,
          action: {
            label: "Select Weave ↗",
            onClick: () => {
              const el = document.querySelector('[data-blueprint="SelectionDeck"]') || document.querySelector('[data-blueprint="StageArea"]');
              el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          },
          duration: 7000
        });
        return;
      }

      if (currentStage === 2) {
        toast.warning("VIDEO TAKE REQUIRED", {
          description: "Please record a video take of your performance before finalising footage.",
          icon: <Video className="w-4 h-4 text-rose-400" />,
          action: {
            label: "Record Take ↗",
            onClick: () => {
              const recordBtn = document.querySelector<HTMLButtonElement>(
                '[data-hotspot-id*="RECORD"], #prompter-record-btn, button[title*="Record"]'
              );
              if (recordBtn) {
                recordBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                try {
                  recordBtn.focus();
                } catch {
                  // ignore
                }
              }
            }
          },
          duration: 7000
        });
        return;
      }

      if (currentStage === 3) {
        toast.warning("DIRECTOR'S CUT REQUIRED", {
          description: "Please review your master reel and anchor a movie key art poster before premiere.",
          icon: <Scissors className="w-4 h-4 text-amber-400" />,
          action: {
            label: "Review Reel ↗",
            onClick: () => {
              const el = document.querySelector('[data-blueprint="StageArea"]');
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          },
          duration: 7000
        });
        return;
      }

      // Generic fallback
      toast.error("REQUIREMENTS NOT MET", {
        description: missingRequirements.length > 0 ? `Please complete: ${missingRequirements.join(', ')}` : "Mandatory requirements incomplete.",
        icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
        duration: 7000
      });
      return;
    }

    if (isLowClarity) {
      const now = Date.now();
      if (now - lastClickTime < 500) {
        // Double click override
        console.log("[ProductionControlBar] Double-click override detected");
        toast.success("MECHANICAL UNLATCH: Entry Forced", {
          description: "// OVERRIDE. The weave will proceed with raw silk.",
          icon: <Rocket className="w-4 h-4" />
        });
        setIsPending(true);
        console.log("[ProductionControlBar] Low Clarity Override: Setting isPending: true");
        onNext();
      } else {
        console.log("[ProductionControlBar] Low Clarity: First click detected.");
        toast.warning("// LOW CLARITY", {
          description: "The weave requires more raw silk (15% required).",
          icon: <AlertCircle className="w-4 h-4" />
        });
      }
      setLastClickTime(now);
      return;
    }

    console.log("[ProductionControlBar] Primary Action Proceeding", { 
      currentStage, 
      isComplete, 
      isLowClarity, 
      isPending 
    });

    if (currentStage === 4 && onPublish) {
      onPublish();
    } else {
      setIsPending(true); // Immediate lock-out
      console.log("[ProductionControlBar] Setting isPending: true");
      onNext();
    }
  };

  const getRequirementHeader = () => {
    switch (currentStage) {
      case 0: return "INCOMPLETE CATALYSTS";
      case 1: return "WEAVE SELECTION REQUIRED";
      case 2: return isLobbyGate ? "RECORDING BOOTH REQUIRED" : "VIDEO TAKE REQUIRED";
      case 3: return "DIRECTOR'S CUT REQUIRED";
      default: return "REQUIREMENTS NOT MET";
    }
  };

  const getRequirementInstruction = () => {
    switch (currentStage) {
      case 0: return "Fill all mandatory narrative catalysts to enter the weave.";
      case 1: return "Select a cinematic treatment card above to enter the recording studio.";
      case 2: return isLobbyGate 
        ? "Step into the Solo Booth to calibrate prompter and record your take."
        : "Record your spoken monologue in the booth before finalising footage.";
      case 3: return "Review your master reel and anchor a movie key art poster before premiere.";
      default: return "Complete all required stage items to proceed.";
    }
  };

  const getRequirementTooltip = () => {
    if (isStageReady) {
      if (isLobbyGate) {
        return "Ready to enter the recording booth and calibrate prompter.";
      }
      return "Ready for the next phase.";
    }
    
    if (missingRequirements.length > 0) {
      return (
        <div className="space-y-2">
          <p className="text-rose-400 font-bold border-b border-rose-500/20 pb-1">
            {getRequirementHeader()}
          </p>
          <ul className="space-y-1">
            {missingRequirements.map((req, i) => (
              <li key={i} className="flex items-center gap-2 text-white/70">
                <div className="w-1 h-1 bg-rose-500 rounded-full" />
                {req}
              </li>
            ))}
          </ul>
          <p className="text-[8px] text-white/30 pt-1 italic font-normal">
            {getRequirementInstruction()}
          </p>
        </div>
      );
    }

    switch (currentStage) {
      case 0: return isLowClarity ? "Scene Clarity below 15% threshold." : "Title, Description, and Year are mandatory catalysts (Year and 'I Was' age work together seamlessly).";
      case 1: return "Selecting a Sensory Weave is required before recording.";
      case 2:
        if (hasExistingVideo) return "Master reel ready for review and approval.";
        return isLobbyGate 
          ? "Step into your recording booth to record a video take." 
          : "A video recording is required to anchor this memory.";
      case 3: return "Final review and poster art pending.";
      default: return "Requirements not met.";
    }
  };

  const getActionLabel = () => {
    if (isSaving) return 'SAVING...';
    
    switch (currentStage) {
      case 0:
        if (isGeneratingDrafts || isPending) return 'SYNTHESISING...';
        if (isReviewing) {
          return hasSelectedTreatment 
            ? 'SEAL & ENTER SOUNDSTAGE →' 
            : 'SELECT A TREATMENT CARD TO PROCEED →';
        }
        return 'ENTER THE WEAVE';

      case 1:
        if (isPending) return 'PREPARING STUDIO...';
        if (isReviewing) {
          return hasSelectedTreatment 
            ? 'SEAL & ENTER SOUNDSTAGE →' 
            : 'SELECT A TREATMENT CARD TO PROCEED →';
        }
        return 'ENTER RECORDING STUDIO';

      case 2:
        if (isPending) return 'SAVING FOOTAGE...';
        if (hasExistingVideo) {
          return 'APPROVE & PROCEED TO ACT IV →';
        }
        if (isLobbyGate) {
          const boothName = activeRoom === 'collaborative' ? 'COLLAB SUITE' : activeRoom === 'guest' ? "DIRECTOR'S CHAIR" : 'SOLO BOOTH';
          return `STEP INTO ${boothName}`;
        }
        return 'FINALISE FOOTAGE';

      case 3:
        if (isPending) return 'CUTTING PREMIERE...';
        return 'PREPARE PREMIERE';

      default:
        if (isPending) return 'PUBLISHING...';
        return 'PUBLISH TO CINEMA';
    }
  };

  return (
    <div className={cn(
      "w-full min-w-0 max-w-full sm:max-w-5xl lg:max-w-6xl xl:max-w-7xl mx-auto pointer-events-auto transition-all duration-500 ease-in-out relative",
      isDirectorOpen && "opacity-0 invisible blur-xl grayscale scale-95 select-none pointer-events-none",
      (isReviewing && !hasSelectedTreatment) && "opacity-90"
    )}>
      <motion.div 
        data-blueprint="ProductionControlBar"
        data-tier-architecture="concept-a-two-tier"
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className={cn(
          "bg-slate-950/90 backdrop-blur-3xl border border-white/10 p-2 sm:p-3 rounded-[1.5rem] sm:rounded-[2rem] shadow-[0_10px_30px_rgba(0,0,0,0.6)] ring-1 ring-white/5 flex flex-col gap-2 max-w-full xl:max-w-6xl mx-auto transition-all pointer-events-auto",
          isDirectorOpen ? "pointer-events-none" : "pointer-events-auto",
          !isComplete && currentStage !== 4 && "border-rose-500/20"
        )}
      >
        <TooltipProvider>
          {/* --- UPPER TIER: STAGE PROGRESSION & ROOM SWITCHER --- */}
          <div data-tier="upper" className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b border-white/10 pb-2 px-1 sm:px-2 shrink-0">
            {/* Stage Tracker & Act Label */}
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="text-[8px] sm:text-[9px] text-emerald-400 uppercase tracking-[0.3em] sm:tracking-[0.4em] font-black hidden sm:inline-block">Stage Controls</span>
              <div className="flex gap-1 sm:gap-1.5">
                {steps.map((step, idx) => (
                    <Tooltip key={idx}>
                      <TooltipTrigger asChild>
                        <div className={cn(
                          "h-1 rounded-full transition-all duration-500",
                          currentStage === idx 
                            ? "bg-[var(--room-accent)] w-6 sm:w-10 shadow-[0_0_15px_rgba(var(--room-accent-rgb),0.5)]" 
                            : idx < currentStage 
                              ? "bg-emerald-500/40 w-2.5 sm:w-4" 
                              : "bg-white/10 w-2.5 sm:w-4"
                        )} />
                      </TooltipTrigger>
                      <TooltipContent className="bg-slate-900 border-white/10 text-[10px] font-black uppercase tracking-widest py-2 px-4 mb-2">
                        {step.act}: {step.label}
                      </TooltipContent>
                    </Tooltip>
                ))}
              </div>
              <span className="text-[9px] sm:text-[10px] font-black text-white/60 uppercase tracking-[0.2em] min-w-[44px] sm:min-w-[56px]">
                {steps[currentStage].act}
              </span>
            </div>

            {/* Room Switcher Pills */}
            <div className="flex items-center bg-slate-900/90 border border-white/10 p-1 rounded-full shadow-inner gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                data-hotspot-id="HS_STAGE_CONTROL_MODE_SOLO_BTN"
                onClick={() => onSelectRoom?.('solo')}
                className={cn(
                  "px-2 sm:px-3 py-1 rounded-full text-[9px] sm:text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border whitespace-nowrap",
                  activeRoom === 'solo'
                    ? "bg-emerald-400 text-slate-950 border-emerald-400 font-black shadow-md scale-105"
                    : "text-slate-400 hover:text-white hover:bg-white/5 border-transparent"
                )}
                title="Solo Mode: Direct self-recording"
              >
                <User className="w-3 h-3" />
                <span>
                  <span className="hidden md:inline">{getActModeLabel('solo', currentStage)}</span>
                  <span className="inline md:hidden">{getActModeLabel('solo', currentStage, true)}</span>
                </span>
              </button>

              <button
                type="button"
                data-hotspot-id="HS_STAGE_CONTROL_MODE_COLLAB_BTN"
                onClick={() => {
                  if (onOpenWirelessCamera) {
                    onOpenWirelessCamera();
                    return;
                  }
                  onSelectRoom?.('collaborative');
                }}
                className={cn(
                  "px-2 sm:px-3 py-1 rounded-full text-[9px] sm:text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border whitespace-nowrap",
                  currentStage === 2 && onOpenWirelessCamera
                    ? "text-sky-300 hover:text-white bg-sky-500/10 hover:bg-sky-500/20 border-sky-400/35"
                    : activeRoom === 'collaborative' && !onOpenWirelessCamera
                    ? "bg-cyan-400 text-slate-950 border-cyan-400 font-black shadow-md scale-105"
                    : "text-slate-400/75 hover:text-slate-200 hover:bg-white/5 border-transparent"
                )}
                title={
                  currentStage === 2
                    ? "Pair your smartphone as a wireless camera inside Solo Booth (QR)"
                    : "Collab Suite arrives in V1.2 — use Phone Camera (QR) in Act III"
                }
              >
                <Users className="w-3 h-3" />
                <span>
                  {onOpenWirelessCamera ? (
                    currentStage === 2 ? (
                      <>
                        <span className="hidden md:inline">📱 Phone Camera (QR)</span>
                        <span className="inline md:hidden">Phone QR</span>
                      </>
                    ) : (
                      <>
                        <span className="hidden md:inline">👥 Collab Suite · Coming in V1.2</span>
                        <span className="inline md:hidden">Collab · V1.2</span>
                      </>
                    )
                  ) : (
                    <>
                      <span className="hidden md:inline">{getActModeLabel('collaborative', currentStage)}</span>
                      <span className="inline md:hidden">{getActModeLabel('collaborative', currentStage, true)}</span>
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                data-hotspot-id="HS_STAGE_CONTROL_MODE_GUEST_DIR_BTN"
                aria-disabled="true"
                onClick={() => {
                  toast.info('Remote Director · Coming in V1.2', {
                    description:
                      'Live remote director guidance arrives in V1.2. Staying inside Solo Booth so your script, teleprompter, and privacy shield stay active.',
                  });
                }}
                className="px-2 sm:px-3 py-1 rounded-full text-[9px] sm:text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border border-transparent text-slate-400/70 hover:text-amber-200 hover:bg-white/5 whitespace-nowrap"
                title="Remote Director Mode · Coming in V1.2"
              >
                <Video className="w-3 h-3" />
                <span>
                  <span className="hidden md:inline">🎬 Remote Director · Coming in V1.2</span>
                  <span className="inline md:hidden">Director · V1.2</span>
                </span>
              </button>
            </div>
          </div>

          {/* --- LOWER TIER: TELEMETRY HUD & HERO ACTION BUTTONS --- */}
          <div data-tier="lower" className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-1 sm:px-2 shrink-0">
            {/* Left: Stage Status & Telemetry HUD */}
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              {currentStage === 0 && (
                <div className="flex items-center gap-2 sm:gap-4 font-mono text-[10px] sm:text-[11px] tracking-wider sm:tracking-widest uppercase">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex items-center gap-2 cursor-pointer">
                        <div className={cn(
                          "w-2.5 h-2.5 rounded-full shrink-0",
                          charge >= 15 ? "bg-emerald-400 shadow-[0_0_10px_#10b981]" : "bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.5)]"
                        )} />
                        <span className="text-white font-bold whitespace-nowrap">
                          Clarity: <span className="text-emerald-400">{charge}%</span>
                        </span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="bg-slate-900 border-white/10 text-xs font-black tracking-widest uppercase py-3 px-4 mb-2 min-w-[240px]">
                      <div className="space-y-3">
                         <p className="text-emerald-400 underline decoration-emerald-500/30 underline-offset-4 flex items-center justify-between">
                           Clarity Engine v2.0
                           <span className="text-[10px] text-zinc-400 font-mono no-underline">EST. DEPTH</span>
                         </p>
                         <div className="space-y-1.5 font-mono text-xs">
                           <div className="flex justify-between items-center text-white/70">
                             <span>Narrative Density</span>
                             <span className="text-white font-bold">{Math.min(50, Math.floor((wordCount / 30) * 50))}%</span>
                           </div>
                           <div className="flex justify-between items-center pt-2 border-t border-white/10 text-emerald-400 font-bold">
                             <span>Total Scene Clarity</span>
                             <span>{charge}%</span>
                           </div>
                         </div>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                  <span className="text-white/20 hidden sm:inline">•</span>
                  <span className="text-white/80 hidden sm:inline whitespace-nowrap">
                    Script: <span className="text-emerald-400 font-bold">{wordCount}</span> words
                  </span>
                </div>
              )}

              {currentStage === 1 && (
                <div className="flex items-center gap-3 font-mono text-[10px] sm:text-[11px] tracking-widest text-emerald-400 font-bold uppercase whitespace-nowrap">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span>{detectedAnchors.length.toString().padStart(2, '0')} Sensory Assets Active</span>
                </div>
              )}

              {currentStage >= 2 && (
                <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] tracking-widest text-white/70 uppercase whitespace-nowrap">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                  <span>{steps[currentStage].label} Studio Mode</span>
                </div>
              )}
            </div>

            {/* Right: Actions & Primary Button */}
            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5 shrink-0 ml-auto">
              {currentStage === 0 && !isGeneratingDrafts && !isReviewing && !isDirectorOpen && !isTheaterOpen && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      data-hotspot-id="HS_ACT1_CLEAN_VIEW_BTN"
                      data-state={isCleanView ? "off" : "on"}
                      aria-pressed={!isCleanView}
                      onClick={() => {
                        const nextCleanView = !isCleanView;
                        actions.toggleCleanView();
                        toast.info(nextCleanView ? "Sensory View Off (Clean Reading Active)" : "Sensory View On (Overlays Restored)", {
                          description: nextCleanView 
                            ? "Floating badges and underlines hidden for clean reading." 
                            : "Sensory anchor badges and hotspot pins restored."
                        });
                      }}
                      className={cn(
                        "flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 sm:py-3 rounded-2xl border text-[8.5px] sm:text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shrink-0 whitespace-nowrap",
                        isCleanView 
                          ? "bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.3)]"
                          : "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)]"
                      )}
                    >
                      {isCleanView ? <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" /> : <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />}
                      <span className="hidden sm:inline">{isCleanView ? "Clean Read Mode" : "Sensory View On"}</span>
                      <span className="inline sm:hidden">{isCleanView ? "Clean" : "Sensory"}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="bg-slate-900 border border-white/10 text-[10px] uppercase font-bold tracking-widest px-3 py-2">
                    <span>{isCleanView ? "Clean Read Mode Active (Icons Hidden) • Click for Sensory View" : "Sensory Overlays Active (Icons Shown) • Click for Clean Read Mode"}</span>
                  </TooltipContent>
                </Tooltip>
              )}

              <AnimatePresence mode="wait">
                {onRetake && (currentStage === 2 || currentStage === 3) && (
                  <Tooltip key="retake-btn">
                    <TooltipTrigger asChild>
                      <motion.button
                        data-hotspot-id="HS_STAGE_DOCK_RETAKE_BTN"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        onClick={onRetake}
                        className="flex items-center gap-1.5 px-3 sm:px-3.5 py-3 sm:py-3.5 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-400 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer shadow-lg hover:scale-105 shrink-0 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
                        <span>Retake</span>
                      </motion.button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="bg-slate-900 border border-white/10 text-[10px] uppercase font-bold tracking-widest px-3 py-2">
                      <span>Return to Recording Studio to record another take</span>
                    </TooltipContent>
                  </Tooltip>
                )}

                {currentStage > 0 && (
                  <motion.button
                    key="prev-btn"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    onClick={onPrev}
                    title="Return to previous stage"
                    className="p-3 sm:p-4 bg-white/5 hover:bg-white/10 text-white/40 hover:text-white rounded-2xl transition-all border border-white/5 group shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 group-hover:-translate-x-0.5 transition-transform" />
                  </motion.button>
                )}
              </AnimatePresence>

              {/* Milestone MW-89: Hardware Privacy Shield adjacent to stage action triggers */}
              <OpticsPrivacyShield className="shrink-0" compact />

              <ReportIssueTrigger variant="icon-pill" label="Report Issue" className="shrink-0" />

              {/* HERO PRIMARY ACTION BUTTON */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="relative shrink-0">
                    {mentorActive && (
                      <MentorshipHotspot 
                        number={3} 
                        label={
                          currentStage === 0 ? "Seal & Weave Monologue" :
                          currentStage === 1 ? "Launch Recording Studio" :
                          currentStage === 2 ? "Finalise Footage & Submit Take" :
                          currentStage === 3 ? "Prepare Premiere Cut" :
                          "Share Cinema Package"
                        } 
                        hotspotId={
                          currentStage === 0 ? "HS_ACT1_MENTOR_STEP3" :
                          currentStage === 1 ? "HS_ACT2_MENTOR_STEP3" :
                          currentStage === 2 ? "HS_ACT3_MENTOR_STEP3" :
                          currentStage === 3 ? "HS_ACT4_MENTOR_STEP3" :
                          "HS_ACT5_MENTOR_STEP3"
                        }
                        isAct1Guard={currentStage === 0}
                        isCompleted={isStageReady}
                        className="-top-4 -right-4" 
                      />
                    )}
                    <motion.button
                      data-hotspot-id={currentStage === 0 ? "HS_ACT1_DRAFT_COMPLETED_BTN" : "HS_ENTER_STUDIO_BTN"}
                      whileHover={(!isPending && !isGeneratingDrafts && !isSaving) ? { scale: 1.02 } : {}}
                      whileTap={(!isPending && !isGeneratingDrafts && !isSaving) ? { scale: 0.98 } : shakeAnimation}
                      disabled={isPending || isGeneratingDrafts || isSaving || (isReviewing && !hasSelectedTreatment)}
                      onClick={handleNextClick}
                      className={cn(
                        "relative px-4 sm:px-5 xl:px-8 py-2.5 sm:py-3.5 rounded-2xl font-black text-[10px] sm:text-[11px] uppercase tracking-[0.15em] sm:tracking-[0.2em] transition-all flex items-center gap-2 sm:gap-3 overflow-hidden group/btn pointer-events-auto shrink-0 whitespace-nowrap min-w-max",
                        isReviewing
                          ? hasSelectedTreatment
                            ? "bg-emerald-500 text-slate-950 shadow-[0_0_30px_rgba(16,185,129,0.4)] hover:brightness-110 hover:shadow-[0_0_50px_rgba(16,185,129,0.6)] cursor-pointer"
                            : "bg-amber-500/10 border border-amber-500/30 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)] animate-pulse cursor-not-allowed"
                          : isStageReady 
                            ? "bg-emerald-500 text-slate-950 shadow-[0_0_30px_rgba(16,185,129,0.4)] hover:brightness-110 hover:shadow-[0_0_50px_rgba(16,185,129,0.6)]" 
                            : !isComplete
                              ? "bg-rose-500/10 text-rose-300/60 border border-rose-500/30 cursor-not-allowed hover:bg-rose-500/15"
                              : "bg-white/5 text-white/40 border border-white/10 cursor-pointer hover:bg-white/10",
                        (isPending || isGeneratingDrafts || isSaving) && "opacity-80 cursor-wait brightness-90"
                      )}
                    >
                      {isStageReady && (
                        <>
                          <motion.div 
                            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                            initial={{ x: '-100%' }}
                            animate={{ x: ['-100%', '200%'] }}
                            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                          />
                          <motion.div 
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            className="absolute -top-1 -right-1 w-4 h-4 bg-white rounded-full flex items-center justify-center shadow-[0_0_15px_white]"
                          >
                            <Sparkles className="w-2.5 h-2.5 text-emerald-600" />
                          </motion.div>
                        </>
                      )}
                      
                      <span className="relative z-10">{getActionLabel()}</span>
                      
                      {isStageReady ? (
                        (isPending || isGeneratingDrafts || isSaving) ? (
                          <Loader2 className="w-4 h-4 animate-spin relative z-10" />
                        ) : currentStage === 4 ? (
                          <Rocket className="w-4 h-4 relative z-10" />
                        ) : (
                          <ChevronRight className="w-4 h-4 relative z-10 group-hover/btn:translate-x-1 transition-transform" />
                        )
                      ) : !isComplete ? (
                        <AlertCircle className="w-4 h-4 relative z-10 text-rose-400/60" />
                      ) : isLowClarity ? (
                        <div className="relative">
                           <Circle className="w-4 h-4 relative z-10 opacity-20" />
                           <motion.div 
                            className="absolute inset-0 border-2 border-emerald-500 rounded-full"
                            initial={{ scale: 1, opacity: 1 }}
                            animate={{ scale: [1, 1.5], opacity: [1, 0] }}
                            transition={{ duration: 1, repeat: Infinity }}
                           />
                        </div>
                      ) : (
                        <AlertCircle className="w-4 h-4 relative z-10 text-rose-400/60" />
                      )}
                    </motion.button>
                  </div>
                </TooltipTrigger>
                <TooltipContent 
                  side="top" 
                  sideOffset={12} 
                  className={cn(
                    "border text-[10px] font-bold uppercase tracking-widest px-4 py-3 mb-4 rounded-xl shadow-2xl z-[9999]",
                    isStageReady
                      ? "bg-emerald-950 border-emerald-500/50 text-emerald-200"
                      : "bg-rose-950 border-rose-500/50 text-rose-200"
                  )}
                >
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2">
                      {isStageReady ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <AlertCircle className="w-3 h-3 text-rose-400" />}
                      {isStageReady ? (isLobbyGate ? "Ready to Enter" : "Production Ready") : "Requirements Not Met"}
                    </span>
                    <span className="text-[9px] opacity-60 normal-case">{getRequirementTooltip()}</span>
                  </div>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        </TooltipProvider>
      </motion.div>
    </div>
  );
};

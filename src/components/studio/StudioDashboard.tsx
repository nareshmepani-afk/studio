"use client";

import React, { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { UnifiedChapter } from '@/hooks/studio/useStudioData';
import { storyScripts } from '@/lib/storyScripts';
import { toast } from 'sonner';
import { doc, getDoc, updateDoc, arrayUnion, arrayRemove, collection, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { cleanupAndMigrateMemories } from '@/actions/memoryActions';
import { premiumPromptIds } from '@/lib/premiumPrompts';
import { cn } from '@/lib/utils';

import { PromptCard } from '@/components/prompts/PromptCard';
import { FiresideCinemaLightbox } from '@/components/fireside/FiresideCinemaLightbox';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from '@/components/ui/badge';
import ProductionDeck from './ProductionDeck';
import { DirectorialUpsellDialog } from './overlays/DirectorialUpsellDialog';
import { FlightSimulatorCard } from './FlightSimulatorCard';
import { stripScreenplayCues } from '@/lib/sanitizer';
import {
  formatMemoryUkEditedLabel,
  resolveMemoryLastEditedMs,
  resolveSceneActivityStatusLabel,
} from '@/utils/sceneActivityFormatter';

// Icons
import { 
  Film,
  Mic, 
  Loader2, 
  Plus, 
  Lock, 
  Clapperboard, 
  MonitorPlay, 
  Sparkles, 
  RefreshCcw,
  LayoutDashboard,
  Clock,
  History,
  MessageSquarePlus,
  ArrowRight,
  Monitor,
  Maximize,
  Settings2,
  FlaskConical
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { Memory, PromptGroup } from '@/types';
import { CorrelatedPrompt } from '@/hooks/studio/useStudioData';

export interface ResolvedStudioCardMedia {
  hasRecordedMedia: boolean;
  mediaMode: 'video' | 'audio' | null;
  mediaUrl: string | null;
  posterUrl: string | null;
  durationSeconds: number | null;
  dateline: string | null;
  originBadgeLabel: string | null;
  photos: any[];
}

export function resolveStudioCardMedia(memory?: Memory): ResolvedStudioCardMedia {
  if (!memory) {
    return {
      hasRecordedMedia: false,
      mediaMode: null,
      mediaUrl: null,
      posterUrl: null,
      durationSeconds: null,
      dateline: null,
      originBadgeLabel: null,
      photos: [],
    };
  }

  const rawTakes = Array.isArray(memory.takes) ? memory.takes : [];
  const activeTakes = rawTakes.filter(
    (t) => t.status !== 'outtake' && t.status !== 'purged'
  );
  const preferredTake =
    activeTakes.find((t) => t.status === 'master') ||
    (memory.activeTakeId
      ? activeTakes.find((t) => t.id === memory.activeTakeId)
      : undefined) ||
    activeTakes.find((t) => t.isPreferred) ||
    activeTakes[activeTakes.length - 1] ||
    activeTakes[0];

  const takeVideoUrl =
    preferredTake && preferredTake.mediaMode !== 'audio'
      ? preferredTake.mediaUrl || (preferredTake as any).videoUrl || null
      : null;
  const takeAudioUrl =
    preferredTake && preferredTake.mediaMode === 'audio'
      ? preferredTake.mediaUrl || (preferredTake as any).audioUrl || null
      : null;

  const videoAttachmentUrl =
    memory.mediaAttachments?.find((m) => m.type?.startsWith('video'))?.url || null;
  const audioAttachmentUrl =
    memory.mediaAttachments?.find((m) => m.type?.startsWith('audio'))?.url || null;

  const resolvedVideoUrl =
    takeVideoUrl ||
    (typeof memory.videoUrl === 'string' && memory.videoUrl.trim() ? memory.videoUrl.trim() : null) ||
    memory.fusionManifest?.rawVideoUrl ||
    videoAttachmentUrl ||
    null;

  const resolvedAudioUrl =
    !resolvedVideoUrl
      ? takeAudioUrl ||
        (typeof memory.audioUrl === 'string' && memory.audioUrl.trim() ? memory.audioUrl.trim() : null) ||
        audioAttachmentUrl ||
        null
      : null;

  const mediaMode: 'video' | 'audio' | null = resolvedVideoUrl
    ? 'video'
    : resolvedAudioUrl
    ? 'audio'
    : null;
  const mediaUrl = resolvedVideoUrl || resolvedAudioUrl || null;
  const hasRecordedMedia = Boolean(mediaUrl);

  const rawPhotos = Array.isArray((memory as any).photos)
    ? (memory as any).photos
    : Array.isArray(memory.mediaAttachments)
    ? memory.mediaAttachments.filter((m) => m.type?.startsWith('image'))
    : [];

  const firstPhoto = rawPhotos[0];
  const firstPhotoUrl = firstPhoto
    ? typeof firstPhoto === 'string'
      ? firstPhoto
      : firstPhoto.storageUrl || firstPhoto.localUri || firstPhoto.previewUrl || firstPhoto.url || null
    : null;

  const posterUrl =
    memory.posterImageUrl ||
    (memory as any).posterUrl ||
    memory.fusionManifest?.posterImageUrl ||
    memory.imageUrl ||
    firstPhotoUrl ||
    null;

  const rawDuration =
    preferredTake?.durationSeconds ||
    (memory as any).videoDuration ||
    (memory as any).duration ||
    memory.mediaAttachments?.find((m) => m.duration)?.duration ||
    null;
  const durationSeconds =
    typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
      ? rawDuration
      : null;

  const loc = memory.narratorLocationAtEvent || memory.location;
  const cleanLoc = loc && loc !== 'none' ? loc.trim() : '';
  const cleanCountry =
    memory.country && memory.country !== 'none' ? memory.country.trim() : '';
  const cleanYear =
    memory.dateComponents?.year && memory.dateComponents.year !== 'none'
      ? String(memory.dateComponents.year)
      : memory.year && String(memory.year) !== 'none'
      ? String(memory.year)
      : '';
  const rawAge = memory.narratorAgeAtTime ?? memory.age;
  const cleanAge =
    typeof rawAge === 'number' && Number.isFinite(rawAge) && rawAge > 0
      ? `Age ${rawAge}`
      : '';

  const datelineParts = [cleanLoc, cleanCountry, cleanYear, cleanAge].filter(Boolean);
  const dateline = datelineParts.length > 0 ? datelineParts.join(' · ') : null;

  const isSoundstage =
    (memory as any).editingAuthority === 'desktop_locked' ||
    (memory as any).originSurface === 'soundstage_desktop' ||
    preferredTake?.source === 'soundstage_desktop' ||
    (Boolean(memory.videoUrl) && !preferredTake);
  const visionSuffix = memory.activeVisionLabel
    ? ` · ${memory.activeVisionLabel.toUpperCase()}`
    : '';
  const originBadgeLabel = hasRecordedMedia
    ? isSoundstage
      ? `Soundstage${visionSuffix}`
      : `Fireside${visionSuffix}`
    : null;

  return {
    hasRecordedMedia,
    mediaMode,
    mediaUrl,
    posterUrl,
    durationSeconds,
    dateline,
    originBadgeLabel,
    photos: rawPhotos,
  };
}

export function StudioDashboard({ 
  chapters,
  requests = [],
  stats,
  initialFlaggedPromptIds,
  isLoading,
  directorPassStatus,
  isGuest = false,
  sessionId = ''
}: { 
  chapters: UnifiedChapter[];
  requests?: any[];
  stats: any;
  initialFlaggedPromptIds: Set<string>;
  isLoading: boolean;
  directorPassStatus: string;
  isGuest?: boolean;
  sessionId?: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  
  const [flaggedPromptIds, setFlaggedPromptIds] = useState(initialFlaggedPromptIds);
  const [isCleaning, setIsCleaning] = useState(false);

  // Guest Upsell State
  const [isUpsellOpen, setIsUpsellOpen] = useState(false);
  const [upsellFeature, setUpsellFeature] = useState("creating new scenes");
  const [screeningItem, setScreeningItem] = useState<{
    cp: CorrelatedPrompt;
    chapterTitle: string;
    sceneNumber: number;
    media: ResolvedStudioCardMedia;
  } | null>(null);

  // THE INVISIBLE GUIDE: Identify the next logical action for the director
  const recommendedPromptId = React.useMemo(() => {
    for (const chapter of chapters) {
      for (const cp of chapter.prompts) {
        if (!cp.memory) return cp.id;
      }
    }
    return null;
  }, [chapters]);

  // MW-447 / MW-449: Identify the narrator's most recently worked scene in pure chronological order + status badge
  const currentlyWorkingEntry = React.useMemo(() => {
    interface WorkingDashboardEntry {
      promptId: string;
      chapterId: string;
      chapterTitle: string;
      sceneNumber: number;
      title: string;
      editedMs: number;
      editedLabel: string;
      statusLabel: string;
      isPublished: boolean;
    }
    let latestEntry: WorkingDashboardEntry | null = null;

    for (const chapter of chapters) {
      for (let idx = 0; idx < chapter.prompts.length; idx++) {
        const cp = chapter.prompts[idx];
        if (!cp.memory) continue;
        const editedMs = resolveMemoryLastEditedMs(cp.memory as any);
        const editedLabel = formatMemoryUkEditedLabel(cp.memory as any);
        if (!editedMs || !editedLabel) continue;
        if (!latestEntry || editedMs > latestEntry.editedMs) {
          latestEntry = {
            promptId: cp.id,
            chapterId: chapter.id,
            chapterTitle: chapter.title.split(':')[0] || chapter.title,
            sceneNumber: idx + 1,
            title: cp.title,
            editedMs,
            editedLabel,
            statusLabel: resolveSceneActivityStatusLabel(cp.memory as any),
            isPublished:
              cp.memory.status === 'published' ||
              (cp.memory as any).currentStatus === 'published',
          };
        }
      }
    }
    return latestEntry;
  }, [chapters]);

    // GUEST AUTO-OPEN logic
  // GUEST AUTO-OPEN logic
  useEffect(() => {
    if (isGuest && sessionId) {
      console.log("[StudioDashboard] Guest mode detected. Routing to Production Deck with Session ID:", sessionId);
      router.push(`/studio/production/${sessionId}`);
    }
  }, [isGuest, sessionId, router]);
  const [layoutMode, setLayoutMode] = useState<'takeover' | 'drawer'>('takeover');

  // Ensure Full-Screen is the default on entry
  useEffect(() => {
    setLayoutMode('takeover');
  }, []);

  const toggleLayoutMode = () => {
    const next = layoutMode === 'takeover' ? 'drawer' : 'takeover';
    setLayoutMode(next);
    localStorage.setItem('director_layout_mode', next);
    toast.success(`Layout changed to ${next.charAt(0).toUpperCase() + next.slice(1)} Mode`);
  };

  // Viewport Lock moved to Deck container.

  const handleStartChapter = useCallback((promptId: string, isCompleted: boolean, groupId: string) => {
    let targetId = promptId;
    if (isCompleted) {
        const chapterPrompts = chapters.flatMap(c => c.prompts);
        const cp = chapterPrompts.find(p => p.id === promptId);
        targetId = cp?.memory?.id || promptId;
    }
    const actParam = isCompleted ? '?act=1' : '';
    // DEVICE-AWARE ROUTING (ARCH-MW-126 Option A):
    // On mobile viewports (< 768px), route to Fireside Recording Booth
    // On desktop viewports (>= 768px), route to Desktop Production Deck
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      router.push(`/studio/fireside?id=${encodeURIComponent(promptId)}`);
    } else {
      router.push(`/studio/production/${targetId}${actParam}`);
    }
  }, [chapters, router]);

  const handleToggleFlagPrompt = useCallback(async (promptIdToToggle: string) => {
    if (!user) return;
    const userRef = doc(db, 'users', user.uid);
    const isFlagged = flaggedPromptIds.has(promptIdToToggle);
    try {
      await updateDoc(userRef, {
        flaggedPrompts: isFlagged ? arrayRemove(promptIdToToggle) : arrayUnion(promptIdToToggle)
      });
      setFlaggedPromptIds(prev => {
        const next = new Set(prev);
        if (isFlagged) next.delete(promptIdToToggle);
        else next.add(promptIdToToggle);
        return next;
      });
      toast.success(isFlagged ? "Prompt Unflagged" : "Prompt Flagged");
    } catch (error) {
      toast.error("Flagging Error", { description: "Could not update flag status." });
    }
  }, [user, flaggedPromptIds]);

  const handleCleanupMigration = async () => {
    setIsCleaning(true);
    try {
      const res = await cleanupAndMigrateMemories();
      if (res.success) {
        toast.success("Studio Cleaned", { 
          description: `Studio database optimized.`,
          icon: <Sparkles className="w-4 h-4 text-amber-500" />
        });
      } else {
        toast.error("Cleanup Failed", { description: res.message });
      }
    } catch (e) {
      toast.error("Error", { description: "Migration failed unexpectedly." });
    } finally {
      setIsCleaning(false);
    }
  };
  
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-12rem)] text-center p-4">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <h2 className="text-2xl font-headline mb-2 text-primary/80 italic">Synchronizing Studio...</h2>
      </div>
    );
  }

  return (
    <div className="relative flex-1 pb-20">
      <div className="container relative z-10 mx-auto pt-10 px-4 max-w-7xl">
        {/* Header Section */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-12 gap-6 pb-8 border-b border-white/10" data-hotspot-id="HS_STUDIO_HEADER_SECTION">
          <div className="space-y-4" data-hotspot-id="HS_STUDIO_HEADER_TITLE">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-primary/20 rounded-xl border border-primary/30 shadow-[0_0_20px_rgba(var(--primary),0.3)]">
                <Clapperboard className="h-10 w-10 text-primary" />
              </div>
              <h1 className="font-headline text-5xl md:text-6xl font-bold tracking-tighter bg-gradient-to-r from-white via-white/95 to-white/40 bg-clip-text text-transparent italic drop-shadow-2xl">
                The Director's Studio
              </h1>
            </div>
            <p className="text-white/80 text-lg md:text-xl font-medium tracking-tight border-l-2 border-primary/40 pl-4 max-w-2xl">
              Backstage of your cinematic journey.
            </p>
          </div>

          <div className="flex flex-row items-center gap-3 w-full sm:w-auto flex-wrap">
            {/* Fireside Recording Studio Quick-Launch */}
            <TooltipProvider>
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={() => router.push('/studio/fireside')}
                    data-hotspot-id="HS_STUDIO_FIRESIDE_BOOTH_BTN"
                    className="flex-1 sm:flex-none border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 hover:text-white hover:border-amber-400/60 transition-all font-bold tracking-tight shadow-[0_0_15px_rgba(245,158,11,0.15)]"
                  >
                    <Mic className="w-4 h-4 mr-2 text-amber-400 shrink-0" />
                    <span className="hidden sm:inline">🎙️ Fireside Studio Booth</span>
                    <span className="inline sm:hidden">Fireside</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[300px] p-3 text-xs leading-relaxed bg-neutral-900 border-white/10 text-white shadow-2xl">
                  <div className="flex gap-2">
                    <Mic className="w-4 h-4 text-amber-400 shrink-0" />
                    <p>Enter the distraction-free 4-Act Fireside recording booth with teleprompter and video recording.</p>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {/* Einstein Demo Quick-Start Button */}
            <TooltipProvider>
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        router.push('/studio/fireside?soundcheck=true');
                      } else {
                        router.push('/studio/production/p_einstein');
                      }
                    }}
                    data-hotspot-id="HS_STUDIO_TRY_DEMO_BTN"
                    className="flex-1 sm:flex-none border border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 hover:text-white hover:border-indigo-400/60 transition-all font-bold tracking-tight shadow-[0_0_15px_rgba(99,102,241,0.15)]"
                  >
                    <FlaskConical className="w-4 h-4 mr-2 text-indigo-400 shrink-0" />
                    <span className="hidden sm:inline">✨ Try Einstein Demo</span>
                    <span className="inline sm:hidden">Demo</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[300px] p-3 text-xs leading-relaxed bg-neutral-900 border-white/10 text-white shadow-2xl">
                  <div className="flex gap-2">
                    <FlaskConical className="w-4 h-4 text-indigo-400 shrink-0" />
                    <p>Test-drive the complete 5-Act Studio, teleprompter, and sensory anchors with Albert Einstein&apos;s spacetime memoir.</p>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <TooltipProvider>
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    onClick={handleCleanupMigration}
                    disabled={isCleaning}
                    data-hotspot-id="HS_STUDIO_OPTIMIZE_BTN"
                    className="flex-1 sm:flex-none border-dashed border-amber-500/30 text-amber-500/80 hover:bg-amber-500/10 hover:text-amber-500 transition-all font-bold tracking-tight"
                  >
                    {isCleaning ? <RefreshCcw className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                    <span className="hidden sm:inline">{isCleaning ? 'Optimising...' : 'Optimise Studio'}</span>
                    <span className="inline sm:hidden">{isCleaning ? '...' : 'Optimise'}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[300px] p-3 text-xs leading-relaxed bg-neutral-900 border-white/10 text-white shadow-2xl">
                  <div className="flex gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    <p>Optimise your workspace by removing empty draft shells and migrating legacy memories.</p>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </header>

        {/* First Flight 60-Second Micro-Onboarding Banner */}
        <FlightSimulatorCard />

        {/* Master Control Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-16" data-hotspot-id="HS_STUDIO_STATS_ROW">
          <StatCard 
            icon={<LayoutDashboard className="w-5 h-5" />} 
            label="Total Chapters" 
            value={stats.totalPossible} 
            color="primary"
            dataHotspotId="HS_STUDIO_STAT_TOTAL_CHAPTERS"
          />
          <StatCard 
            icon={<MonitorPlay className="w-5 h-5" />} 
            label="Recorded" 
            value={stats.recordedCount ?? (stats.published + (stats.preRelease || 0))} 
            subLabel={`${stats.videoCount ?? 0} Video • ${stats.audioCount ?? 0} Audio`}
            color="green"
            dataHotspotId="HS_STUDIO_STAT_RECORDED"
          />
          <StatCard 
            icon={<Clock className="w-5 h-5" />} 
            label="Written Drafts" 
            value={stats.textDraftsCount ?? stats.drafts} 
            subLabel="Awaiting Recording"
            color="amber"
            dataHotspotId="HS_STUDIO_STAT_DRAFTS"
          />
          <StatCard 
            icon={<History className="w-5 h-5" />} 
            label="Cinema Releases" 
            value={stats.published} 
            color="primary"
            dataHotspotId="HS_STUDIO_STAT_RELEASES"
          />
        </div>

        {/* Story Requests Section (Director only) */}
        <AnimatePresence>
          {requests.length > 0 && (
            <motion.section 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-16 relative overflow-hidden p-8 rounded-[32px] border border-primary/20 bg-primary/5"
            >
              <div className="absolute top-0 right-0 p-8 opacity-10">
                <MessageSquarePlus className="w-24 h-24 text-primary" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6">
                  <Badge className="bg-primary text-primary-foreground font-black text-[10px] uppercase tracking-widest px-3">New Requests</Badge>
                  <h2 className="font-headline text-3xl italic tracking-tight text-white">Guest Requests</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {requests.slice(0, 3).map((req) => (
                    <div key={req.id} className="p-5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                      <p className="text-[10px] text-primary font-black uppercase tracking-[.2em] mb-3">Audience Desire</p>
                      <h4 className="text-white font-bold text-lg leading-tight mb-2">"{req.promptTitle}"</h4>
                      <p className="text-white/40 text-xs mb-4 italic">Requested by {req.guestName}</p>
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="w-full border border-white/5 hover:bg-primary hover:text-primary-foreground text-[10px] uppercase font-black tracking-widest h-10"
                        onClick={() => handleStartChapter(req.promptId, false, '')}
                      >
                        Start Scene <ArrowRight className="ml-2 h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* MW-448 (#1): Last Worked On Quick-Resume Card + subtle Next to Tell action when In Cinema */}
        {currentlyWorkingEntry && (
          <div
            data-testid="HS_STUDIO_CURRENTLY_WORKING_BANNER"
            className="mb-12 p-5 rounded-3xl bg-gradient-to-r from-amber-500/15 via-neutral-900/90 to-neutral-900/80 border border-amber-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[10px] font-mono font-bold uppercase tracking-widest text-amber-200">
                  🕒 Last Worked On
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-neutral-800 border border-white/15 text-[10px] font-mono font-bold text-emerald-300">
                  {currentlyWorkingEntry.statusLabel}
                </span>
                <span className="text-xs font-mono text-stone-300">
                  {currentlyWorkingEntry.chapterTitle} · Scene {currentlyWorkingEntry.sceneNumber} ·{' '}
                  <span className="text-amber-300">{currentlyWorkingEntry.editedLabel}</span>
                </span>
              </div>
              <h3 className="font-headline text-2xl italic font-bold text-white truncate">
                {currentlyWorkingEntry.title}
              </h3>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              {currentlyWorkingEntry.isPublished && recommendedPromptId && (
                <Button
                  type="button"
                  variant="outline"
                  data-testid="HS_STUDIO_NEXT_TO_TELL_BTN"
                  onClick={() => handleStartChapter(recommendedPromptId, false, '')}
                  className="rounded-full px-4 h-10 border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-mono font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  Next to Tell <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                data-testid="HS_STUDIO_RESUME_WORKING_BTN"
                onClick={() =>
                  handleStartChapter(
                    currentlyWorkingEntry.promptId,
                    true,
                    currentlyWorkingEntry.chapterId
                  )
                }
                className="rounded-full px-6 h-10 bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono font-black text-xs uppercase tracking-wider shrink-0 cursor-pointer"
              >
                Resume Scene <ArrowRight className="ml-2 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Production Board */}
        <div className="space-y-24">
          {chapters.map((chapter) => {
              const isGroupPremium = chapter.id !== 'part-i';
              const isPrivilegedUser = user?.membershipTier === 'generational_vault' || (user as any)?.role === 'Super Admin';
              const canAccessGroup = !isGroupPremium || directorPassStatus === 'paid_host_pass_active' || isPrivilegedUser;

              return (
                <section key={chapter.id} className="relative">
                  <div className="flex items-center gap-6 mb-12">
                     <div className="flex flex-col" data-hotspot-id={`HS_STUDIO_CHAPTER_HEADER_${chapter.id}`}>
                        <span className="text-[10px] uppercase tracking-[0.5em] text-primary/60 font-black mb-1">Production Stage</span>
                        <h2 className="font-headline text-4xl italic text-white tracking-tight">
                          {chapter.title}
                        </h2>
                        {chapter.subtitle && (
                          <p className="text-xl text-primary/85 font-medium italic mt-1">
                            {chapter.subtitle}
                          </p>
                        )}
                     </div>
                     <div className="h-px flex-grow bg-gradient-to-r from-white/10 to-transparent" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {chapter.prompts.map((cp, promptIdx) => {
                      const isCompleted = !!cp.memory;
                      const isPremium = premiumPromptIds.has(cp.id);
                      const canAccess = !isPremium || directorPassStatus === 'paid_host_pass_active' || isPrivilegedUser;

                      const effectiveOnStartChapter = (promptId: string, isCompleted: boolean) => {
                        if (canAccess) {
                          handleStartChapter(promptId, isCompleted, chapter.id);
                        } else {
                          toast.info("Premium Prompt", { description: "Upgrade your account to unlock this and all other prompts." });
                        }
                      };
                      const cardMedia = resolveStudioCardMedia(cp.memory);

                      return (
                        <div key={cp.id} className="transform transition-all active:scale-[0.98]">
                          <PromptCard
                            promptId={cp.id}
                            memoryId={cp.memory?.id}
                            promptText={cp.title}
                            promptSubtitle={cp.subtitle}
                            storyScript={storyScripts[cp.id] || "No script available."}
                            isCompleted={isCompleted}
                            isRecommended={cp.id === recommendedPromptId}
                            isFlaggedForReuse={flaggedPromptIds.has(cp.id)}
                            isLoading={false}
                            onStartChapter={effectiveOnStartChapter}
                            onToggleFlagPrompt={handleToggleFlagPrompt}
                            canAccess={canAccess}
                            sceneNumber={promptIdx + 1}
                            partLabel={chapter.title.split(':')[0]}
                            hasRecordedMedia={cardMedia.hasRecordedMedia}
                            mediaMode={cardMedia.mediaMode}
                            mediaUrl={cardMedia.mediaUrl}
                            posterUrl={cardMedia.posterUrl}
                            durationSeconds={cardMedia.durationSeconds}
                            dateline={cardMedia.dateline}
                            originBadgeLabel={cardMedia.originBadgeLabel}
                            activeVisionLabel={cp.memory?.activeVisionLabel || null}
                            lastEditedLabel={formatMemoryUkEditedLabel(cp.memory as any)}
                            activityStatusLabel={
                              cp.memory ? resolveSceneActivityStatusLabel(cp.memory as any) : null
                            }
                            isCurrentlyWorking={currentlyWorkingEntry?.promptId === cp.id}
                            onPlayReel={
                              cardMedia.hasRecordedMedia
                                ? () =>
                                    setScreeningItem({
                                      cp,
                                      chapterTitle: chapter.title,
                                      sceneNumber: promptIdx + 1,
                                      media: cardMedia,
                                    })
                                : undefined
                            }
                            memoryDescription={(() => {
                              const isTemplate = (t?: string) => {
                                if (!t) return true;
                                const clean = t.replace(/<[^>]*>/g, '').trim();
                                return (
                                  clean.includes("Your birthplace, family roots") ||
                                  clean.includes("Let's begin the story of you") ||
                                  clean.includes("Enter the core of your memory") ||
                                  clean.includes("Select a prompt to begin")
                                );
                              };
                              const authenticText = [cp.memory?.prose, cp.memory?.originalHook, cp.memory?.description]
                                .find(t => t && !isTemplate(t));
                              return authenticText ? stripScreenplayCues(authenticText) : undefined;
                            })()}
                            status={cp.memory?.status}
                            prompt={{ id: cp.id, title: cp.title, description: cp.description, text: { en: cp.title, gu: '' }, isFlaggedForReuse: false }} // Minimal prompt object for compat
                          />
                        </div>
                      );
                    })}

                    {/* Add Your Own Memory Card */}
                    <TooltipProvider>
                      <Tooltip delayDuration={canAccessGroup ? 300 : 0}>
                        <TooltipTrigger asChild>
                          <div 
                            data-hotspot-id={`HS_STUDIO_ADD_CUSTOM_MEMORY_${chapter.id}`}
                            onClick={() => {
                              const hasActivePass = directorPassStatus === 'free_host_pass_active' || directorPassStatus === 'paid_host_pass_active' || isPrivilegedUser;
                              if (!hasActivePass) {
                                setUpsellFeature("creating new scenes");
                                setIsUpsellOpen(true);
                                return;
                              }
                              if (canAccessGroup) {
                                router.push(`/add-memory?custom=true&groupId=${chapter.id}`);
                              } else {
                                router.push('/settings');
                              }
                            }}
                            className={cn(
                              "relative flex flex-col items-center justify-center p-8 rounded-[32px] border-2 border-dashed transition-all cursor-pointer min-h-[220px] sm:min-h-[300px] text-center shadow-2xl group overflow-hidden bg-white/5 hover:bg-white/10",
                              canAccessGroup 
                                ? "border-primary/20 hover:border-primary/60" 
                                : "opacity-40 grayscale border-muted-foreground/20"
                            )}
                          >
                            <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            
                            {!canAccessGroup && (
                              <div className="absolute top-6 flex items-center text-amber-500 text-[10px] font-black uppercase tracking-widest">
                                <Lock className="h-3 w-3 mr-1" /> Premium Access
                              </div>
                            )}

                            <div className={cn(
                              "mb-6 p-6 rounded-3xl transition-all shadow-2xl bg-white/5 text-primary group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground duration-700",
                              !canAccessGroup && "bg-neutral-800 text-neutral-500"
                            )}>
                              <Plus className="h-10 w-10" />
                            </div>

                            <h3 className={cn(
                              "font-headline text-3xl mb-2 tracking-tight italic",
                              canAccessGroup ? "text-white" : "text-neutral-500"
                            )}>
                              Add Scene
                            </h3>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/40 group-hover:text-primary/70 transition-colors">
                              Personal Production
                            </p>
                          </div>
                        </TooltipTrigger>
                        {!canAccessGroup && (
                          <TooltipContent className="bg-primary text-primary-foreground border-none shadow-2xl p-6 max-w-[320px] rounded-[32px]">
                             <div className="space-y-4">
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-white/20 rounded-xl"><Lock className="h-5 w-5" /></div>
                                <p className="font-headline text-2xl italic">Premium Chapter</p>
                              </div>
                              <p className="text-sm leading-relaxed opacity-90 font-medium">
                                Upgrade your Director Pass to unlock unlimited freeform recording for this chapter.
                              </p>
                            </div>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </section>
              );
            })}
        </div>
      </div>

      <DirectorialUpsellDialog
        isOpen={isUpsellOpen}
        onClose={() => setIsUpsellOpen(false)}
        requiredFeature={upsellFeature}
      />

      {/* MW-431 (2A): Single Shared Root 2.39:1 Screening Room Lightbox on /studio */}
      <FiresideCinemaLightbox
        isOpen={Boolean(screeningItem)}
        onClose={() => setScreeningItem(null)}
        hideDiscardControl={true}
        tvRoomHref={
          screeningItem?.cp.memory?.id
            ? `/cinema/tv?id=${encodeURIComponent(screeningItem.cp.memory.id)}`
            : null
        }
        sceneTitle={screeningItem?.cp.title || 'Story Scene'}
        chapterTitle={screeningItem?.chapterTitle || null}
        sceneNumber={screeningItem?.sceneNumber ?? null}
        location={
          screeningItem?.cp.memory?.narratorLocationAtEvent ||
          screeningItem?.cp.memory?.location ||
          null
        }
        year={
          screeningItem?.cp.memory?.dateComponents?.year &&
          screeningItem.cp.memory.dateComponents.year !== 'none'
            ? screeningItem.cp.memory.dateComponents.year
            : screeningItem?.cp.memory?.year ?? null
        }
        age={
          screeningItem?.cp.memory?.narratorAgeAtTime ??
          screeningItem?.cp.memory?.age ??
          null
        }
        narratorName={(user as any)?.displayName || null}
        hasBurnedInTitleSlate={Boolean((screeningItem?.cp.memory as any)?.hasBurnedInTitleSlate)}
        mediaUrl={screeningItem?.media.mediaUrl || null}
        mediaMode={screeningItem?.media.mediaMode || 'video'}
        photos={screeningItem?.media.photos || []}
        posterUrl={screeningItem?.media.posterUrl || null}
        durationSeconds={screeningItem?.media.durationSeconds || 0}
        soundtrackUrl={
          screeningItem?.cp.memory?.fusionManifest?.soundtrackUrl ||
          screeningItem?.cp.memory?.structuredScript?.generatedSoundtrackUrl ||
          null
        }
        moodTag={screeningItem?.cp.memory?.moodTag}
      />
    </div>
  );
}

function StatCard({ 
  icon, 
  label, 
  value, 
  subLabel, 
  color = 'primary',
  dataHotspotId
}: { 
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subLabel?: string;
  color?: 'primary' | 'green' | 'amber';
  dataHotspotId?: string;
}) {
  const colorMap = {
    primary: 'border-primary/20 text-primary bg-primary/5',
    green: 'border-green-500/20 text-green-500 bg-green-500/5',
    amber: 'border-amber-500/20 text-amber-500 bg-amber-500/5'
  };

  return (
    <div 
      data-hotspot-id={dataHotspotId}
      className={cn("p-6 rounded-[32px] border backdrop-blur-md shadow-2xl relative overflow-hidden group", colorMap[color])}
    >
      <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
        {React.isValidElement(icon) && React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-24 h-24" })}
      </div>
      <div className="flex items-center gap-3 mb-6 opacity-70">
        {icon}
        <p className="text-[10px] font-black uppercase tracking-widest">{label}</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-5xl font-headline font-bold text-white leading-none tracking-tighter italic">{value}</p>
        {subLabel && <p className="text-[10px] font-black uppercase tracking-widest opacity-50 mt-2">{subLabel}</p>}
      </div>
    </div>
  );
}

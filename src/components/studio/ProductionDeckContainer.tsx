'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useStudioData } from '@/hooks/studio/useStudioData';
import { storyScripts } from '@/lib/storyScripts';
import { doc, getDoc, updateDoc, setDoc, addDoc, collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import ProductionDeck from './ProductionDeck';
import { Loader2, Plus, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { resolveTemplateFixture, resolveTemplateFixtureAsync } from '@/utils/templateResolver';
import { FIRST_FLIGHT_FIXTURE } from '@/lib/fixtures/firstFlightFixture';
import { MobilePortalOverlay } from './overlays/MobilePortalOverlay';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useFoldableCanvas } from '@/hooks/useFoldableCanvas';
import { useAdaptiveSurface, resolveFiresideSceneId } from '@/hooks/useAdaptiveSurface';
import { resolvePromptIdFromSceneId, resolveSceneFromPromptId, getSceneById } from '@/lib/curriculum/masterStoryStructure';
import { getQaFixtureDocId, createQaFixtureMemory } from '@/lib/qa/qaFixtureSeeder';

interface ProductionDeckContainerProps {
  promptId: string;
  isModal?: boolean;
}

export function ProductionDeckContainer({ promptId, isModal = false }: ProductionDeckContainerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { chapters, memories, isLoading: studioLoading } = useStudioData(user?.uid || 'guest');
  const pathname = usePathname();
  
  // THE INVISIBLE DISMISSAL: If we are in modal mode but navigated away from production, 
  // we must return null to ensure the "layering" doesn't block the dashboard.
  const isProductionRoute = pathname?.includes('/production/');

  const { isPureTouchDevice, preferredSurface, switchToSurface } = useAdaptiveSurface();
  const { width: windowWidth, isFoldableOrTabletCanvas } = useFoldableCanvas();
  const isRemoteLens = searchParams.get('room') === 'solo' || searchParams.get('mode') === 'remote-lens';
  const isFoldedCoverTouch = isPureTouchDevice && windowWidth > 0 && windowWidth < 768 && !isFoldableOrTabletCanvas && !isRemoteLens;
  const showMobileGuard = isFoldedCoverTouch && preferredSurface !== 'soundstage';

  // INVARIANT (MW-475): When a pure-touch foldable closes back to cover width while sticky mw_preferred_surface === 'soundstage',
  // surface a non-destructive 1-tap Fireside switch banner instead of trapping or auto-navigating mid-take.
  const [foldSwitchBannerDismissed, setFoldSwitchBannerDismissed] = useState(false);
  const wasLargeFoldableRef = useRef(false);
  useEffect(() => {
    const isNowLarge = isFoldableOrTabletCanvas || windowWidth >= 768;
    if (wasLargeFoldableRef.current && isFoldedCoverTouch) {
      setFoldSwitchBannerDismissed(false);
    }
    wasLargeFoldableRef.current = isNowLarge;
  }, [isFoldableOrTabletCanvas, windowWidth, isFoldedCoverTouch]);
  const showFoldedFiresideBanner = isFoldedCoverTouch && preferredSurface === 'soundstage' && !foldSwitchBannerDismissed;
  
  const [selectedProductionData, setSelectedProductionData] = useState<any>(null);
  const [resolvedAsyncTemplate, setResolvedAsyncTemplate] = useState<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [isNotFound, setIsNotFound] = useState(false);
  
  // To avoid circular layout state, we just keep it simple. If it's modal, we use takeover.
  // We can still support the drawer mode if needed, but takeover is the default.
  const [layoutMode, setLayoutMode] = useState<'takeover' | 'drawer'>('takeover');

  const lastLoadedId = useRef<string | null>(null);
  const lastLocalUpdateRef = useRef<number>(0);
  const deckRef = useRef<any>(null);
  // Track the previous authenticated UID so we only clear rehydration state on
  // a genuine user-switch (login/logout), not on same-user Firebase token refreshes.
  // Firebase re-validates the auth token during browser events such as the system
  // print dialog closing (Chrome tab suspension/resume), emitting a new User object
  // with the identical UID — which previously caused a spurious full state reset.
  const prevUidRef = useRef<string | null | undefined>(undefined);

  // Reset container state when the authenticated user GENUINELY changes (login/logout).
  // Guards against two false-positive triggers:
  //   1. Same-user Firebase token refresh: Firebase emits a new User object with the
  //      same UID during Chrome tab resume events (e.g. after the system print dialog
  //      closes). The UID string is identical — no state reset needed.
  //   2. Active print session: window.__mwPrintGuard is set by autobiographyExporter
  //      while the print dialog is open. Auth token re-validation during this window
  //      must never clear loaded memory state or reset the studio stage.
  useEffect(() => {
    const currentUid = user?.uid ?? null;

    // Skip if this is the very first mount evaluation (prevUid === undefined)
    if (prevUidRef.current === undefined) {
      prevUidRef.current = currentUid;
      return;
    }

    // Skip if the UID string has not actually changed (same-user token refresh)
    if (prevUidRef.current === currentUid) {
      return;
    }

    // Skip if a print operation is actively in progress
    if (typeof window !== 'undefined' && (window as any).__mwPrintGuard === true) {
      console.log('[ProductionDeckContainer] Auth event suppressed: print guard is active.');
      prevUidRef.current = currentUid;
      return;
    }

    // Genuine user change — clear all cached state to prevent cross-login data leaks
    console.log('[ProductionDeckContainer] Auth user state changed. Clearing local rehydration guards...');
    prevUidRef.current = currentUid;
    lastLoadedId.current = null;
    setIsReady(false);
    setIsNotFound(false);
    setSelectedProductionData(null);
   
  }, [user?.uid]);

  // 4-Second Timeout Safety Guard: Prevent hanging indefinitely on a black loading screen
  useEffect(() => {
    if (isReady) {
      setIsNotFound(false);
      return;
    }

    const timer = setTimeout(() => {
      if (!isReady && !selectedProductionData) {
        console.warn(`[ProductionDeckContainer] Stage resolution timeout reached for ID "${promptId}". Displaying recovery shield.`);
        setIsNotFound(true);
      }
    }, 4000);

    return () => clearTimeout(timer);
  }, [isReady, promptId, selectedProductionData]);

  // Direct Firestore Document / Prompt Resolution:
  // If promptId is a document ID or a prompt ID (e.g. p1), fetch directly from Firestore on mount
  // so direct URL navigation & parallel tabs load in <100ms without waiting for full collection listeners.
  useEffect(() => {
    let active = true;

    async function resolveDirectDocument() {
      if (!promptId || isReady || (selectedProductionData?.id === promptId && isReady)) return;

      try {
        const isCleanSlate = searchParams.get('clean_slate') === 'true';
        const qaSeed = searchParams.get('qa_seed');

        // QA Sandbox Fixture Override (GOV-MW-163)
        if (qaSeed && user?.uid) {
          const fixtureId = getQaFixtureDocId(user.uid, qaSeed);
          let fixtureSnap = await getDoc(doc(db, 'users', user.uid, 'memories', fixtureId));
          if (!fixtureSnap.exists()) {
            fixtureSnap = await getDoc(doc(db, 'memories', fixtureId));
          }
          if (active && fixtureSnap.exists()) {
            const fetchedMemory = { id: fixtureSnap.id, ...fixtureSnap.data() };
            setSelectedProductionData(fetchedMemory);
            setIsReady(true);
            setIsNotFound(false);
            lastLoadedId.current = promptId;
            return;
          } else if (active) {
            const newFixture = createQaFixtureMemory({
              itemId: qaSeed,
              userId: user.uid,
              sceneId: promptId,
              promptId: resolvePromptIdFromSceneId(promptId) || promptId,
            });
            setSelectedProductionData(newFixture);
            setIsReady(true);
            setIsNotFound(false);
            lastLoadedId.current = promptId;
            return;
          }
        }

        const isNewDeck = promptId.startsWith('new-') || promptId === 'new';

        // Clean Slate or New Deck: Skip restoring previous user drafts to show pristine unwritten stage
        if (isCleanSlate || isNewDeck) {
          console.log(`[ProductionDeckContainer] Clean slate or new deck active for "${promptId}". Initializing clean blank draft.`);
          const blankMemory = {
            id: isNewDeck ? promptId : (promptId || 'new-production-deck'),
            title: '',
            description: '',
            originalHook: '',
            promptId: promptId,
            status: 'draft',
            prose: '',
            sensoryConfig: [],
            narratorAgeAtTime: 0,
            age: 0,
            dateComponents: { day: 'none', month: 'none', year: 'none' },
            year: undefined,
            timeframeScope: 'Year',
            durationQuantity: 1,
            durationUnit: 'years',
            location: '',
            country: '',
            narratorLocationAtEvent: '',
            modality: searchParams.get('modality') === 'vocal' ? 'voice' : (searchParams.get('modality') === 'scribe' ? 'pen' : null)
          };
          setSelectedProductionData(blankMemory);
          setIsReady(true);
          setIsNotFound(false);
          lastLoadedId.current = promptId;
          return;
        }

        console.log(`[ProductionDeckContainer] Executing direct Firestore lookup for prompt/document ID "${promptId}"...`);
        
        // 1. Direct document lookup in root collection
        let docSnap = await getDoc(doc(db, 'memories', promptId));

        // 2. Direct document lookup in user collection
        if (!docSnap.exists() && user?.uid) {
          docSnap = await getDoc(doc(db, 'users', user.uid, 'memories', promptId));
        }

        if (active && docSnap.exists()) {
          const rawData = docSnap.data() as any;
          const isFirstFlight = docSnap.id === 'first_flight_rehearsal' || promptId === 'first_flight_rehearsal' || rawData?.isFlightSimulator;
          const fetchedMemory = {
            id: docSnap.id,
            ...rawData,
            ...(isFirstFlight ? {
              description: FIRST_FLIGHT_FIXTURE.description,
              originalHook: FIRST_FLIGHT_FIXTURE.originalHook,
            } : {})
          };
          console.log(`[ProductionDeckContainer] Direct Firestore document lookup succeeded for "${promptId}". Title: "${(fetchedMemory as any).title}", Stage: ${(fetchedMemory as any).productionStage}`);
          setSelectedProductionData(fetchedMemory);
          setIsReady(true);
          setIsNotFound(false);
          lastLoadedId.current = promptId;
          return;
        }

        // 3. Direct promptId/sceneId query in user's memories (e.g. promptId is "p1", "part-1-scene-1", etc.)
        // DEMO SANDBOX ISOLATION: Never match historical demo templates (e.g. p_einstein) to user memories
        if (active && user?.uid && promptId !== 'p_einstein') {
          const targetPromptId = resolveSceneFromPromptId(promptId)?.promptId || resolvePromptIdFromSceneId(promptId) || promptId;
          let userMemQuery = query(collection(db, 'users', user.uid, 'memories'), where('promptId', '==', targetPromptId));
          let userMemSnap = await getDocs(userMemQuery);

          if (active && userMemSnap.empty && promptId !== targetPromptId) {
            userMemQuery = query(collection(db, 'users', user.uid, 'memories'), where('sceneId', '==', promptId));
            userMemSnap = await getDocs(userMemQuery);
          }
          
          if (active && !userMemSnap.empty) {
            const sortedDocs = userMemSnap.docs.slice().sort((docA, docB) => {
              const dataA = docA.data() as any;
              const dataB = docB.data() as any;
              const aIsTest = docA.id.includes('test') || dataA.isTestFixture ? 1 : 0;
              const bIsTest = docB.id.includes('test') || dataB.isTestFixture ? 1 : 0;
              if (aIsTest !== bIsTest) return aIsTest - bIsTest;

              const aCompleted = (dataA.status === 'published' || dataA.status === 'pre-release' || (dataA.productionStage ?? 0) > 0) ? 1 : 0;
              const bCompleted = (dataB.status === 'published' || dataB.status === 'pre-release' || (dataB.productionStage ?? 0) > 0) ? 1 : 0;
              if (aCompleted !== bCompleted) return bCompleted - aCompleted;

              return 0;
            });
            const foundDoc = sortedDocs[0];
            const fetchedMemory = { id: foundDoc.id, ...foundDoc.data() };
            console.log(`[ProductionDeckContainer] Direct promptId/sceneId query succeeded for "${promptId}". Found document ID: "${foundDoc.id}", Title: "${(fetchedMemory as any).title}", Stage: ${(fetchedMemory as any).productionStage}`);
            setSelectedProductionData(fetchedMemory);
            setIsReady(true);
            setIsNotFound(false);
            lastLoadedId.current = promptId;
            return;
          }
        }

        // 4. FIRST FLIGHT SYNCHRONOUS FALLBACK:
        // If promptId is 'first_flight_rehearsal' or 'prologue-flight-simulator', boot instantly from FIRST_FLIGHT_FIXTURE
        if (active && (promptId === 'first_flight_rehearsal' || promptId === 'prologue-flight-simulator')) {
          console.log(`[ProductionDeckContainer] Booting First Flight rehearsal from synchronous fixture...`);
          setSelectedProductionData(FIRST_FLIGHT_FIXTURE);
          setIsReady(true);
          setIsNotFound(false);
          lastLoadedId.current = promptId;
          return;
        }
      } catch (err) {
        console.warn("[ProductionDeckContainer] Direct document resolution warning:", err);
      }
    }

    resolveDirectDocument();

    return () => {
      active = false;
    };
  }, [promptId, isReady, selectedProductionData?.id, user?.uid]);

  // Scroll to top on modal exit/unmount to prevent Next.js layout shift clamping bugs
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined') {
        setTimeout(() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 50);
      }
    };
  }, []);

  // Pre-load dynamic templates asynchronously on mount or ID transitions
  useEffect(() => {
    let active = true;
    async function loadTemplate() {
      const res = await resolveTemplateFixtureAsync(promptId);
      if (active) {
        setResolvedAsyncTemplate(res);
      }
    }
    loadTemplate();
    return () => {
      active = false;
    };
  }, [promptId]);

  useEffect(() => {
    const isCleanSlate = searchParams.get('clean_slate') === 'true';
    const isNewDeck = promptId.startsWith('new-') || promptId === 'new';
    const qaSeed = searchParams.get('qa_seed');

    if ((isCleanSlate || isNewDeck || Boolean(qaSeed)) && isReady && lastLoadedId.current === promptId) {
      return;
    }

    // CRITICAL: If auth is loading, or studio data is loading for an authenticated user, wait!
    // Never prematurely initialize a blank template draft while user memories are loading in flight!
    if (authLoading || (user && studioLoading) || !chapters.length) {
      if ((isCleanSlate || isNewDeck) && !isReady) {
        const blankMemory = {
          id: isNewDeck ? promptId : (promptId || 'new-production-deck'),
          title: '',
          description: '',
          originalHook: '',
          promptId: promptId,
          status: 'draft',
          originSurface: 'soundstage_desktop',
          surfaceOrigin: 'desktop_soundstage',
          editingAuthority: 'desktop_locked',
          prose: '',
          sensoryConfig: [],
          narratorAgeAtTime: 0,
          age: 0,
          dateComponents: { day: 'none', month: 'none', year: 'none' },
          year: undefined,
          timeframeScope: 'Year',
          durationQuantity: 1,
          durationUnit: 'years',
          location: '',
          country: '',
          narratorLocationAtEvent: '',
          modality: searchParams.get('modality') === 'vocal' ? 'voice' : (searchParams.get('modality') === 'scribe' ? 'pen' : null)
        };
        setSelectedProductionData(blankMemory);
        setIsReady(true);
        setIsNotFound(false);
        lastLoadedId.current = promptId;
      }
      return;
    }

    const chapterPrompts = chapters.flatMap(c => c.prompts);
    const targetPromptId = resolveSceneFromPromptId(promptId)?.promptId || resolvePromptIdFromSceneId(promptId) || promptId;
    const isTemplateId = chapterPrompts.some(p => p.id === promptId || p.id === targetPromptId);

    // Resolve cp from template ID or dynamically matched memory ID
    let cp = chapterPrompts.find(p => p.id === promptId || p.id === targetPromptId);
    if (cp) {
      cp = { ...cp };
    } else if (memories) {
      let matchedMemory = null;
      if (qaSeed && user?.uid) {
        const fixtureId = getQaFixtureDocId(user.uid, qaSeed);
        matchedMemory = memories.find((m) => m.id === fixtureId);
      } else {
        matchedMemory = memories.find(
          (m) => m.id === promptId || m.promptId === promptId || m.promptId === targetPromptId || (m as any).sceneId === promptId
        );
      }
      if (matchedMemory) {
        // Trace backward: Follow the chain of memory promptIds recursively until we find a match in static templates
        let currentPromptId = matchedMemory.promptId;
        let template = chapterPrompts.find(
          p => p.id === currentPromptId || (currentPromptId ? p.id === (resolveSceneFromPromptId(currentPromptId)?.promptId || resolvePromptIdFromSceneId(currentPromptId)) : false)
        );
        const visitedIds = new Set<string>([matchedMemory.id]);
        
        while (!template && currentPromptId && !visitedIds.has(currentPromptId)) {
          visitedIds.add(currentPromptId);
          const parentMemory = memories.find(
            m => m.id === currentPromptId || m.promptId === currentPromptId || (m as any).sceneId === currentPromptId
          );
          if (parentMemory) {
            currentPromptId = parentMemory.promptId;
            template = chapterPrompts.find(
              p => p.id === currentPromptId || (currentPromptId ? p.id === (resolveSceneFromPromptId(currentPromptId)?.promptId || resolvePromptIdFromSceneId(currentPromptId)) : false)
            );
          } else {
            break;
          }
        }
        
        if (template) {
          cp = { ...template, memory: matchedMemory };
        } else {
          // Robust Fallback: Synthesize prompt template wrapper for custom/freestyle memories
          cp = {
            id: matchedMemory.promptId || matchedMemory.id,
            title: matchedMemory.title || 'Untitled Memory',
            description: matchedMemory.description || '',
            category: (matchedMemory as any).category || 'personal',
            memory: matchedMemory
          } as any;
        }
      }
    }

    // Robust Fallback: Synthesize prompt template wrapper for First Flight rehearsal
    if (!cp && (promptId === 'first_flight_rehearsal' || promptId === 'prologue-flight-simulator')) {
      cp = {
        id: FIRST_FLIGHT_FIXTURE.id!,
        title: FIRST_FLIGHT_FIXTURE.title!,
        description: FIRST_FLIGHT_FIXTURE.description!,
        category: 'personal',
        memory: FIRST_FLIGHT_FIXTURE as any
      } as any;
    }

    // Robust Fallback: Synthesize prompt template wrapper for Clean Slate or New Deck
    if (!cp && (isCleanSlate || isNewDeck)) {
      cp = {
        id: promptId,
        title: '',
        description: '',
        category: 'personal',
      } as any;
    }

    // If it is not a template ID, and we haven't resolved cp (the memory), we must wait for it to sync
    if (!isTemplateId && !cp) {
      if (!user && !authLoading) {
        console.log(`[ProductionDeckContainer] Guest user attempted to access document URL "${promptId}". Redirecting to gateway...`);
        router.push(`/login?reason=unauthenticated&redirect=/studio/production/${promptId}`);
        return;
      }
      console.log(`[ProductionDeckContainer] URL ID "${promptId}" is an existing document, but not yet loaded in memories. Waiting for sync...`);
      return;
    }

    // GUARD: Only initialize data once per resolved prompt to prevent "Split-Brain" resets
    // when background Firestore snapshots fire.
    if (lastLoadedId.current === promptId && isReady) {
      if (cp?.memory) {
         // SHIELD: If we recently updated locally, ignore background snapshots for 2 seconds
         // to allow Firestore to catch up and prevent "text regression" flickers.
         if (Date.now() - lastLocalUpdateRef.current < 2000) return;

         // Only update if there's a meaningful change
         const hasIdTransition = cp.memory.id && !selectedProductionData?.id;
         const hasDataUpdate = (cp.memory.description !== undefined && cp.memory.description !== selectedProductionData?.description) || 
                               (cp.memory.prose !== undefined && cp.memory.prose !== selectedProductionData?.prose) ||
                               (cp.memory.productionStage !== undefined && cp.memory.productionStage !== selectedProductionData?.productionStage) ||
                               cp.memory.id !== selectedProductionData?.id ||
                               (cp.memory.narratorAgeAtTime !== undefined && cp.memory.narratorAgeAtTime !== selectedProductionData?.narratorAgeAtTime);

         if (hasIdTransition || hasDataUpdate) {
            const isFirstFlight = cp.memory.id === 'first_flight_rehearsal' || promptId === 'first_flight_rehearsal' || (cp.memory as any).isFlightSimulator;
            console.log(`[ProductionDeckContainer] Firestore update synced to local state. Stage: ${cp.memory.productionStage}`);
            setSelectedProductionData((prev: any) => ({
              ...prev,
              ...cp.memory,
              promptId: cp.id, // Enforce clean root prompt ID in local state update
              ...(isFirstFlight ? {
                description: FIRST_FLIGHT_FIXTURE.description,
                originalHook: FIRST_FLIGHT_FIXTURE.originalHook,
              } : {})
            }));
         }
      }
      return;
    }

    let memoryToEdit = null;

    if (cp?.memory) {
        console.log(`[ProductionDeckContainer] Loading existing memory document "${cp.memory.id}" (stage: ${cp.memory.productionStage}) for template "${cp.id}"`);
        
        // Sync browser URL bar to point to the actual document ID if we loaded via template ID
        if (promptId === cp.id && typeof window !== 'undefined') {
          const actParam = searchParams.get('act') ? `?act=${searchParams.get('act')}` : '';
          console.log(`[ProductionDeckContainer] Syncing browser URL bar template path "/production/${cp.id}" to document ID "/production/${cp.memory.id}${actParam}"`);
          window.history.replaceState(null, '', `/studio/production/${cp.memory.id}${actParam}`);
        }

        const pid = cp.id; // Enforce resolved root template ID
        const script = pid ? storyScripts[pid] : '';
        const formattedProse = script ? `<p>${script.split('\\n').join('</p><p>')}</p>` : '';
        
        let loadedProse = cp.memory.prose || cp.memory.content || '';
        if (!loadedProse || loadedProse === '<p></p>' || loadedProse === '<p><br></p>' || loadedProse.trim() === '') {
            loadedProse = formattedProse;
        }

        const isFirstFlight = cp.memory.id === 'first_flight_rehearsal' || promptId === 'first_flight_rehearsal' || (cp.memory as any).isFlightSimulator;
        memoryToEdit = {
            ...cp.memory,
            title: cp.memory.title || cp.title || '',
            promptId: cp.id, // Enforce resolved root template ID to break the chain at client-side source
            prose: loadedProse,
            ...(isFirstFlight ? {
                description: FIRST_FLIGHT_FIXTURE.description,
                originalHook: FIRST_FLIGHT_FIXTURE.originalHook,
            } : {})
        };
    } else {
        // New Production Draft
        const template = cp;
        const templateId = cp?.id || promptId;
        console.log(`[ProductionDeckContainer] Initializing new production draft for template "${templateId}"`);
        
        const draftScript = (isCleanSlate || isNewDeck) ? '' : (templateId ? storyScripts[templateId] : '');
        const draftFormattedProse = draftScript ? `<p>${draftScript.split('\\n').join('</p><p>')}</p>` : '';

        // Hydrate dynamically using synchronous fixture registry (0ms) or resolved asynchronous template state
        const resolvedTemplate = (isCleanSlate || isNewDeck) ? null : (resolveTemplateFixture(templateId) || resolvedAsyncTemplate);
        
        let initialSensoryConfig: any[] = [];
        let initialProse = draftFormattedProse;
        
        if (resolvedTemplate) {
          initialSensoryConfig = resolvedTemplate.sensoryConfig || [];
          initialProse = resolvedTemplate.prose ? `<p>${resolvedTemplate.prose.split('\n').join('</p><p>')}</p>` : draftFormattedProse;
        }

        memoryToEdit = {
          title: resolvedTemplate ? resolvedTemplate.title : (template?.title || ''),
          description: resolvedTemplate ? resolvedTemplate.description : (template?.description || ''),
          originalHook: resolvedTemplate?.originalHook || (resolvedTemplate ? resolvedTemplate.description : (template?.description || '')),
          promptId: templateId,
          status: 'draft',
          originSurface: 'soundstage_desktop',
          surfaceOrigin: 'desktop_soundstage',
          editingAuthority: 'desktop_locked',
          prose: initialProse,
          sensoryConfig: initialSensoryConfig,
          sensory: resolvedTemplate?.sensory || undefined,
          narratorAgeAtTime: resolvedTemplate?.narratorAgeAtTime !== undefined ? resolvedTemplate.narratorAgeAtTime : (resolvedTemplate?.age ?? 0),
          age: resolvedTemplate?.age ?? resolvedTemplate?.narratorAgeAtTime ?? 0,
          dateComponents: resolvedTemplate?.dateComponents || (resolvedTemplate?.year ? { day: 'none', month: 'none', year: String(resolvedTemplate.year) } : undefined),
          year: resolvedTemplate?.year ? Number(resolvedTemplate.year) : undefined,
          timeframeScope: resolvedTemplate?.timeframeScope || 'Year',
          durationQuantity: resolvedTemplate?.durationQuantity ?? 1,
          durationUnit: resolvedTemplate?.durationUnit || 'years',
          location: resolvedTemplate?.location || resolvedTemplate?.narratorLocationAtEvent || '',
          country: resolvedTemplate?.country || '',
          narratorLocationAtEvent: resolvedTemplate?.narratorLocationAtEvent || resolvedTemplate?.location || '',
          acts: resolvedTemplate?.acts,
          modality: searchParams.get('modality') === 'vocal' ? 'voice' : (searchParams.get('modality') === 'scribe' ? 'pen' : null)
        };
    }

    if (memoryToEdit) {
        setSelectedProductionData(memoryToEdit);
        setIsReady(true);
        lastLoadedId.current = promptId;
    }
  }, [promptId, chapters, memories, studioLoading, authLoading, isReady, resolvedAsyncTemplate, user, router, selectedProductionData?.id]);

  // Unified Cross-Surface BroadcastChannel & Direct Document onSnapshot Subscription (Card 51 Parity)
  useEffect(() => {
    if (typeof window === 'undefined' || !selectedProductionData) return;
    const activeDocId = selectedProductionData.id;
    const rawId = (selectedProductionData as any).sceneId || selectedProductionData.promptId || promptId;
    const activeCanonicalSceneId = resolveSceneFromPromptId(rawId)?.id || getSceneById(rawId)?.id || rawId;

    const applyIncomingProse = (incomingProse?: string, incomingDesc?: string) => {
      const nextText = (incomingProse ?? incomingDesc ?? '').trim();
      if (!nextText) return;
      setSelectedProductionData((prev: any) => {
        if (!prev) return prev;
        if (prev.description === nextText && prev.prose === nextText) return prev;
        return {
          ...prev,
          prose: nextText,
          description: nextText,
        };
      });
    };

    const handleSyncMsg = (msg: any) => {
      if (!msg) return;
      const msgCanonical = resolveSceneFromPromptId(msg.sceneId)?.id || getSceneById(msg.sceneId)?.id || msg.sceneId;
      const isMatch =
        msg.sceneId === promptId ||
        msg.sceneId === activeDocId ||
        (msg.docId && msg.docId === activeDocId) ||
        Boolean(activeCanonicalSceneId && msgCanonical === activeCanonicalSceneId);
      if (isMatch) {
        if (typeof msg.prose === 'string') {
          applyIncomingProse(msg.prose, msg.prose);
        }
        if (msg.coordinates) {
          setSelectedProductionData((prev: any) => {
            if (!prev) return prev;
            return {
              ...prev,
              location: msg.coordinates.location ?? prev.location,
              narratorLocationAtEvent: msg.coordinates.location ?? prev.narratorLocationAtEvent,
              country: msg.coordinates.country ?? prev.country,
              dateComponents: {
                ...prev.dateComponents,
                ...(msg.coordinates.day !== undefined ? { day: msg.coordinates.day } : {}),
                ...(msg.coordinates.month !== undefined ? { month: msg.coordinates.month } : {}),
                ...(msg.coordinates.year !== undefined ? { year: String(msg.coordinates.year) } : {}),
              },
              year: msg.coordinates.year ? Number(msg.coordinates.year) : prev.year,
              narratorAgeAtTime: msg.coordinates.narratorAgeAtTime ?? prev.narratorAgeAtTime,
              age: msg.coordinates.narratorAgeAtTime ?? prev.age,
            };
          });
        }
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel('mw_script_sync');
        channel.onmessage = (event: MessageEvent<any>) => handleSyncMsg(event.data);
      }
    } catch {}

    const onCustomSync = (e: Event) => handleSyncMsg((e as CustomEvent).detail);
    window.addEventListener('mw:script-sync', onCustomSync);

    let unsubDoc: (() => void) | null = null;
    if (
      db &&
      user?.uid &&
      activeDocId &&
      !activeDocId.startsWith('memoir_') &&
      activeDocId !== 'p_einstein' &&
      activeDocId !== 'first_flight_rehearsal'
    ) {
      try {
        unsubDoc = onSnapshot(doc(db, 'users', user.uid, 'memories', activeDocId), (snap) => {
          if (!snap.exists()) return;
          if (Date.now() - lastLocalUpdateRef.current < 1500) return;
          const snapData = snap.data() as any;
          if (snapData?.prose !== undefined || snapData?.description !== undefined) {
            applyIncomingProse(snapData.prose, snapData.description);
          }
        });
      } catch {}
    }

    return () => {
      try { channel?.close(); } catch {}
      window.removeEventListener('mw:script-sync', onCustomSync);
      try { unsubDoc?.(); } catch {}
    };
  }, [promptId, user?.uid, selectedProductionData?.id, selectedProductionData?.promptId]);

  const handleUpdateProduction = useCallback(async (updatedDataOrFn: any) => {
    if (!user) return;
    
    let resolvedData: any;
    let deltaToSave: any;
    
    setSelectedProductionData((prev: any) => {
      if (typeof updatedDataOrFn === 'function') {
        resolvedData = updatedDataOrFn(prev);
        // If it's a function, we unfortunately have to assume the result is the full object
        // unless we want to do a deep diff. For now, we'll treat it as the full object.
        deltaToSave = resolvedData;
      } else {
        deltaToSave = updatedDataOrFn;
        resolvedData = { ...prev, ...updatedDataOrFn };
      }
      return resolvedData;
    });
    
    lastLocalUpdateRef.current = Date.now();

    // Firestore Sync
    try {
      if (!deltaToSave) return;
      
      const { id: _, ...dataToSave } = deltaToSave;
      const memoryId = selectedProductionData?.id || (resolvedData as any)?.id;
      
      // DEEP SANITIZATION: Firestore does not support 'undefined' values.
      // JSON.stringify naturally strips undefined values from objects and handles nested structures.
      const cleanData = JSON.parse(JSON.stringify(dataToSave));

      if (!memoryId) {
        // DEMO SANDBOX SHIELD: Do not auto-spawn empty Firestore documents for historical demo templates
        if (promptId === 'p_einstein' || selectedProductionData?.promptId === 'p_einstein') {
          console.log("[ProductionDeckContainer] Demo sandbox session active. Skipping Firestore document creation to preserve user vault isolation.");
          return;
        }

        // If no ID yet, we must save the FULL resolved data to create the document
        const fullData = JSON.parse(JSON.stringify(resolvedData));
        const { id: __, ...cleanFullData } = fullData;
        
        const memoriesRef = collection(db, 'users', user.uid, 'memories');
        const newDoc = await addDoc(memoriesRef, {
          ...cleanFullData,
          createdAt: new Date().toISOString()
        });
        setSelectedProductionData((prev: any) => ({ ...prev, id: newDoc.id }));
        
        // Dynamically update the browser URL to point to the newly created document ID
        // to ensure page refreshes (F5) reload this exact document instead of spawning a new draft.
        // We use window.history.replaceState directly to update the address bar silently
        // and prevent Next.js from unmounting/remounting the active component.
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', `/studio/production/${newDoc.id}`);
        }
        return;
      }

      // Only perform update if there is actually data to save (excluding ID)
      if (Object.keys(cleanData).length > 0) {
        if (memoryId === 'first_flight_rehearsal') {
          await setDoc(doc(db, 'users', user.uid, 'memories', memoryId), {
            ...cleanData,
            isFlightSimulator: true,
            sceneId: 'prologue-flight-simulator',
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } else {
          await updateDoc(doc(db, 'users', user.uid, 'memories', memoryId), cleanData);
        }
      }
    } catch (e) {
      console.error("[ProductionDeckContainer] Auto-save error:", e);
    }
  }, [user, selectedProductionData?.id]);

  // MW-186: Auto-transition draft → pre-release when memory has mastered artifacts
  // This runs in the Container (not ProductionDeck) because user/auth is guaranteed available here
  // and we can write directly to Firestore without going through the handleUpdate prop chain
  const preReleaseTransitionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !selectedProductionData?.id) return;
    if (preReleaseTransitionRef.current === selectedProductionData.id) return; // Already processed

    const data = selectedProductionData;
    const isActVOrMastered = (data.productionStage === 4) || (data.videoUrl && data.isProductionLocked);

    if (isActVOrMastered && data.status === 'draft') {
      preReleaseTransitionRef.current = data.id;
      console.log('[ProductionDeckContainer] MW-186: Auto-transitioning draft → pre-release for:', data.id);
      
      // Direct Firestore write (bypasses handleUpdate which may fail during mount race)
      updateDoc(doc(db, 'users', user.uid, 'memories', data.id), { status: 'pre-release' })
        .then(() => {
          setSelectedProductionData((prev: any) => prev ? { ...prev, status: 'pre-release' } : prev);
          console.log('[ProductionDeckContainer] MW-186: Status updated to pre-release in Firestore');
        })
        .catch((err) => console.error('[ProductionDeckContainer] MW-186: Failed to update status:', err));
    }
  }, [user, selectedProductionData?.id, selectedProductionData?.status, selectedProductionData?.videoUrl, selectedProductionData?.isProductionLocked, selectedProductionData?.productionStage]);


  // MW-447 (#4): Soundstage top-left back arrow & close actions always stay inside the Soundstage
  // workspace by deterministically routing to /studio (never router.back() into /studio/fireside).
  const handleClose = () => {
    router.push('/studio');
  };

  const handleExitTrigger = async () => {
    if (deckRef.current?.handleExit) {
      await deckRef.current.handleExit();
    } else {
      handleClose();
    }
  };

  const toggleLayoutMode = () => {
    const next = layoutMode === 'takeover' ? 'drawer' : 'takeover';
    setLayoutMode(next);
  };

  if (isModal && !isProductionRoute) {
    return null;
  }

  if (showMobileGuard) {
    return (
      <MobilePortalOverlay
        userEmail={user?.email || undefined}
        promptId={promptId}
        memoryTitle={selectedProductionData?.title || undefined}
        onActivateRemoteLens={() => {
          router.push(`${pathname}?room=solo`);
        }}
        onExit={() => {
          router.push('/studio');
        }}
        onLaunchFireside={() => {
          const targetScene = resolveFiresideSceneId(promptId || 'part-1-scene-1');
          router.push(`/studio/fireside?id=${encodeURIComponent(targetScene)}`);
        }}
      />
    );
  }

  if (isNotFound && (!isReady || !selectedProductionData)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-white p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div className="space-y-1.5 max-w-sm">
          <h2 className="text-xl font-headline font-bold text-white italic">Memory Production Not Resolved</h2>
          <p className="text-xs text-white/50 font-mono leading-relaxed">
            Unable to load memory document "{promptId}". It may require host authentication or has been relocated.
          </p>
        </div>
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push('/studio')}
            className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-mono font-black uppercase tracking-widest rounded-xl transition-all cursor-pointer shadow-lg hover:scale-105"
          >
            Return to Studio Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!isReady || !selectedProductionData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-white">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <h2 className="text-2xl font-headline mb-2 text-primary/80 italic">Preparing Stage...</h2>
      </div>
    );
  }

  const containerContent = (
    <div className="flex-1 min-w-0 overflow-hidden h-full flex flex-col">
        {showFoldedFiresideBanner && (
          <div
            data-testid="folded-fireside-switch-banner"
            className="w-full bg-amber-950/90 border-b border-amber-500/40 px-3 py-2 flex items-center justify-between gap-2 text-xs z-50 shrink-0"
          >
            <span className="text-amber-200 font-medium truncate">
              Folded screen detected — switch to Fireside Studio?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="folded-switch-to-fireside-btn"
                onClick={() => switchToSurface('fireside', promptId)}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] whitespace-nowrap cursor-pointer"
              >
                Fireside →
              </button>
              <button
                type="button"
                aria-label="Dismiss folded Fireside switch banner"
                onClick={() => setFoldSwitchBannerDismissed(true)}
                className="p-1 rounded-md text-amber-300/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        <ProductionDeck 
          ref={deckRef}
          memoryData={selectedProductionData} 
          onUpdate={handleUpdateProduction} 
          layoutMode={layoutMode}
          onToggleLayout={toggleLayoutMode}
          onClose={handleClose}
        />
      </div>
  );

  if (isModal) {
    if (!isProductionRoute) return null;
    
    return (
      <>
        {/* Backdrop */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[30]"
        />
        
        {/* The Deck Modal */}
        <motion.div
          initial={layoutMode === 'takeover' ? { opacity: 0, scale: 0.95 } : { x: '100%' }}
          animate={layoutMode === 'takeover' ? { opacity: 1, scale: 1 } : { x: 0 }}
          exit={layoutMode === 'takeover' ? { opacity: 0, scale: 0.95 } : { x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className={cn(
            "fixed z-[40] bg-slate-950 border-white/10 shadow-2xl overflow-hidden flex flex-col transition-all duration-500",
            layoutMode === 'takeover' 
              ? "inset-0 h-[100dvh] max-h-[100dvh] border-t shadow-[0_0_50px_rgba(0,0,0,0.5)]" 
              : "top-0 right-0 bottom-0 w-full md:w-[75%] h-[100dvh] max-h-[100dvh] border-l"
          )}
        >
          {containerContent}
        </motion.div>
      </>
    );
  }

  return (
    <div className="w-full h-[100dvh] max-h-[100dvh] overflow-hidden bg-slate-950 flex flex-col">
      {containerContent}
    </div>
  );
}

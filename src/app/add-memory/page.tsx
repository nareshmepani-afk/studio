'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ProductionDeck from '@/components/studio/ProductionDeck';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, collection, addDoc } from 'firebase/firestore';
import { useAuth } from '@/hooks/useAuth';
import { mockPrompts } from '@/lib/mockData';
import { storyScripts } from '@/lib/storyScripts';
import { AuthenticatedPageWrapper } from '@/components/layout/AuthenticatedPageWrapper';
import { StudioProvider } from '@/hooks/studio/useStudioState';

/**
 * Deeply strips `undefined` fields before writing to Firebase Client SDK
 * (`addDoc` / `updateDoc` reject `undefined` values with FirebaseError).
 */
export function sanitizeFirestoreMemoryPayload<T extends Record<string, any>>(payload: T): Record<string, any> {
  return JSON.parse(JSON.stringify(payload));
}

export function buildInitialAddMemoryDraft(params: {
  promptId?: string | null;
  isCustom?: boolean;
  groupId?: string | null;
}): Record<string, any> {
  const cleanPromptId = params.promptId?.trim() || null;
  const cleanGroupId = params.groupId?.trim() || undefined;

  if (cleanPromptId && cleanPromptId !== 'custom') {
    const template = mockPrompts.find((p) => p.id === cleanPromptId);
    const script = storyScripts[cleanPromptId] || '';
    const formattedProse = script ? `<p>${script.split('\n').join('</p><p>')}</p>` : '';

    return {
      promptId: cleanPromptId,
      ...(cleanGroupId ? { groupId: cleanGroupId } : {}),
      title: template?.text?.en || (template as any)?.title || '',
      description: template?.description || '',
      status: 'draft',
      editingAuthority: 'desktop_locked',
      prose: formattedProse,
      sensoryConfig: template?.sensoryPrompts || [],
    };
  }

  return {
    promptId: params.isCustom || cleanPromptId === 'custom' ? 'custom' : 'custom',
    ...(params.isCustom || cleanPromptId === 'custom' ? { isCustom: true } : {}),
    ...(cleanGroupId ? { groupId: cleanGroupId } : {}),
    title: '',
    description: '',
    location: '',
    country: '',
    dateComponents: { day: 'none', month: 'none', year: 'none' },
    prose: '',
    sensoryConfig: [],
    status: 'draft',
    editingAuthority: 'desktop_locked',
  };
}

function ProductionDeckConnector() {
  const searchParams = useSearchParams();
  const editMemoryId = searchParams.get('editMemoryId');
  const promptIdParam = searchParams.get('promptId');
  const isCustomParam = searchParams.get('custom') === 'true';
  const groupIdParam = searchParams.get('groupId');
  const { user, loading: authLoading } = useAuth();

  const [memoryData, setMemoryData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [, setActiveMemoryId] = useState<string | null>(editMemoryId);
  const [layoutMode, setLayoutMode] = useState<'takeover' | 'drawer'>('takeover');

  // Synchronous refs prevent stale-closure field drops and duplicate orphan docs during rapid autosaves
  const memoryDataRef = useRef<any>(null);
  const activeMemoryIdRef = useRef<string | null>(editMemoryId);
  const creatingDocPromiseRef = useRef<Promise<string> | null>(null);

  const commitLocalMemoryData = useCallback((next: any) => {
    memoryDataRef.current = next;
    setMemoryData(next);
  }, []);

  const onToggleLayout = () => {
    setLayoutMode((prev) => (prev === 'takeover' ? 'drawer' : 'takeover'));
  };

  useEffect(() => {
    if (authLoading) return;

    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const currentEditId = editMemoryId || activeMemoryIdRef.current;

    if (currentEditId) {
      // If we already created and populated this exact doc in the current session, don't clobber local edits
      if (memoryDataRef.current?.id === currentEditId) {
        setLoading(false);
        return;
      }

      const fetchMemory = async () => {
        try {
          const docRef = doc(db, 'users', user.uid, 'memories', currentEditId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const retrieved = docSnap.data();

            const pid = retrieved.promptId;
            const template = pid ? mockPrompts.find((p) => p.id === pid) : null;
            const script = pid ? storyScripts[pid] : '';
            const formattedProse = script ? `<p>${script.split('\n').join('</p><p>')}</p>` : '';

            let loadedProse = retrieved.prose || retrieved.content || '';
            if (!loadedProse || loadedProse === '<p></p>' || loadedProse === '<p><br></p>' || loadedProse.trim() === '') {
              loadedProse = formattedProse;
            }

            const hydrated = {
              id: docSnap.id,
              ...retrieved,
              ...(groupIdParam && !retrieved.groupId ? { groupId: groupIdParam } : {}),
              title: retrieved.title || template?.text?.en || (template as any)?.title || '',
              description: retrieved.description || template?.description || '',
              status: retrieved.status || 'draft',
              editingAuthority: retrieved.editingAuthority || 'desktop_locked',
              prose: loadedProse,
              sensoryConfig: retrieved.sensoryConfig || template?.sensoryPrompts || [],
            };

            activeMemoryIdRef.current = docSnap.id;
            setActiveMemoryId(docSnap.id);
            commitLocalMemoryData(hydrated);
          } else {
            console.error('Memory not found!');
          }
        } catch (error) {
          console.error('Error fetching memory:', error);
        } finally {
          setLoading(false);
        }
      };

      fetchMemory();
    } else {
      const initialDraft = buildInitialAddMemoryDraft({
        promptId: promptIdParam,
        isCustom: isCustomParam,
        groupId: groupIdParam,
      });
      commitLocalMemoryData(initialDraft);
      setLoading(false);
    }
  }, [authLoading, user?.uid, editMemoryId, promptIdParam, isCustomParam, groupIdParam, commitLocalMemoryData]);

  const handleUpdate = useCallback(
    async (updatedDataOrFn: any) => {
      const prevData = memoryDataRef.current || {};
      const incomingDelta =
        typeof updatedDataOrFn === 'function' ? updatedDataOrFn(prevData) : updatedDataOrFn || {};

      const resolvedPromptId =
        incomingDelta.promptId ||
        prevData.promptId ||
        promptIdParam ||
        (isCustomParam ? 'custom' : 'custom');
      const resolvedGroupId = incomingDelta.groupId || prevData.groupId || groupIdParam || undefined;
      const resolvedIsCustom =
        incomingDelta.isCustom ?? prevData.isCustom ?? (isCustomParam || resolvedPromptId === 'custom');

      const mergedData = {
        ...prevData,
        ...incomingDelta,
        ...(activeMemoryIdRef.current ? { id: activeMemoryIdRef.current } : {}),
        promptId: resolvedPromptId,
        ...(resolvedIsCustom ? { isCustom: true } : {}),
        ...(resolvedGroupId ? { groupId: resolvedGroupId } : {}),
        editingAuthority: incomingDelta.editingAuthority || prevData.editingAuthority || 'desktop_locked',
      };

      commitLocalMemoryData(mergedData);

      if (!user?.uid) return;

      try {
        // Wait if an initial document creation is already in flight so concurrent mount/autosave calls reuse one doc
        if (!activeMemoryIdRef.current && creatingDocPromiseRef.current) {
          await creatingDocPromiseRef.current;
        }

        const existingId = activeMemoryIdRef.current;
        const latestSnapshot = memoryDataRef.current || mergedData;
        const { id: _omitId, ...rawPayload } = latestSnapshot;
        const cleanData = sanitizeFirestoreMemoryPayload(rawPayload);

        if (existingId) {
          if (Object.keys(cleanData).length > 0) {
            const docRef = doc(db, 'users', user.uid, 'memories', existingId);
            await updateDoc(docRef, cleanData);
          }
          return;
        }

        const memoriesRef = collection(db, 'users', user.uid, 'memories');
        const nowIso = new Date().toISOString();
        const createPromise = addDoc(memoriesRef, {
          ...cleanData,
          promptId: resolvedPromptId,
          createdAt: cleanData.createdAt || nowIso,
          sortOrder: cleanData.sortOrder ?? Date.now(),
        }).then((newDoc) => {
          activeMemoryIdRef.current = newDoc.id;
          setActiveMemoryId(newDoc.id);
          commitLocalMemoryData({
            ...(memoryDataRef.current || mergedData),
            id: newDoc.id,
          });

          if (typeof window !== 'undefined') {
            try {
              const url = new URL(window.location.href);
              url.searchParams.set('editMemoryId', newDoc.id);
              window.history.replaceState(null, '', `${url.pathname}?${url.searchParams.toString()}`);
            } catch {}
          }

          return newDoc.id;
        });

        creatingDocPromiseRef.current = createPromise;
        try {
          await createPromise;
        } finally {
          creatingDocPromiseRef.current = null;
        }
      } catch (error) {
        console.error('Error auto-saving memory:', error);
      }
    },
    [user?.uid, promptIdParam, isCustomParam, groupIdParam, commitLocalMemoryData]
  );

  if (authLoading || loading) {
    return <div className="p-8 text-white font-mono opacity-60 animate-pulse">Initialising Cinematic Personas...</div>;
  }
  if (!user) {
    return <div className="p-8 text-rose-400 font-mono">Authentication required to view this memory.</div>;
  }
  if (!memoryData) {
    return <div className="p-8 text-amber-400 font-mono">Memory could not be loaded.</div>;
  }

  return (
    <ProductionDeck
      memoryData={memoryData}
      onUpdate={handleUpdate}
      layoutMode={layoutMode}
      onToggleLayout={onToggleLayout}
    />
  );
}

export default function AddMemoryPage() {
  return (
    <AuthenticatedPageWrapper>
      <StudioProvider>
        <div className="w-full min-h-[calc(100vh-64px)] flex flex-col">
          <Suspense fallback={<div className="p-8 text-white font-mono opacity-60">Wiring Engine...</div>}>
            <ProductionDeckConnector />
          </Suspense>
        </div>
      </StudioProvider>
    </AuthenticatedPageWrapper>
  );
}

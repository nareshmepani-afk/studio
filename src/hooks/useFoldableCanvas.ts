import { useState, useEffect } from 'react';

/**
 * 📱 Smart Viewport & Foldable Device Detection Hook
 *
 * Canonical Standard established in ProductionDeckContainer.tsx (MW-84 / commit a97fde96):
 * - Standard portrait phones have narrow aspect ratios (< 0.85) and width < 768px.
 * - Landscape phones have width < 1024px and height < 500px.
 * - Unfolded foldables (e.g., Samsung Galaxy Z Fold, Pixel Fold) have width >= 600px,
 *   height >= 500px, and near-square or landscape aspect ratios (>= 0.85).
 * - Standard tablets (iPads) and desktops have width >= 768px (and height >= 500px).
 *
 * Listens to both 'resize' and 'orientationchange' events for immediate response
 * when a user folds or unfolds their device.
 */
export interface FoldableCanvasState {
  width: number;
  height: number;
  aspectRatio: number;
  isFoldableOrTabletCanvas: boolean;
  isLargeScreen: boolean;
}

// INVARIANT (MW-475): Guard foldable/large-screen detection with height >= 500px so rotated landscape phones (e.g. 844x390) never false-trigger unfolded tablet/Soundstage routing.
export function evaluateFoldableCanvas(width: number, height: number): FoldableCanvasState {
  const safeHeight = height || 1;
  const aspectRatio = width / safeHeight;
  const isLandscapePhone = width > 0 && width < 1024 && height > 0 && height < 500;
  const isFoldableOrTabletCanvas =
    !isLandscapePhone && width >= 600 && height >= 500 && aspectRatio >= 0.85;
  const isLargeScreen = !isLandscapePhone && (width >= 768 || isFoldableOrTabletCanvas);

  return {
    width,
    height,
    aspectRatio,
    isFoldableOrTabletCanvas,
    isLargeScreen,
  };
}

/**
 * Compact zero-PII viewport diagnostic string for Report Studio Issue telemetry
 * (e.g. "673x748 @2.63x | touch | unfolded-foldable").
 */
export function formatViewportTelemetry(): string {
  if (typeof window === 'undefined') return 'ssr';
  const w = Math.round(window.innerWidth || 0);
  const h = Math.round(window.innerHeight || 0);
  const dpr = Number((window.devicePixelRatio || 1).toFixed(2));
  let isPureTouch = false;
  try {
    const isCoarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const hasFine = window.matchMedia?.('(any-pointer: fine)')?.matches ?? false;
    isPureTouch = isCoarse && !hasFine;
  } catch {}
  const state = evaluateFoldableCanvas(w, h);
  const pointerLabel = isPureTouch ? 'touch' : 'fine-pointer';
  const postureLabel = state.isFoldableOrTabletCanvas
    ? w < 1024
      ? 'unfolded-foldable'
      : 'desktop/tablet'
    : w > 0 && w < 1024 && h > 0 && h < 500
    ? 'landscape-phone'
    : w > 0 && w < 600
    ? 'folded/phone'
    : w >= 1024
    ? 'desktop/tablet'
    : 'standard';
  return `${w}x${h} @${dpr}x | ${pointerLabel} | ${postureLabel}`;
}

export function useFoldableCanvas(): FoldableCanvasState {
  const [canvasState, setCanvasState] = useState<FoldableCanvasState>({
    width: 0,
    height: 0,
    aspectRatio: 0,
    isFoldableOrTabletCanvas: false,
    isLargeScreen: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const evaluate = () => {
      setCanvasState(evaluateFoldableCanvas(window.innerWidth, window.innerHeight));
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);

    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, []);

  return canvasState;
}

export default useFoldableCanvas;

import React, { useRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  NarrativeScriptInput,
  type NarrativeScriptInputRef,
} from '@/components/studio/shared/NarrativeScriptInput';

describe('SPEC-MW-134: NarrativeScriptInput Dual-Layer & Scribe Suite', () => {
  describe('1. Dual-Layer Zero-Drift Geometry & Extension Shields', () => {
    it('renders dual-layer CSS grid overlay with transparent interactive textarea atop highlight layer', () => {
      const handleChange = vi.fn();
      render(
        <NarrativeScriptInput
          value="Looking back, the ringing temple bells echoed across the misty courtyard."
          onChange={handleChange}
          typography="serif"
          placeholder="Type your story here..."
          dataTestId="test-narrative-editor"
        />
      );

      const textarea = screen.getByTestId('test-narrative-editor') as HTMLTextAreaElement;
      expect(textarea).toBeInTheDocument();
      expect(textarea.value).toContain('ringing temple bells');

      // Assert underlying highlight layer is mounted with aria-hidden
      const highlightLayer = screen.getByTestId('narrative-script-input-highlight-layer');
      expect(highlightLayer).toBeInTheDocument();
      expect(highlightLayer).toHaveAttribute('aria-hidden', 'true');

      // Assert extension shields
      expect(textarea).toHaveAttribute('data-enable-grammarly', 'false');
      expect(textarea).toHaveAttribute('data-gramm', 'false');
      expect(textarea).toHaveAttribute('spellcheck', 'true');
    });

    it('does not duplicate placeholder in highlight layer when value is empty', () => {
      render(
        <NarrativeScriptInput
          value=""
          onChange={() => {}}
          placeholder="Type your story here..."
          dataTestId="test-empty-editor"
        />
      );

      const textarea = screen.getByTestId('test-empty-editor') as HTMLTextAreaElement;
      expect(textarea.placeholder).toBe('Type your story here...');

      // Invariant: highlight layer MUST NOT render the placeholder to prevent doubled-up text bug
      const highlightLayer = screen.getByTestId('narrative-script-input-highlight-layer');
      expect(highlightLayer.textContent).toBe('');
    });

    it('detects sensory anchors and applies Rule 48 chromatic token underlines', () => {
      render(
        <NarrativeScriptInput
          value="The sound of ringing bells, the emerald green dawn, and the aroma of morning chai."
          onChange={() => {}}
          typography="serif"
          dataTestId="test-chroma-editor"
        />
      );

      const highlightLayer = screen.getByTestId('narrative-script-input-highlight-layer');

      // Soundscape anchor has sky blue styling
      const soundscapeSpan = highlightLayer.querySelector('[data-anchor-modality="soundscape"]');
      expect(soundscapeSpan).toBeInTheDocument();
      expect(soundscapeSpan?.className).toContain('border-sky-400');

      // Visual anchor has emerald styling
      const visualSpan = highlightLayer.querySelector('[data-anchor-modality="visual"]');
      expect(visualSpan).toBeInTheDocument();
      expect(visualSpan?.className).toContain('border-emerald-400');

      // Aroma anchor has amber styling
      const aromaSpan = highlightLayer.querySelector('[data-anchor-modality="aroma"]');
      expect(aromaSpan).toBeInTheDocument();
      expect(aromaSpan?.className).toContain('border-amber-400');
    });
  });

  describe('2. Imperative Ref Contract', () => {
    it('exposes pulseAndSelectWord selecting textarea caret range', () => {
      const TestHarness = () => {
        const editorRef = useRef<NarrativeScriptInputRef | null>(null);
        return (
          <div>
            <NarrativeScriptInput
              ref={editorRef}
              value="The ringing of temple bells resonated deeply."
              onChange={() => {}}
              dataTestId="harness-textarea"
            />
            <button
              type="button"
              data-testid="trigger-pulse-btn"
              onClick={() => editorRef.current?.pulseAndSelectWord('ringing', 'soundscape')}
            >
              Pulse Ringing
            </button>
          </div>
        );
      };

      render(<TestHarness />);
      const textarea = screen.getByTestId('harness-textarea') as HTMLTextAreaElement;
      const pulseBtn = screen.getByTestId('trigger-pulse-btn');

      fireEvent.click(pulseBtn);

      expect(textarea.selectionStart).toBe(4); // Index of "ringing"
      expect(textarea.selectionEnd).toBe(11);
    });

    it('inserts cadence markers at cursor position via insertCadenceMarker', () => {
      let currentValue = 'Looking back forty years ago I remember.';
      const TestHarness = () => {
        const editorRef = useRef<NarrativeScriptInputRef | null>(null);
        return (
          <div>
            <NarrativeScriptInput
              ref={editorRef}
              value={currentValue}
              onChange={(val) => {
                currentValue = val;
              }}
              dataTestId="cadence-textarea"
            />
            <button
              type="button"
              data-testid="insert-marker-btn"
              onClick={() => editorRef.current?.insertCadenceMarker('//')}
            >
              Insert Breath
            </button>
          </div>
        );
      };

      render(<TestHarness />);
      const insertBtn = screen.getByTestId('insert-marker-btn');

      fireEvent.click(insertBtn);

      expect(currentValue).toContain('//');
    });
  });

  describe('3. Scribe Margin Integration', () => {
    it('renders Scribe Margin dock displaying 120 WPM spoken pacing and orthography notes', () => {
      const handleChange = vi.fn();
      render(
        <NarrativeScriptInput
          value="The color was vibrant and theater was magnificent."
          onChange={handleChange}
          showScribesMargin={true}
          marginVariant="dock"
        />
      );

      // Verify Scribe Margin is mounted
      const margin = screen.getByTestId('scribes-margin');
      expect(margin).toBeInTheDocument();

      // Verify Spoken Duration HUD
      const durationBadge = screen.getByTestId('scribes-margin-spoken-duration');
      expect(durationBadge).toBeInTheDocument();
      expect(durationBadge.textContent).toContain('⏱️ ~');

      // Verify Orthography note for "color" -> "colour"
      expect(screen.getByText(/UK English standard: use "colour"/)).toBeInTheDocument();
    });

    it('renders mobile drawer toggle pill with open/close affordance when marginVariant is drawer', () => {
      render(
        <NarrativeScriptInput
          value="The color was vibrant."
          onChange={() => {}}
          marginVariant="drawer"
          showScribesMargin={false}
        />
      );

      const toggleBtn = screen.getByTestId('toggle-scribes-margin-btn');
      expect(toggleBtn).toBeInTheDocument();
      expect(toggleBtn.textContent).toContain('✨ 1 Scribe Note');
      expect(toggleBtn.textContent).toContain('▼ Open Margin');

      // Click to open drawer
      fireEvent.click(toggleBtn);
      expect(toggleBtn.textContent).toContain('▲ Close');
      expect(screen.getByTestId('scribes-margin')).toBeInTheDocument();
      // Ensure drawer maintains clean vertical column layout and does not split side-by-side
      expect(toggleBtn.closest('div.w-full.flex')?.className).not.toContain('lg:flex-row');
    });

    it('renders Scribe Clean with open affordance for diaspora heritage terms and reveals Voice Protected', () => {
      render(
        <NarrativeScriptInput
          value="We lit the diya at the mandir and shared masala chai with warm roti and samosas."
          onChange={() => {}}
          marginVariant="drawer"
          showScribesMargin={false}
        />
      );

      const toggleBtn = screen.getByTestId('toggle-scribes-margin-btn');
      expect(toggleBtn).toBeInTheDocument();
      expect(toggleBtn.textContent).toContain('✨ Scribe Clean');
      expect(toggleBtn.textContent).toContain('▼ Open Margin');

      // Open drawer to inspect Scribe Notes (0) and Voice Protected
      fireEvent.click(toggleBtn);
      expect(screen.getByTestId('scribes-margin')).toBeInTheDocument();
      expect(screen.getByText(/Voice Protected/)).toBeInTheDocument();
      expect(screen.getByText(/Your narrative is clean, breathable, and aligned with UK English standards/)).toBeInTheDocument();
    });

    it('SPEC-MW-178: splits flagged long sentence in-place via [+ Add Breath (/)] at unpunctuated hinge, renders Live Teleprompter Preview (spellCheck=false) & Voice Shield badges, and provides ↺ Clear undo', () => {
      let scriptValue =
        'Under the soft golden lamplight, three generations gathered together around the table to turn the delicate pages of the family journal, passing forward our favourite traditions and hard-won memories. We lit the diya at the mandir and shared masala chai with warm roti and samosas.';

      const TestHarness = () => {
        const [val, setVal] = React.useState(scriptValue);
        return (
          <NarrativeScriptInput
            value={val}
            onChange={(newVal) => {
              setVal(newVal);
              scriptValue = newVal;
            }}
            marginVariant="dock"
            showScribesMargin={true}
          />
        );
      };

      const { rerender } = render(<TestHarness />);

      // Verify Live Teleprompter Preview renders with spellCheck={false}, elder font size parity (text-lg), and cadence beacons
      const previewEl = screen.getByTestId('scribes-margin-teleprompter-preview');
      expect(previewEl).toBeInTheDocument();
      expect(previewEl).toHaveAttribute('spellcheck', 'false');
      expect(previewEl.className).toContain('text-lg');
      expect(previewEl.className).toContain('font-serif');
      expect(previewEl.className).toContain('leading-relaxed');
      expect(previewEl.className).toContain('max-h-64');
      expect(previewEl.innerHTML).toContain('data-slash-cue="single"');
      expect(previewEl.innerHTML).toContain('data-slash-cue="double"');

      // Verify Diaspora & UK Voice Shield badges surface heritage + UK terms
      const shieldEl = screen.getByTestId('scribes-margin-voice-shield-badges');
      expect(shieldEl).toBeInTheDocument();
      expect(shieldEl.textContent).toContain('diya');
      expect(shieldEl.textContent).toContain('mandir');
      expect(shieldEl.textContent).toContain('masala chai');
      expect(shieldEl.textContent).toContain('roti');
      expect(shieldEl.textContent).toContain('samosas');
      expect(shieldEl.textContent).toContain('favourite');

      // Find the BREATH RUN suggestion card & Emerald [+ Add Breath (/)] button
      expect(screen.getByText(/Long breath run/)).toBeInTheDocument();
      const addBreathBtn = screen.getByText('+ Add Breath (/)');
      expect(addBreathBtn).toBeInTheDocument();

      // Click + Add Breath (/)
      fireEvent.click(addBreathBtn);
      rerender(<TestHarness />);

      // Assert that scriptValue was split in-place at the unpunctuated midpoint hinge while keeping commas untouched
      expect(scriptValue).toContain('around the table / to turn');
      expect(scriptValue).toContain('lamplight, three');
      expect(scriptValue).toContain('family journal, passing forward');

      // Assert the ↺ Clear button appears now that breathPauseCount > 0
      const clearBtn = screen.getByTestId('scribes-margin-clear-pauses');
      expect(clearBtn).toBeInTheDocument();

      // Click ↺ Clear to undo
      fireEvent.click(clearBtn);
      rerender(<TestHarness />);

      // Assert markers are cleared and original commas + words are intact
      expect(scriptValue).not.toContain(' / ');
      expect(scriptValue).toContain('around the table to turn');
      expect(scriptValue).toContain('family journal, passing forward');
    });

    it('MW-444: keeps mobile touch scrolling unblocked (overscrollBehavior=auto, touchAction=pan-y, overflow=clip, zero overscroll-contain or overflow-hidden traps)', async () => {
      const { SensoryScriptEditor } = await import('@/components/studio/shared/SensoryScriptEditor');
      render(
        <div>
          <NarrativeScriptInput
            value="To carry a family forward into unfamiliar soil requires steadfast resolve."
            onChange={() => {}}
            dataTestId="mw444-narrative-textarea"
          />
          <SensoryScriptEditor
            value="Long before my own clear recollections began, my father journeyed ahead."
            onChange={() => {}}
            dataTestId="mw444-sensory-textarea"
          />
        </div>
      );

      const narrativeTextarea = screen.getByTestId('mw444-narrative-textarea') as HTMLTextAreaElement;
      const narrativeContainer = screen.getByTestId('narrative-script-input-container') as HTMLElement;
      const narrativeHighlight = screen.getByTestId('narrative-script-input-highlight-layer') as HTMLElement;

      expect(narrativeTextarea.style.overscrollBehavior).toBe('auto');
      expect(narrativeTextarea.style.touchAction).toBe('pan-y');
      expect(narrativeTextarea.style.overflow).toBe('clip');
      expect(narrativeTextarea.className).toContain('select-text');
      expect(narrativeTextarea.className).not.toContain('overflow-y-auto');
      expect(narrativeContainer.style.overflow).toBe('clip');
      expect(narrativeContainer.className).not.toContain('overflow-hidden');
      expect(narrativeHighlight.style.overflow).toBe('clip');

      const sensoryTextarea = screen.getByTestId('mw444-sensory-textarea') as HTMLTextAreaElement;
      const sensoryContainer = screen.getByTestId('sensory-script-editor-container') as HTMLElement;
      expect(sensoryTextarea.style.overscrollBehavior).toBe('auto');
      expect(sensoryTextarea.style.touchAction).toBe('pan-y');
      expect(sensoryTextarea.style.overflow).toBe('clip');
      expect(sensoryContainer.style.overflow).toBe('clip');
    });
  });
});

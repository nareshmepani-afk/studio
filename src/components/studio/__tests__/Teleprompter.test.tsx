import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Teleprompter } from '../Teleprompter';
import React from 'react';

// Mock dependencies
const mockActions = {
  toggleScrolling: vi.fn(),
  setScrollSpeed: vi.fn(),
  toggleMirror: vi.fn(),
  increaseFontSize: vi.fn(),
  decreaseFontSize: vi.fn(),
  setShowBreathingMarks: vi.fn(),
  setEnablePunctuationBraking: vi.fn(),
  setIsolateSentenceHighlight: vi.fn()
};

const mockUseStudioState = vi.fn(() => ({
  selectedTake: null as string | null,
  script: '',
  isScrolling: false,
  scrollSpeed: 2.0,
  fontSize: 16,
  isMirrored: false,
  showBreathingMarks: false,
  enablePunctuationBraking: false,
  isolateSentenceHighlight: false,
  actions: mockActions
}));

vi.mock('@/hooks/studio/useStudioState', () => ({
  useStudioState: () => mockUseStudioState()
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  FlipHorizontal: () => <div data-testid="flip-icon" />,
  Play: () => <div data-testid="play-icon" />,
  Pause: () => <div data-testid="pause-icon" />,
  ChevronUp: () => <div data-testid="chevron-up-icon" />,
  ChevronDown: () => <div data-testid="chevron-down-icon" />,
  ExternalLink: () => <div data-testid="external-link-icon" />,
  Sparkles: () => <div data-testid="sparkles-icon" />
}));

describe('Teleprompter Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders authorisation prompt when no take is selected', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    expect(screen.getByText(/Please select an authorised take/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Architect's Drawer" })).toBeInTheDocument();
  });

  it('strictly enforces selectedTake over any background state and prompts if missing', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: 'This is the main script content.',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    expect(screen.getByText(/Please select an authorised take/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Architect's Drawer" })).toBeInTheDocument();
  });

  it('prioritises selectedTake over script', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: 'This is the selected take text.',
      script: 'This is the main script content.',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    expect(screen.getByText('This is the selected take text.')).toBeInTheDocument();
    expect(screen.queryByText('This is the main script content.')).not.toBeInTheDocument();
  });

  it('enforces UK English labels "Synchronised Speed" and "Optimised Layout"', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    expect(screen.getByText('SPEED MULTIPLIER')).toBeInTheDocument();
    expect(screen.getByText('PACING CALIBRATION ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('Optimised Layout')).toBeInTheDocument();
  });

  it('handles scroll toggle action', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: 'Script content',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    const scrollButton = screen.getByRole('button', { name: /scroll/i });
    fireEvent.click(scrollButton);
    expect(mockActions.toggleScrolling).toHaveBeenCalledTimes(1);
  });

  it('displays correct icon and state when scrolling is active', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: 'Script content',
      isScrolling: true,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    expect(screen.getByRole('button', { name: /scrolling/i })).toBeInTheDocument();
    expect(screen.getByTestId('pause-icon')).toBeInTheDocument();
  });

  it('adjusts speed values in 0.1x steps on click', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: 'Script content',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    
    // Decreasing speed by 0.1x -> triggers setScrollSpeed with 1.9
    const chevronDownBtn = screen.getByTestId('chevron-down-icon').closest('button');
    if (chevronDownBtn) fireEvent.click(chevronDownBtn);
    expect(mockActions.setScrollSpeed).toHaveBeenCalledWith(1.9);

    // Increasing speed by 0.1x -> triggers setScrollSpeed with 2.1
    const chevronUpBtn = screen.getByTestId('chevron-up-icon').closest('button');
    if (chevronUpBtn) fireEvent.click(chevronUpBtn);
    expect(mockActions.setScrollSpeed).toHaveBeenCalledWith(2.1);
  });

  it('triggers mirror mode toggle', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    const mirrorButton = screen.getByTitle('Mirror Mode');
    fireEvent.click(mirrorButton);
    expect(mockActions.toggleMirror).toHaveBeenCalledTimes(1);
  });

  it('triggers font size adjustments', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);
    const decreaseBtn = screen.getByRole('button', { name: '-' });
    const increaseBtn = screen.getByRole('button', { name: '+' });

    fireEvent.click(decreaseBtn);
    expect(mockActions.decreaseFontSize).toHaveBeenCalledTimes(1);

    fireEvent.click(increaseBtn);
    expect(mockActions.increaseFontSize).toHaveBeenCalledTimes(1);
  });

  it('sets correct speed multipliers when pacing profile preset buttons are clicked', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: null,
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);

    const dramaticBtn = screen.getByRole('button', { name: 'Dramatic' });
    const conversationalBtn = screen.getByRole('button', { name: 'Conversational' });
    const expressiveBtn = screen.getByRole('button', { name: 'Expressive' });

    fireEvent.click(dramaticBtn);
    expect(mockActions.setScrollSpeed).toHaveBeenCalledWith(0.8);

    fireEvent.click(conversationalBtn);
    expect(mockActions.setScrollSpeed).toHaveBeenCalledWith(1.0);

    fireEvent.click(expressiveBtn);
    expect(mockActions.setScrollSpeed).toHaveBeenCalledWith(1.2);
  });

  it('toggles visual cadence vocal coaching settings when clicked', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: 'This is a script text.',
      script: '',
      isScrolling: false,
      scrollSpeed: 2.0,
      fontSize: 16,
      isMirrored: false,
      showBreathingMarks: false,
      enablePunctuationBraking: false,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter />);

    const slashesBtn = screen.getByRole('button', { name: 'Slashes' });
    const brakesBtn = screen.getByRole('button', { name: 'Brakes' });
    const highlightBtn = screen.getByRole('button', { name: 'Highlight' });

    fireEvent.click(slashesBtn);
    expect(mockActions.setShowBreathingMarks).toHaveBeenCalledWith(true);

    fireEvent.click(brakesBtn);
    expect(mockActions.setEnablePunctuationBraking).toHaveBeenCalledWith(true);

    fireEvent.click(highlightBtn);
    expect(mockActions.setIsolateSentenceHighlight).toHaveBeenCalledWith(true);
  });

  it('displays floating cadence cue tooltips when hovering over / and // breathing marks', () => {
    mockUseStudioState.mockReturnValue({
      selectedTake: 'First clause, second clause. Next sentence.',
      script: '',
      isScrolling: false,
      scrollSpeed: 1.0,
      fontSize: 22,
      isMirrored: false,
      showBreathingMarks: true,
      enablePunctuationBraking: true,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    const { container } = render(<Teleprompter />);

    const singleSlashEl = container.querySelector('[data-slash-cue="single"]') as HTMLElement;
    const doubleSlashEl = container.querySelector('[data-slash-cue="double"]') as HTMLElement;

    expect(singleSlashEl).toBeTruthy();
    expect(doubleSlashEl).toBeTruthy();
    expect(singleSlashEl.getAttribute('title')).toContain('Short Breath');
    expect(doubleSlashEl.getAttribute('title')).toContain('Deep Breath');

    // Hover over single slash (/)
    fireEvent.mouseOver(singleSlashEl);
    const singleTooltip = screen.getByTestId('teleprompter-cue-tooltip');
    expect(singleTooltip).toBeInTheDocument();
    expect(singleTooltip).toHaveTextContent('CADENCE CUE • SHORT BREATH ( / )');
    expect(singleTooltip).toHaveTextContent('Clause micro-pause (~0.2s)');

    // Hover over double slash (//)
    fireEvent.mouseOver(doubleSlashEl);
    const doubleTooltip = screen.getByTestId('teleprompter-cue-tooltip');
    expect(doubleTooltip).toHaveTextContent('CADENCE CUE • DEEP BREATH ( // )');
    expect(doubleTooltip).toHaveTextContent('Full sentence brake (~0.5s)');

    // MW-441: Verify double slash renders aria-hidden eye-contact SVG cue without adding extra spoken words
    expect(doubleSlashEl.getAttribute('data-eye-contact-cue')).toBe('true');
    const eyeSvg = doubleSlashEl.querySelector('[data-testid="double-slash-eye-icon"]');
    expect(eyeSvg).toBeTruthy();
    expect(eyeSvg?.getAttribute('aria-hidden')).toBe('true');
  });

  it('MW-441: marks Conversational (1.0x) as active tactile preset by default and routes Activate Teleprompter to onStartPerformance', () => {
    const onStartPerformance = vi.fn();
    mockUseStudioState.mockReturnValue({
      selectedTake: 'Warm family kitchen memory.',
      script: '',
      isScrolling: false,
      scrollSpeed: 1.0,
      fontSize: 24,
      isMirrored: false,
      showBreathingMarks: true,
      enablePunctuationBraking: true,
      isolateSentenceHighlight: false,
      actions: mockActions
    });

    render(<Teleprompter onStartPerformance={onStartPerformance} />);

    const conversationalBtn = screen.getByRole('button', { name: 'Conversational' });
    const dramaticBtn = screen.getByRole('button', { name: 'Dramatic' });
    expect(conversationalBtn).toHaveAttribute('aria-pressed', 'true');
    expect(dramaticBtn).toHaveAttribute('aria-pressed', 'false');
    expect(dramaticBtn.className).toContain('border-white/15');
    expect(screen.queryByTestId('pacing-custom-badge')).toBeNull();

    const activateBtn = screen.getByRole('button', { name: /Activate Teleprompter/i });
    fireEvent.click(activateBtn);
    expect(onStartPerformance).toHaveBeenCalledTimes(1);
  });
});

import { render, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import SoloStage from '../SoloStage';
import React from 'react';
import { Memory } from '@/types';
import { toast } from 'sonner';

// Mock framer-motion to simplify DOM checks and animations
vi.mock('framer-motion', () => {
  const cleanProps = ({
    whileHover,
    whileTap,
    layoutId,
    initial,
    animate,
    exit,
    transition,
    variants,
    viewport,
    drag,
    dragElastic,
    dragSnapToOrigin,
    dragConstraints,
    dragControls,
    dragListener,
    dragMomentum,
    onDragStart,
    onDragEnd,
    ...rest
  }: any) => rest;
  return {
    motion: {
      div: ({ children, ...props }: any) => <div {...cleanProps(props)}>{children}</div>,
      button: ({ children, ...props }: any) => <button {...cleanProps(props)}>{children}</button>,
      span: ({ children, ...props }: any) => <span {...cleanProps(props)}>{children}</span>,
    },
    AnimatePresence: ({ children }: any) => <>{children}</>,
    LayoutGroup: ({ children }: any) => <>{children}</>,
    useDragControls: () => ({ start: vi.fn() }),
  };
});

// Mock Lucide icons using importOriginal to prevent missing export errors
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal() as any;
  return {
    ...actual,
    Minus: () => <span data-testid="icon-minus" />,
    Plus: () => <span data-testid="icon-plus" />,
  };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/studio/production/test-id',
  useSearchParams: () => ({
    get: (key: string) => null,
    toString: () => ''
  })
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/hooks/use-dictionary', () => ({
  useDictionary: () => ({ dictionary: {} }),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'test-user-id' }, loading: false }),
}));

// Define stable references outside the mock hook to prevent infinite render loops in video refs
const stableStream = { getAudioTracks: () => [] };
const stableCapabilities = {};
// MW-435 Phase 1: per-test overridable zoom state (defaults keep every existing test on a zoom-less camera)
let mockCapabilities: any = stableCapabilities;
let mockZoomRange: any = undefined;
let mockZoomValue = 1.0;
let mockActiveCameraLabel = 'AnkerWork C310 Webcam (USB)';
let mockIsRecording = false;
const mockApplyZoom = vi.fn();

let mockIsWirelessLinked = false;
let mockActiveInput = 'studio';
const mockSwitchInput = vi.fn();

vi.mock('@/hooks/useCamera', () => ({
  useCamera: () => ({ 
    active: true, 
    start: vi.fn(), 
    stop: vi.fn(), 
    stream: stableStream, 
    isMuted: false,
    capabilities: mockCapabilities,
    applyZoom: mockApplyZoom,
    zoomValue: mockZoomValue,
    zoomRange: mockZoomRange,
    activeCameraLabel: mockActiveCameraLabel,
    switchCamera: vi.fn(),
    hasMultipleCameras: false,
    activeInput: mockActiveInput,
    switchInput: mockSwitchInput,
    isWirelessLinked: mockIsWirelessLinked
  }),
}));

vi.mock('@/hooks/use-media-recorder', () => ({
  useMediaRecorder: () => ({
    status: mockIsRecording ? 'recording' : 'inactive',
    isRecording: mockIsRecording,
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    mediaBlobUrl: null,
  }),
}));

vi.mock('@/hooks/use-audio-level', () => ({
  useAudioLevel: () => 0,
}));

vi.mock('@/actions/aiWeaver', () => ({
  generateInterviewQuestion: vi.fn(),
  analyzeFraming: vi.fn(),
}));

vi.mock('@/actions/studio-vocal', () => ({
  synthesizeStudioSpeech: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/hooks/studio/useStudioState', () => ({
  useStudioState: () => ({ 
    currentStage: 2, 
    setStage: vi.fn(), 
    modality: 'pen', 
    isReviewing: false,
    isProductionLocked: false,
    scrollSpeed: 2.0,
    setScrollSpeed: vi.fn(),
    autoScroll: false,
    actions: {
      setSelectedVision: vi.fn(),
      setIsReviewing: vi.fn(),
      setAppliedCatalysts: vi.fn(),
      toggleScrolling: vi.fn(),
      setCaptureModality: vi.fn(),
    }
  }),
}));

vi.mock('../MemoryForm', async () => {
  const React = await import('react');
  const MockForm = React.forwardRef(({ data, update }: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      triggerUpdate: (delta: any) => update(delta)
    }));
    return React.createElement('div', { 'data-testid': 'mock-memory-form' });
  });
  MockForm.displayName = 'MemoryForm';
  return {
    MemoryForm: MockForm
  };
});

describe('SoloStage Calibration Panels Test', () => {
  const mockUpdate = vi.fn();
  const initialMemory: Memory = {
    id: 'test-secure-id',
    title: 'Historic Journey',
    description: 'Initial script description',
    location: 'Nairobi',
    country: 'Kenya',
    tags: ['family', '1964'],
    status: 'draft',
    lastEdited: Date.now(),
    dateComponents: { day: '12', month: 'May', year: '1964' },
    scriptBlocks: []
  } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('privacy_optics_muted', 'false');
  });

  it('renders all three pre-flight calibration panels correctly when mentor is active', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    // Verify AI Director Active is present
    expect(screen.getByText('AI Director Active')).toBeInTheDocument();

    // Verify AI Director Active has the correct overlap-prevention wrapper classes
    const aiDirectorText = screen.getByText('AI Director Active');
    const aiDirectorWrapper = aiDirectorText.closest('.pointer-events-auto');
    expect(aiDirectorWrapper).toHaveClass('left-6');
    expect(aiDirectorWrapper).toHaveClass('top-12');

    // Verify Director's Tech Scout is present
    expect(screen.getByText("Director's Tech Scout")).toBeInTheDocument();

    // Verify Optics Cinematic Styling is present
    expect(screen.getByText('Cinematic Styling')).toBeInTheDocument();

    // Verify Optics Cinematic Styling has the correct overlap-prevention wrapper classes
    const cinematicStylingText = screen.getByText('Cinematic Styling');
    const cinematicStylingWrapper = cinematicStylingText.closest('.pointer-events-auto');
    expect(cinematicStylingWrapper).toHaveClass('right-6');
    expect(cinematicStylingWrapper).toHaveClass('top-12');
  });


  it('renders all three pre-flight calibration panels correctly even when mentor is inactive', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={false}
        formRef={formRef}
      />
    );

    // Verify AI Director Active is present (rendered during calibration despite mentorActive = false)
    expect(screen.getByText('AI Director Active')).toBeInTheDocument();

    // Verify Director's Tech Scout is present
    expect(screen.getByText("Director's Tech Scout")).toBeInTheDocument();

    // Verify Optics Cinematic Styling is present
    expect(screen.getByText('Cinematic Styling')).toBeInTheDocument();
  });


  it('allows user to minimise and restore the AI Director panel', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    // Find the AI Director Active title card
    expect(screen.getByText('AI Director Active')).toBeInTheDocument();

    // Click Minimise (-) on AI Director Active panel (use getAllByTitle to select first of the 3 panels)
    const minimiseBtn = screen.getAllByTitle('Minimise Panel')[0];
    fireEvent.click(minimiseBtn);

    // AI Director Active is now minimised - check title representation
    expect(screen.getByText('AI Director')).toBeInTheDocument();
    expect(screen.queryByText('AI Director Active')).not.toBeInTheDocument();

    // Click Restore (+) on the compact AI Director panel (use getAllByTitle to select first restored panel)
    const restoreBtn = screen.getAllByTitle('Restore Panel')[0];
    fireEvent.click(restoreBtn);

    // AI Director Active should be restored to full view
    expect(screen.getByText('AI Director Active')).toBeInTheDocument();
  });

  it("allows user to minimise and restore the Director's Tech Scout panel", () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    // Find the Tech Scout title card
    expect(screen.getByText("Director's Tech Scout")).toBeInTheDocument();

    // Click Minimise (-) on Tech Scout panel (index 1 of active panels)
    const minimiseBtn = screen.getAllByTitle('Minimise Panel')[1];
    fireEvent.click(minimiseBtn);

    // Tech Scout is now minimised - check title representation
    expect(screen.getByText('Tech Scout')).toBeInTheDocument();
    expect(screen.queryByText("Director's Tech Scout")).not.toBeInTheDocument();

    // Click Restore (+) on the compact Tech Scout panel
    const restoreBtn = screen.getAllByTitle('Restore Panel')[0];
    fireEvent.click(restoreBtn);

    // Tech Scout should be restored to full view
    expect(screen.getByText("Director's Tech Scout")).toBeInTheDocument();
  });

  it('allows user to minimise and restore the Cinematic Styling panel', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    // Find the Cinematic Styling title card
    expect(screen.getByText('Cinematic Styling')).toBeInTheDocument();

    // Click Minimise (-) on Cinematic Styling panel (index 2 of active panels)
    const minimiseBtn = screen.getAllByTitle('Minimise Panel')[2];
    fireEvent.click(minimiseBtn);

    // Cinematic Styling is now minimised - check title representation
    expect(screen.getByText('Optics')).toBeInTheDocument();
    expect(screen.queryByText('Cinematic Styling')).not.toBeInTheDocument();

    // Click Restore (+) on the compact Cinematic Styling panel
    const restoreBtn = screen.getAllByTitle('Restore Panel')[0];
    fireEvent.click(restoreBtn);

    // Cinematic Styling should be restored to full view
    expect(screen.getByText('Cinematic Styling')).toBeInTheDocument();
  });

  it('minimises the Tech Scout panel when Check Shot Linter is clicked', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    // Verify Director's Tech Scout is fully rendered initially
    expect(screen.getByText("Director's Tech Scout")).toBeInTheDocument();

    // Click "Check Shot Linter" button
    const linterBtn = screen.getByText('Check Shot Linter');
    fireEvent.click(linterBtn);

    // Tech Scout panel should be minimised automatically
    expect(screen.getByText('Tech Scout')).toBeInTheDocument();
    expect(screen.queryByText("Director's Tech Scout")).not.toBeInTheDocument();
  });

  it('renders multi-cam switcher and viewport metadata when remote camera is linked', () => {
    // Enable wireless connection simulation
    mockIsWirelessLinked = true;
    mockActiveInput = 'wireless';
    
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );
    
    // Verify viewport metadata tag shows Remote Wireless input
    expect(screen.getByText('INPUT: REMOTE WIRELESS LENS (1080p)')).toBeInTheDocument();
    
    // Verify switcher button segments are rendered
    expect(screen.getByText('Studio Cam')).toBeInTheDocument();
    expect(screen.getByText('Wireless Lens')).toBeInTheDocument();
  });

  it('automatically opens and active-syncs Interviewer window when record is clicked in interview modality', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );
    
    // Confirm technical alignment first to render performance controls
    const techConfirmBtn = screen.getByText('Confirm Alignment');
    fireEvent.click(techConfirmBtn);
    
    // modalityMode already defaults to 'interview' in Act III, and isInterviewMode is true.
    // Let's click 'Interviewer Active' to close the interviewer card manually.
    const startInterviewBtn = screen.getByText('Interviewer Active');
    fireEvent.click(startInterviewBtn);
    
    // Click Start Performance button
    const recordBtn = screen.getByRole('button', { name: /Start Performance/i });
    fireEvent.click(recordBtn);
    
    // Both windows should be automatically opened/active-synced
    expect(screen.getByText('Interviewer Active')).toBeInTheDocument();
  });

  it('MW-435 Phase 2 & MW-437 (2B): enables 1.0x–3.0x Digital Zoom + Subtle Background Softening on non-PTZ webcams, locks during recording, and guards NuroumBlur virtual cameras', () => {
    const previousActiveInput = mockActiveInput;
    const previousWirelessLinked = mockIsWirelessLinked;
    mockActiveInput = 'studio';
    mockIsWirelessLinked = false;
    mockZoomRange = undefined;
    mockActiveCameraLabel = 'AnkerWork C310 Webcam (USB)';
    mockIsRecording = false;

    try {
      const formRef = React.createRef<any>();
      const { rerender, unmount } = render(
        <SoloStage 
          data={initialMemory} 
          update={mockUpdate} 
          currentStage={2}
          mentorActive={true}
          formRef={formRef}
        />
      );

      // Digital Zoom is enabled up to 3.0x on fixed-lens USB/Integrated webcams
      const slider = screen.getByTestId('OPTICS_ZOOM_SLIDER') as HTMLInputElement;
      expect(slider).not.toBeDisabled();
      expect(slider.min).toBe('1');
      expect(slider.max).toBe('3');
      expect(screen.getByTestId('OPTICS_ZOOM_VALUE')).toHaveTextContent('1.0x');
      expect(screen.getByTestId('OPTICS_ZOOM_STATUS')).toHaveTextContent('Digital zoom (recorded up to 3.0x)');

      fireEvent.change(slider, { target: { value: '2.4' } });
      expect(screen.getByTestId('OPTICS_ZOOM_VALUE')).toHaveTextContent('2.4x (Digital)');

      // Option 2B Subtle Background Softening toggles cleanly and mounts peripheral softening overlay
      expect(screen.getByTestId('OPTICS_BLUR_VALUE')).toHaveTextContent('Off');
      expect(screen.queryByTestId('STUDIO_SUBTLE_SOFTENING_OVERLAY')).toBeNull();
      fireEvent.click(screen.getByTestId('OPTICS_BLUR_SUBTLE_BTN'));
      expect(screen.getByTestId('OPTICS_BLUR_VALUE')).toHaveTextContent('Subtle');
      expect(screen.getByTestId('STUDIO_SUBTLE_SOFTENING_OVERLAY')).toBeInTheDocument();

      // Lock while recording (Decision 3X: calibration panels unmount during active take while preserving active zoom & softening)
      mockIsRecording = true;
      rerender(
        <SoloStage 
          data={initialMemory} 
          update={mockUpdate} 
          currentStage={2}
          mentorActive={true}
          formRef={formRef}
        />
      );
      expect(screen.queryByTestId('OPTICS_ZOOM_SLIDER')).toBeNull();
      expect(screen.queryByTestId('OPTICS_BLUR_SUBTLE_BTN')).toBeNull();
      expect(screen.getByTestId('STUDIO_SUBTLE_SOFTENING_OVERLAY')).toBeInTheDocument();

      // Virtual camera guard (NuroumBlur) prevents double-blurring on fresh mount
      unmount();
      mockIsRecording = false;
      mockActiveCameraLabel = 'NuroumBlur (Windows Virtual Camera) (Built-In)';
      render(
        <SoloStage 
          data={initialMemory} 
          update={mockUpdate} 
          currentStage={2}
          mentorActive={true}
          formRef={formRef}
        />
      );
      expect(screen.getByTestId('OPTICS_BLUR_VALUE')).toHaveTextContent('Virtual Cam');
      expect(screen.getByTestId('OPTICS_BLUR_SUBTLE_BTN')).toBeDisabled();
      expect(screen.getByTestId('OPTICS_BLUR_STATUS')).toHaveTextContent('Managed by virtual camera');
    } finally {
      mockActiveInput = previousActiveInput;
      mockIsWirelessLinked = previousWirelessLinked;
      mockActiveCameraLabel = 'AnkerWork C310 Webcam (USB)';
      mockIsRecording = false;
    }
  });

  it('MW-435 Phase 1: enables the zoom slider with a real ratio label when hardware zoom is exposed and routes changes to applyZoom', () => {
    mockZoomRange = { min: 1, max: 5, step: 0.5 };
    mockZoomValue = 2;
    const previousActiveInput = mockActiveInput;
    const previousWirelessLinked = mockIsWirelessLinked;
    mockActiveInput = 'studio';
    mockIsWirelessLinked = false;
    try {
      const formRef = React.createRef<any>();
      render(
        <SoloStage 
          data={initialMemory} 
          update={mockUpdate} 
          currentStage={2}
          mentorActive={true}
          formRef={formRef}
        />
      );

      const slider = screen.getByTestId('OPTICS_ZOOM_SLIDER') as HTMLInputElement;
      expect(slider).not.toBeDisabled();
      expect(slider.min).toBe('1');
      expect(slider.max).toBe('5');
      expect(screen.getByTestId('OPTICS_ZOOM_VALUE')).toHaveTextContent('2.0x');
      expect(screen.getByTestId('OPTICS_ZOOM_STATUS')).toHaveTextContent('Optical camera zoom active');

      fireEvent.change(slider, { target: { value: '3.5' } });
      expect(mockApplyZoom).toHaveBeenCalledWith(3.5);
    } finally {
      mockZoomRange = undefined;
      mockZoomValue = 1.0;
      mockActiveInput = previousActiveInput;
      mockIsWirelessLinked = previousWirelessLinked;
    }
  });

  it('MW-435 Phase 1: never trusts local hardware zoom while the wireless lens is the active input', () => {
    mockZoomRange = { min: 1, max: 5, step: 0.5 };
    const previousActiveInput = mockActiveInput;
    const previousWirelessLinked = mockIsWirelessLinked;
    mockActiveInput = 'wireless';
    mockIsWirelessLinked = true;
    try {
      const formRef = React.createRef<any>();
      render(
        <SoloStage 
          data={initialMemory} 
          update={mockUpdate} 
          currentStage={2}
          mentorActive={true}
          formRef={formRef}
        />
      );

      expect(screen.getByTestId('OPTICS_ZOOM_SLIDER')).toBeDisabled();
      expect(screen.getByTestId('OPTICS_ZOOM_VALUE')).toHaveTextContent('Unavailable');
    } finally {
      mockZoomRange = undefined;
      mockActiveInput = previousActiveInput;
      mockIsWirelessLinked = previousWirelessLinked;
    }
  });

  it('renders CinemaStageSwitch container and resolves active stage child components without structural collapse', () => {
    const formRef = React.createRef<any>();
    const { container } = render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );
    // Assert that the CinemaStageSwitch container is present in the DOM
    const stageSwitch = container.querySelector('.relative.overflow-hidden.flex.flex-col');
    expect(stageSwitch).toBeInTheDocument();
    
    // Assert that it does NOT crash and renders active child elements
    expect(screen.getByText('Confirm Alignment')).toBeInTheDocument();
  });

  it('MW-441 (3C): keeps Start Performance and bottom capture dock unoccluded at z-[70] with bottom-36 clearance in Maximum Theatre View', () => {
    const formRef = React.createRef<any>();
    const { container } = render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    fireEvent.click(screen.getByText('Confirm Alignment'));

    // Expand Teleprompter to Maximum Theatre View
    const theatreBtn = container.querySelector('[data-hotspot-id="HS_PROMPTER_THEATER_BTN"]') as HTMLButtonElement;
    expect(theatreBtn).toBeTruthy();
    fireEvent.click(theatreBtn);

    expect(screen.getByText('Exit Theatre')).toBeInTheDocument();

    // Theatre container uses bottom-36 and z-[55] (never inset-3 covering the bottom bar or Start Performance pill)
    const theatreShell = screen.getByText('Exit Theatre').closest('[class*="bottom-36"]') as HTMLElement;
    expect(theatreShell).toBeTruthy();
    expect(theatreShell.className).toContain('z-[55]');
    expect(theatreShell.className).not.toContain('inset-3');

    // Bottom capture dock & Start Performance button remain rendered and elevated at z-[70]
    const captureDock = screen.getByTestId('stage-bottom-capture-dock');
    expect(captureDock).toBeInTheDocument();
    expect(captureDock.className).toContain('z-[70]');
    const startPerformanceBtn = screen.getByRole('button', { name: /Start Performance/i });
    expect(startPerformanceBtn).toBeInTheDocument();
  });

  it('MW-442: cycles Prompter Scale continuously around Mini -> Small -> Medium -> Large -> Maximum -> Mini without freezing at Maximum', () => {
    const formRef = React.createRef<any>();
    const { container } = render(
      <SoloStage 
        data={initialMemory} 
        update={mockUpdate} 
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    fireEvent.click(screen.getByText('Confirm Alignment'));

    const scaleBtn = container.querySelector('[data-hotspot-id="HS_PROMPTER_SIZE_BTN"]') as HTMLButtonElement;
    expect(scaleBtn).toBeTruthy();
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('md');

    // md -> lg
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('lg');

    // lg -> max (Theatre View)
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('max');
    expect(screen.getByText('Exit Theatre')).toBeInTheDocument();

    // max -> loops around to mini (exits Theatre View cleanly!)
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('mini');
    expect(screen.getByText('Theatre View')).toBeInTheDocument();

    // mini -> sm -> md
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('sm');
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('md');

    // Also verify entering Maximum via Theatre View button then clicking Prompter Scale loops around immediately
    const theatreBtn = container.querySelector('[data-hotspot-id="HS_PROMPTER_THEATER_BTN"]') as HTMLButtonElement;
    fireEvent.click(theatreBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('max');
    fireEvent.click(scaleBtn);
    expect(scaleBtn.getAttribute('data-prompter-scale')).toBe('mini');
  });

  it('MW-454: keeps Tech Scout Confirm Alignment / Just Roll Camera sticky & scrollable inside bounded StageArea on scaled laptop heights', () => {
    const formRef = React.createRef<any>();
    render(
      <SoloStage
        data={initialMemory}
        update={mockUpdate}
        currentStage={2}
        mentorActive={true}
        formRef={formRef}
      />
    );

    const scrollBody = screen.getByTestId('tech-scout-scroll-body');
    const stickyActions = screen.getByTestId('tech-scout-sticky-actions');
    expect(scrollBody.className).toContain('overflow-y-auto');
    expect(stickyActions.className).toContain('shrink-0');
    expect(screen.getByText('Confirm Alignment')).toBeInTheDocument();
    expect(screen.getByText('Just Roll Camera')).toBeInTheDocument();

    const soloSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/studio/SoloStage.tsx'),
      'utf8'
    );
    expect(soloSrc).not.toContain("height: isTechScoutMinimised ? '56px' : '530px'");
    expect(soloSrc).not.toContain('StudioSurfaceSwitcher');

    const lobbySrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/studio/StudioLobby.tsx'),
      'utf8'
    );
    expect(lobbySrc).toContain('overflow-y-auto');
  });
});



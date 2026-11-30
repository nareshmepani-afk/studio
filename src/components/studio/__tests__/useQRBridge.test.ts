import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useQRBridge } from '@/hooks/studio/useQRBridge';

// Mock useStudioState global hook
vi.mock('@/hooks/studio/useStudioState', () => ({
  useStudioState: () => ({
    actions: {
      toggleScrolling: vi.fn(),
    },
  }),
}));

// Mock peerjs class and methods
const mockConstructor = vi.fn();
const mockDestroy = vi.fn();
const mockOn = vi.fn();
const mockConnect = vi.fn();

vi.mock('peerjs', () => ({
  Peer: class {
    constructor(...args: any[]) {
      mockConstructor(...args);
    }
    on = mockOn;
    destroy = mockDestroy;
    connect = mockConnect;
  }
}));

describe('useQRBridge Hook & Muting Handshake', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Initialises and instantiates Peer when optics are not muted', async () => {
    const { result } = renderHook(() => useQRBridge('test-memory-id'));

    // Wait for the dynamic peerjs import and initialization
    await waitFor(() => {
      expect(mockConstructor).toHaveBeenCalledWith('solo-remote-test-memory-id-host', expect.any(Object));
    });

    expect(result.current.peerState).toBe('idle'); // starts at idle
  });

  it('Does not instantiate Peer if optics are initially muted in localStorage', async () => {
    localStorage.setItem('privacy_optics_muted', 'true');

    const { result } = renderHook(() => useQRBridge('test-memory-id'));

    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });

    expect(mockConstructor).not.toHaveBeenCalled();
    expect(result.current.peerState).toBe('idle');
  });

  it('Destroys active Peer instance and sets state to idle when privacy-optics-changed fires (Optics Muted)', async () => {
    const { result } = renderHook(() => useQRBridge('test-memory-id'));

    // Wait for peer to initialize
    await waitFor(() => {
      expect(mockConstructor).toHaveBeenCalled();
    });

    // Mute optics and trigger event
    act(() => {
      localStorage.setItem('privacy_optics_muted', 'true');
      window.dispatchEvent(new Event('privacy-optics-changed'));
    });

    expect(mockDestroy).toHaveBeenCalled();
    expect(result.current.peerState).toBe('idle');
  });

  it('Gates remote-camera-active until muted SDP WebRTC videoTrack actually unmutes or ICE connects (preventing premature black-screen swap)', async () => {
    const activeSpy = vi.fn();
    const failedSpy = vi.fn();
    window.addEventListener('remote-camera-active', activeSpy);
    window.addEventListener('remote-camera-ice-failed', failedSpy);

    renderHook(() => useQRBridge('test-memory-id'));

    await waitFor(() => {
      expect(mockOn).toHaveBeenCalledWith('call', expect.any(Function));
    });

    const callRegistration = mockOn.mock.calls.find((c) => c[0] === 'call');
    const handleCall = callRegistration![1];

    let unmuteCb: (() => void) | null = null;
    let iceCb: ((state: string) => void) | null = null;
    let streamCb: ((s: any) => void) | null = null;

    const mockVideoTrack: any = {
      muted: true,
      addEventListener: vi.fn((ev: string, cb: () => void) => {
        if (ev === 'unmute') unmuteCb = cb;
      }),
    };
    const mockRemoteStream = {
      getVideoTracks: () => [mockVideoTrack],
    };
    const mockIncomingCall = {
      answer: vi.fn(),
      peerConnection: { iceConnectionState: 'checking' },
      on: vi.fn((ev: string, cb: any) => {
        if (ev === 'iceStateChanged') iceCb = cb;
        if (ev === 'stream') streamCb = cb;
      }),
    };

    act(() => {
      handleCall(mockIncomingCall);
      streamCb!(mockRemoteStream);
    });

    // While track is muted and ICE is still 'checking', must NOT prematurely swap away from USB webcam
    expect(mockIncomingCall.answer).toHaveBeenCalled();
    expect(activeSpy).not.toHaveBeenCalled();

    // If ICE fails (e.g. phone on 5G / symmetric NAT), dispatches remote-camera-ice-failed instead of blacking out
    act(() => {
      iceCb!('failed');
    });
    expect(failedSpy).toHaveBeenCalledTimes(1);
    expect(activeSpy).not.toHaveBeenCalled();

    // Once RTP frames arrive (unmute), promotes remote-camera-active immediately
    mockVideoTrack.muted = false;
    act(() => {
      unmuteCb!();
    });
    expect(activeSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener('remote-camera-active', activeSpy);
    window.removeEventListener('remote-camera-ice-failed', failedSpy);
  });
});

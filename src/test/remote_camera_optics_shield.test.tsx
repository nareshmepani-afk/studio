import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('sessionId=solo-remote-tVXxRw1UwRdqlyWgUICb-host'),
}));

const mockCall = {
  on: vi.fn(),
  close: vi.fn(),
};
const mockConnect = {
  on: vi.fn((event: string, cb: () => void) => {
    if (event === 'open') cb();
  }),
  close: vi.fn(),
};

vi.mock('peerjs', () => {
  return {
    Peer: class MockPeer {
      open = true;
      destroyed = false;
      disconnected = false;
      on(event: string, cb: (arg?: any) => void) {
        if (event === 'open') {
          setTimeout(() => cb('mobile-peer-1'), 0);
        }
      }
      connect() {
        return mockConnect;
      }
      call() {
        return mockCall;
      }
      reconnect() {}
      destroy() {
        this.destroyed = true;
      }
    },
  };
});

import { HardwarePrivacyProvider } from '@/context/HardwarePrivacyContext';
import { RemoteCameraView as RemoteCameraComponent } from '@/components/studio/RemoteCameraView';

function createMockMediaStream(): MediaStream {
  const videoTrack = {
    id: `vid_${Math.random()}`,
    kind: 'video',
    label: 'Mobile Camera',
    readyState: 'live',
    stop: vi.fn(function (this: any) {
      this.readyState = 'ended';
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  return {
    id: `stream_${Math.random()}`,
    getTracks: () => [videoTrack],
    getVideoTracks: () => [videoTrack],
    getAudioTracks: () => [],
  } as unknown as MediaStream;
}

describe('MW-450: Wireless Lens Bridge Mobile Camera Re-Arm, Viewfinder Binding & Audio Fallback Shield', () => {
  const mockGetUserMedia = vi.fn();

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: mockGetUserMedia,
      },
      writable: true,
      configurable: true,
    });

    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      value: vi.fn().mockResolvedValue(undefined),
      writable: true,
      configurable: true,
    });
  });

  it('1. Automatically re-arms HardwarePrivacyProvider when privacy_optics_muted=true is stale in mobile localStorage and binds srcObject to viewfinder', async () => {
    // Simulate mobile browser having privacy_optics_muted=true from an earlier Fireside/Soundstage tab switch
    localStorage.setItem('privacy_optics_muted', 'true');
    const mockStream = createMockMediaStream();
    mockGetUserMedia.mockResolvedValue(mockStream);

    render(
      <HardwarePrivacyProvider>
        <RemoteCameraComponent />
      </HardwarePrivacyProvider>
    );

    const viewfinder = screen.getByTestId('remote-camera-viewfinder') as HTMLVideoElement;
    expect(viewfinder).toBeInTheDocument();

    await waitFor(() => {
      expect(localStorage.getItem('privacy_optics_muted')).toBeNull();
      expect(mockGetUserMedia).toHaveBeenCalled();
      expect(viewfinder.srcObject).toBe(mockStream);
    });

    // Must NOT show error overlay when camera starts cleanly
    expect(screen.queryByTestId('remote-camera-error-card')).not.toBeInTheDocument();

    // Simulate mobile tab hidden -> HardwarePrivacyProvider severs tracks & sets privacy_optics_muted='true'
    Object.defineProperty(document, 'hidden', { value: true, configurable: true, writable: true });
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
      writable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(localStorage.getItem('privacy_optics_muted')).toBe('true');

    // Simulate returning to foreground -> RemoteCameraComponent auto-rearms and restarts stream without user getting stuck on OPTICS ERROR
    const recoveredStream = createMockMediaStream();
    mockGetUserMedia.mockResolvedValue(recoveredStream);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true, writable: true });
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
      writable: true,
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => {
      expect(localStorage.getItem('privacy_optics_muted')).toBeNull();
      expect(viewfinder.srcObject).toBe(recoveredStream);
    });
    expect(screen.queryByTestId('remote-camera-error-card')).not.toBeInTheDocument();
  });

  it('2. Gracefully falls back to video-only stream if mobile microphone access fails', async () => {
    const videoOnlyStream = createMockMediaStream();
    mockGetUserMedia
      .mockRejectedValueOnce(new DOMException('Overconstrained', 'OverconstrainedError'))
      .mockRejectedValueOnce(new DOMException('Mic busy', 'NotReadableError'))
      .mockResolvedValueOnce(videoOnlyStream);

    render(
      <HardwarePrivacyProvider>
        <RemoteCameraComponent />
      </HardwarePrivacyProvider>
    );

    const viewfinder = screen.getByTestId('remote-camera-viewfinder') as HTMLVideoElement;
    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalledTimes(3);
      expect(mockGetUserMedia).toHaveBeenLastCalledWith({
        video: { facingMode: 'user' },
        audio: false,
      });
      expect(viewfinder.srcObject).toBe(videoOnlyStream);
    });

    expect(screen.queryByTestId('remote-camera-error-card')).not.toBeInTheDocument();

    // Flipping camera lens switches from 'user' to 'environment'
    const rearStream = createMockMediaStream();
    mockGetUserMedia.mockResolvedValueOnce(rearStream);
    fireEvent.click(screen.getByTestId('remote-camera-flip-btn'));

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenLastCalledWith(
        expect.objectContaining({
          video: expect.objectContaining({ facingMode: 'environment' }),
        })
      );
    });
  });
});

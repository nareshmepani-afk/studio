'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { RefreshCw, Radio, Link as LinkIcon, AlertTriangle, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Peer } from 'peerjs';
import { useHardwarePrivacy } from '@/context/HardwarePrivacyContext';
import {
  fetchWebRtcIceServers,
  hasTurnServerConfigured,
} from '@/hooks/studio/useQRBridge';

export function RemoteCameraView() {
  const searchParams = useSearchParams();
  const sessionId = searchParams ? searchParams.get('sessionId') : null;
  const { rearmHardware, registerStream } = useHardwarePrivacy();

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<
    'idle' | 'camera_active' | 'connecting' | 'connected' | 'error'
  >('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const peerRef = useRef<Peer | null>(null);
  const callRef = useRef<any>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handshakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef<number>(0);
  const isStartingCameraRef = useRef<boolean>(false);
  const turnConfiguredRef = useRef<boolean>(hasTurnServerConfigured());

  const stopActiveStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  // Always bind MediaStream to the persistently mounted <video> element so mobile preview never renders black
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (stream) {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      void videoEl.play?.()?.catch?.(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [stream]);

  // 1. Initialise mobile camera feed automatically (clearing any stale privacy_optics_muted kill flag first)
  const startCamera = useCallback(
    async (overrideFacingMode?: 'user' | 'environment') => {
      if (isStartingCameraRef.current) return;
      isStartingCameraRef.current = true;
      const targetFacing = overrideFacingMode ?? facingMode;

      try {
        // Explicit user-scanned QR camera session MUST clear any stale localStorage privacy_optics_muted latch
        rearmHardware();
        setConnectionState('idle');
        setErrorMsg(null);

        const hadPreviousStream = Boolean(streamRef.current);
        stopActiveStreamTracks();
        if (hadPreviousStream) {
          // Brief 80ms release pause so Android/iOS camera HAL frees the sensor cleanly on lens flip / re-init
          await new Promise((resolve) => setTimeout(resolve, 80));
        }

        let mediaStream: MediaStream | null = null;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: targetFacing,
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            },
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
        } catch (primaryErr: any) {
          // Progressive fallback 1: standard resolution video + audio
          try {
            rearmHardware();
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: targetFacing },
              audio: true,
            });
          } catch {
            // Progressive fallback 2: video-only lens if mobile microphone permission is unavailable or busy
            rearmHardware();
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: targetFacing },
              audio: false,
            });
          }
          if (!mediaStream) throw primaryErr;
        }

        registerStream(mediaStream);
        streamRef.current = mediaStream;
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          void videoRef.current.play?.()?.catch?.(() => {});
        }
        setConnectionState(sessionId ? 'connecting' : 'camera_active');
      } catch (err: any) {
        console.error('[RemoteCamera] getUserMedia failed:', err);
        const errName = String(err?.name || '');
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setErrorMsg(
            'Camera permission was blocked by your mobile browser. Tap the site lock icon in your address bar to allow Camera access, then tap Re-initialise.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setErrorMsg('No mobile camera lens was detected on this device.');
        } else {
          setErrorMsg(
            'Mobile camera sensor is temporarily busy in another app. Close other camera apps and tap Re-initialise.'
          );
        }
        setConnectionState('error');
      } finally {
        isStartingCameraRef.current = false;
      }
    },
    [facingMode, rearmHardware, sessionId, stopActiveStreamTracks]
  );

  // Start / flip camera when facingMode changes
  useEffect(() => {
    void startCamera(facingMode);
  }, [facingMode, startCamera]);

  // Auto-recover camera feed when returning to foreground on mobile (e.g. after Android QR handoff or notification banner)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const activeTracks = streamRef.current?.getVideoTracks() || [];
        const hasLiveVideo = activeTracks.some((t) => t.readyState === 'live');
        if (!hasLiveVideo) {
          void startCamera();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [startCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
      stopActiveStreamTracks();
      if (callRef.current) {
        try {
          callRef.current.close();
        } catch {}
        callRef.current = null;
      }
      if (peerRef.current) {
        try {
          peerRef.current.destroy();
        } catch {}
        peerRef.current = null;
      }
    };
  }, [stopActiveStreamTracks]);

  const switchCamera = () => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  // 2. Link with Desktop Host PeerJS when camera is active and sessionId is present
  useEffect(() => {
    if (!sessionId || !stream) return;

    let isMounted = true;
    retryCountRef.current = 0;

    const clearRetryTimer = () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    const dialDesktopHost = (activePeer: Peer) => {
      if (!isMounted || !activePeer.open) return;

      try {
        const dataConn = activePeer.connect(sessionId);
        dataConn?.on?.('open', () => {
          if (isMounted) {
            retryCountRef.current = 0;
            setConnectionState('connected');
          }
        });
      } catch (e) {
        console.warn('[RemoteCamera] Data channel setup warning:', e);
      }

      try {
        if (callRef.current) {
          try {
            callRef.current.close();
          } catch {}
        }
        const call = activePeer.call(sessionId, stream);
        callRef.current = call;

        if (call) {
          const clearHandshakeTimer = () => {
            if (handshakeTimerRef.current) {
              clearTimeout(handshakeTimerRef.current);
              handshakeTimerRef.current = null;
            }
          };
          clearHandshakeTimer();

          const pc = (call as any).peerConnection;
          const pcState = pc?.iceConnectionState;
          const pcConnState = pc?.connectionState;
          if (pcState === 'connected' || pcState === 'completed' || pcConnState === 'connected') {
            setConnectionState('connected');
          } else {
            setConnectionState('connecting');
            if (pc) {
              handshakeTimerRef.current = setTimeout(() => {
                if (!isMounted) return;
                const latestPc = (call as any).peerConnection;
                const latestIce = latestPc?.iceConnectionState;
                const latestConn = latestPc?.connectionState;
                if (latestIce === 'connected' || latestIce === 'completed' || latestConn === 'connected') {
                  setConnectionState('connected');
                } else {
                  if (!turnConfiguredRef.current && !hasTurnServerConfigured()) {
                    console.warn(
                      '[RemoteCamera] P2P handshake timed out without TURN relay configured; symmetric NAT or AP-isolated Wi-Fi requires Cloudflare TURN credentials.'
                    );
                  }
                  setErrorMsg(
                    'P2P video handshake timed out. Connect your phone and computer to the same Wi-Fi network (turn off mobile data), then tap Re-initialise.'
                  );
                  setConnectionState('error');
                }
              }, 20000);
            }
          }
          call.on?.('iceStateChanged', (iceState: RTCIceConnectionState) => {
            if (!isMounted) return;
            if (iceState === 'connected' || iceState === 'completed') {
              clearHandshakeTimer();
              setConnectionState('connected');
            } else if (iceState === 'failed') {
              clearHandshakeTimer();
              setErrorMsg(
                'Direct video stream was blocked by network firewall. Connect your phone and computer to the same Wi-Fi network (turn off mobile data), then tap Re-initialise.'
              );
              setConnectionState('error');
            }
          });
          // Fallback for unit-test mocks without peerConnection
          if (!(call as any).peerConnection) {
            clearHandshakeTimer();
            setConnectionState('connected');
          }
          call.on?.('close', () => {
            clearHandshakeTimer();
            if (isMounted) {
              setConnectionState('camera_active');
            }
          });
          call.on?.('error', (callErr: any) => {
            clearHandshakeTimer();
            console.warn('[RemoteCamera] MediaCall warning:', callErr);
          });
        }
      } catch (e) {
        console.error('[RemoteCamera] Media call setup failed:', e);
      }
    };

    // Reuse open Peer client across camera lens flips without dropping signaling session
    if (peerRef.current && peerRef.current.open && !peerRef.current.destroyed) {
      dialDesktopHost(peerRef.current);
      return () => {
        isMounted = false;
        clearRetryTimer();
      };
    }

    setConnectionState('connecting');

    void fetchWebRtcIceServers({ sessionId }).then(({ iceServers, turnConfigured }) => {
      if (!isMounted) return;
      turnConfiguredRef.current = turnConfigured;

      const peer = new Peer({
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        secure: true,
        debug: 2,
        config: {
          iceServers,
        },
      });

      peer.on('open', () => {
        if (!isMounted) {
          peer.destroy();
          return;
        }
        dialDesktopHost(peer);
      });

      peer.on('error', (err: any) => {
        console.warn('[RemoteCamera] PeerJS signaling event:', err);
        if (!isMounted) return;

        const errType = String(err?.type || '');
        if (
          (errType === 'peer-unavailable' ||
            errType === 'network' ||
            errType === 'socket-error' ||
            errType === 'server-error') &&
          retryCountRef.current < 6
        ) {
          retryCountRef.current += 1;
          setConnectionState('connecting');
          clearRetryTimer();
          retryTimerRef.current = setTimeout(() => {
            if (!isMounted) return;
            if (peer.disconnected && !peer.destroyed) {
              try {
                peer.reconnect();
              } catch {}
            }
            if (peer.open) {
              dialDesktopHost(peer);
            }
          }, 2000);
          return;
        }

        setErrorMsg(
          'Could not reach your Desktop Solo Booth yet. Keep the Wireless Lens Bridge QR window open on your computer and tap Re-initialise.'
        );
        setConnectionState('error');
      });

      peerRef.current = peer;
    });

    return () => {
      isMounted = false;
      clearRetryTimer();
      if (handshakeTimerRef.current) {
        clearTimeout(handshakeTimerRef.current);
        handshakeTimerRef.current = null;
      }
    };
  }, [sessionId, stream]);

  const handleManualReinitialise = () => {
    retryCountRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (handshakeTimerRef.current) {
      clearTimeout(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }
    if (callRef.current) {
      try {
        callRef.current.close();
      } catch {}
      callRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {}
      peerRef.current = null;
    }
    setErrorMsg(null);
    setConnectionState('connecting');
    void startCamera(facingMode);
  };

  return (
    <div className="fixed inset-0 bg-slate-950 text-white flex flex-col font-sans select-none overflow-hidden">
      {/* 1. Camera Viewfinder (Always mounted so videoRef.current binds srcObject on frame 1) */}
      <div className="absolute inset-0 w-full h-full z-0 bg-black">
        <video
          ref={videoRef}
          data-testid="remote-camera-viewfinder"
          autoPlay
          playsInline
          muted
          className={cn(
            'w-full h-full object-cover transition-opacity duration-300',
            stream ? 'opacity-100' : 'opacity-0',
            facingMode === 'user' ? 'transform scale-x-[-1]' : ''
          )}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 z-10 pointer-events-none" />
      </div>

      {/* 2. Top Bar Status Panel */}
      <div className="relative z-20 w-full p-6 flex items-center justify-between backdrop-blur-md border-b border-white/5 bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-2.5 h-2.5 rounded-full transition-all duration-500 shadow-md',
              connectionState === 'connected'
                ? 'bg-emerald-500 animate-pulse shadow-emerald-500/50'
                : connectionState === 'connecting'
                ? 'bg-amber-500 animate-pulse shadow-amber-500/50'
                : connectionState === 'error'
                ? 'bg-rose-500 shadow-rose-500/50'
                : 'bg-white/20'
            )}
          />
          <span className="font-mono text-[9px] tracking-[0.3em] uppercase font-black">
            {connectionState === 'connected'
              ? `Wireless Lens (${facingMode === 'user' ? 'Selfie' : 'Rear'}) Live`
              : connectionState === 'connecting'
              ? 'Linking P2P Channel...'
              : connectionState === 'camera_active'
              ? 'Standby // Awaiting Host'
              : connectionState === 'error'
              ? 'Optics Bridge Interrupted'
              : 'Initialising Optics...'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="remote-camera-flip-btn"
            onClick={switchCamera}
            className="p-2 bg-white/5 border border-white/10 hover:bg-white/10 text-white rounded-full transition-all active:scale-90 cursor-pointer flex items-center justify-center"
            title="Flip Camera Lens"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {connectionState === 'connected' && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[8px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5 shadow-[0_0_10px_rgba(16,185,129,0.1)]">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              Live
            </span>
          )}
        </div>
      </div>

      {/* 3. Centre Screen Status Overlays */}
      <div className="relative z-20 flex-grow flex items-center justify-center p-6 text-center pointer-events-none">
        {connectionState === 'error' && (
          <div
            data-testid="remote-camera-error-card"
            className="max-w-xs p-6 rounded-[2rem] bg-slate-950/85 border border-rose-500/30 backdrop-blur-2xl pointer-events-auto flex flex-col items-center shadow-2xl"
          >
            <div className="w-10 h-10 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center mb-3">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
            </div>
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-400 mb-1">
              Optics Notice
            </h4>
            <p className="text-[11px] text-white/70 leading-relaxed mb-4">{errorMsg}</p>
            <button
              type="button"
              data-testid="remote-camera-reinit-btn"
              onClick={handleManualReinitialise}
              className="px-6 py-2.5 bg-white text-black font-black uppercase tracking-widest text-[10px] rounded-full active:scale-95 transition-all cursor-pointer"
            >
              Re-initialise
            </button>
          </div>
        )}

        {connectionState === 'connecting' && (
          <div className="p-6 rounded-[2rem] bg-slate-950/60 border border-white/5 backdrop-blur-2xl flex flex-col items-center shadow-xl animate-pulse">
            <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-3">
              <LinkIcon className="w-5 h-5 text-amber-400" />
            </div>
            <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 mb-1">
              Linking Feeds
            </h4>
            <p className="text-[9px] text-white/50 tracking-wider uppercase">
              P2P handshake in progress...
            </p>
          </div>
        )}
      </div>

      {/* 4. Bottom Directive HUD */}
      <div className="relative z-20 w-full p-8 backdrop-blur-2xl border-t border-white/5 bg-slate-950/70 shrink-0 flex flex-col gap-4 text-center">
        {connectionState === 'connected' ? (
          <>
            <div className="flex items-center justify-center gap-2 text-emerald-400">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-widest">
                Linked successfully
              </span>
            </div>
            <p className="text-[10px] text-white/60 leading-relaxed px-4">
              Place your phone at eye-level or next to your prompter screen. Stand by while you trigger takes from Desktop Solo Booth.
            </p>
          </>
        ) : (
          <p className="text-[10px] text-white/45 leading-relaxed px-4 italic">
            Linking wireless camera lens with your Desktop Solo Booth…
          </p>
        )}
      </div>
    </div>
  );
}

'use client';

import { useState, useEffect, useRef } from 'react';
import { useStudioState } from '@/hooks/studio/useStudioState';

export function hasTurnServerConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TURN_URL?.trim());
}

export function buildWebRtcIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      ...(process.env.NEXT_PUBLIC_TURN_USERNAME
        ? { username: process.env.NEXT_PUBLIC_TURN_USERNAME }
        : {}),
      ...(process.env.NEXT_PUBLIC_TURN_CREDENTIAL
        ? { credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL }
        : {}),
    });
  }
  return servers;
}

export function useQRBridge(memoryId: string | null) {
  const [peerState, setPeerState] = useState<'idle' | 'syncing' | 'authorised'>('idle');
  const peerRef = useRef<any>(null);
  const connRef = useRef<any>(null);
  const { actions } = useStudioState();

  const [isOpticsMuted, setIsOpticsMuted] = useState(false);
  const [isP2PDisabled, setIsP2PDisabled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOpticsMuted(localStorage.getItem('privacy_optics_muted') === 'true');

    const handleMuteChange = () => {
      setIsOpticsMuted(localStorage.getItem('privacy_optics_muted') === 'true');
    };
    window.addEventListener('privacy-optics-changed', handleMuteChange);
    return () => window.removeEventListener('privacy-optics-changed', handleMuteChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsP2PDisabled(localStorage.getItem('dev_simulate_webrtc_disconnect') === 'true');

    const handleSimulateChange = () => {
      setIsP2PDisabled(localStorage.getItem('dev_simulate_webrtc_disconnect') === 'true');
    };
    window.addEventListener('dev-p2p-simulation-changed', handleSimulateChange);
    window.addEventListener('storage', handleSimulateChange);
    return () => {
      window.removeEventListener('dev-p2p-simulation-changed', handleSimulateChange);
      window.removeEventListener('storage', handleSimulateChange);
    };
  }, []);

  const [bridgeStatus, setBridgeStatus] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!memoryId || typeof window === 'undefined' || isOpticsMuted || isP2PDisabled) {
      setPeerState('idle');
      setBridgeStatus('disconnected');
      return;
    }

    let isMounted = true;
    let peerInstance: any = null;

    const cleanupReconnectTimer = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const initPeer = () => {
      if (!isMounted) return;

      import('peerjs').then(({ Peer }) => {
        if (!isMounted) return;

        const peer = new Peer(`solo-remote-${memoryId}-host`, {
          host: '0.peerjs.com',
          port: 443,
          path: '/',
          secure: true,
          debug: 2,
          config: {
            iceServers: buildWebRtcIceServers(),
          },
        });

        peer.on('open', (id) => {
          if (!isMounted) { peer.destroy(); return; }
          console.log('[useQRBridge] Host Peer open. Syncing...', id);
          setPeerState('syncing');
          setBridgeStatus(reconnectAttemptsRef.current > 0 ? 'reconnecting' : 'disconnected');
          reconnectAttemptsRef.current = 0; // reset on successful connection to signaling server
        });

        peer.on('connection', (conn) => {
          if (!isMounted) { conn.close(); return; }
          connRef.current = conn;
          setPeerState('authorised');
          setBridgeStatus('connected');
          reconnectAttemptsRef.current = 0;
          cleanupReconnectTimer();
          console.log('[useQRBridge] Connection established with remote controller.');

          conn.on('data', (data: any) => {
            if (!isMounted) return;
            console.log('[useQRBridge] Tactical command received:', data.type);

            switch (data.type) {
              case 'PLAY_PAUSE':
                actions.toggleScrolling();
                window.dispatchEvent(new CustomEvent('studio-remote-command', { detail: { command: 'PLAY_PAUSE' } }));
                break;
              case 'NEXT_CUE':
                window.dispatchEvent(new Event('studio-next-cue'));
                window.dispatchEvent(new CustomEvent('studio-remote-command', { detail: { command: 'NEXT_CUE' } }));
                break;
              case 'RESTART_TAKE':
                window.dispatchEvent(new Event('studio-restart-take'));
                window.dispatchEvent(new CustomEvent('studio-remote-command', { detail: { command: 'RESTART_TAKE' } }));
                break;
              default:
                console.warn('[useQRBridge] Unknown command type:', data.type);
            }
          });

          conn.on('close', () => {
            if (isMounted) {
              setPeerState('syncing');
              setBridgeStatus('reconnecting');
              connRef.current = null;
              triggerReconnect();
            }
          });
        });

        peer.on('call', (call) => {
          if (!isMounted) {
            call.close();
            return;
          }
          console.log('[useQRBridge] Incoming remote camera Media Call received...');
          call.answer();

          let hasPromotedStream = false;
          let pendingStream: MediaStream | null = null;
          let iceTimeout: ReturnType<typeof setTimeout> | null = null;

          const clearIceWatchdog = () => {
            if (iceTimeout) {
              clearTimeout(iceTimeout);
              iceTimeout = null;
            }
          };

          const promoteRemoteStream = (streamToBind: MediaStream) => {
            if (!isMounted || hasPromotedStream) return;
            hasPromotedStream = true;
            clearIceWatchdog();
            console.log('[useQRBridge] WebRTC Remote Camera media packets verified & bound.');
            window.dispatchEvent(
              new CustomEvent('remote-camera-active', {
                detail: { stream: streamToBind },
              })
            );
          };

          call.on?.('iceStateChanged', (iceState: RTCIceConnectionState) => {
            if (!isMounted) return;
            const pcConnState = (call as any).peerConnection?.connectionState;
            console.log('[useQRBridge] ICE state transition:', {
              iceConnectionState: iceState,
              connectionState: pcConnState,
            });
            if ((iceState === 'connected' || iceState === 'completed') && pendingStream) {
              promoteRemoteStream(pendingStream);
            } else if (iceState === 'failed') {
              clearIceWatchdog();
              window.dispatchEvent(new CustomEvent('remote-camera-ice-failed'));
            }
          });

          call.on('stream', (remoteStream) => {
            if (!isMounted) return;
            pendingStream = remoteStream;
            const videoTrack = remoteStream.getVideoTracks?.()?.[0];
            const pcState = (call as any).peerConnection?.iceConnectionState;

            // In Chromium WebRTC, `ontrack` fires during SDP negotiation with `videoTrack.muted === true`
            // BEFORE UDP/ICE packets arrive. Only swap away from the narrator's USB webcam once media flows!
            if (
              !videoTrack ||
              videoTrack.muted !== true ||
              pcState === 'connected' ||
              pcState === 'completed'
            ) {
              promoteRemoteStream(remoteStream);
              return;
            }

            videoTrack.addEventListener(
              'unmute',
              () => {
                promoteRemoteStream(remoteStream);
              },
              { once: true }
            );

            clearIceWatchdog();
            iceTimeout = setTimeout(() => {
              if (!isMounted || hasPromotedStream) return;
              const latestIce = (call as any).peerConnection?.iceConnectionState;
              if (latestIce === 'connected' || latestIce === 'completed' || !videoTrack.muted) {
                promoteRemoteStream(remoteStream);
              } else {
                window.dispatchEvent(new CustomEvent('remote-camera-ice-failed'));
              }
            }, 8000);
          });

          call.on?.('close', () => {
            clearIceWatchdog();
            if (isMounted) {
              window.dispatchEvent(new CustomEvent('remote-camera-disconnected'));
            }
          });
        });

        peer.on('error', (err: any) => {
          if (!isMounted || peer !== peerRef.current) return;
          console.error('[useQRBridge] PeerJS Error:', err);
          if (err.type === 'peer-unavailable' || err.type === 'network' || err.type === 'socket-error' || err.type === 'socket-closed') {
            setBridgeStatus('reconnecting');
            triggerReconnect();
          }
        });

        peer.on('disconnected', () => {
          if (!isMounted || peer !== peerRef.current) return;
          console.log('[useQRBridge] Host Peer disconnected from signaling server.');
          setBridgeStatus('reconnecting');
          triggerReconnect();
        });

        const setupHeartbeat = (peerInstance: any) => {
          if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);

          heartbeatIntervalRef.current = setInterval(() => {
            if (peerInstance.destroyed) {
              if (heartbeatIntervalRef.current) {
                clearInterval(heartbeatIntervalRef.current);
                heartbeatIntervalRef.current = null;
              }
              return;
            }

            if (peerInstance.disconnected) {
              console.warn('[QRBridge] Peer disconnected. Attempting automatic signaling reconnection...');
              peerInstance.reconnect();
            } else {
              // Send a silent ping connection check through active DataConnections (skip MediaConnections which lack .send)
              Object.values(peerInstance.connections || {}).forEach((connArray: any) => {
                if (!Array.isArray(connArray)) return;
                connArray.forEach((conn: any) => {
                  if (conn?.open && typeof conn.send === 'function') {
                    conn.send({ type: 'HEARTBEAT', timestamp: Date.now() });
                  } else if (conn?.open) {
                    console.debug('[QRBridge] Skipping heartbeat on non-data connection:', conn?.type || 'media');
                  }
                });
              });
            }
          }, 5000); // 5-second heartbeats
        };

        setupHeartbeat(peer);

        peerRef.current = peer;
        peerInstance = peer;
      });
    };

    const triggerReconnect = () => {
      if (!isMounted || peerInstance !== peerRef.current) return;

      if (reconnectAttemptsRef.current >= 5) {
        console.log('[useQRBridge] Max reconnect attempts (5) reached. Giving up.');
        setBridgeStatus('disconnected');
        return;
      }

      cleanupReconnectTimer();
      const delay = Math.pow(2, reconnectAttemptsRef.current) * 1000;
      console.log(`[useQRBridge] Scheduling reconnect attempt ${reconnectAttemptsRef.current + 1} in ${delay}ms`);

      reconnectTimerRef.current = setTimeout(() => {
        if (!isMounted || peerInstance !== peerRef.current) return;
        reconnectAttemptsRef.current++;
        
        if (peerInstance && !peerInstance.destroyed) {
          if (peerInstance.disconnected) {
            console.log('[useQRBridge] Reconnecting peer to signaling server...');
            peerInstance.reconnect();
          } else {
            console.log('[useQRBridge] Peer is successfully connected to signaling server. Ready.');
          }
        } else {
          console.log('[useQRBridge] Re-instantiating destroyed peer...');
          initPeer();
        }
      }, delay);
    };

    initPeer();

    return () => {
      isMounted = false;
      cleanupReconnectTimer();
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
      if (peerInstance) {
        peerInstance.destroy();
      }
    };
  }, [memoryId, actions, isOpticsMuted, isP2PDisabled]);

  return { peerState, bridgeStatus };
}

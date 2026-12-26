import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  Eraser,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Users,
  Video,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { Badge, LoadingState } from '../components/common';
import { Button } from '../components/ui/button';
import { initials } from '../lib/format';

interface Member {
  userId: string;
  role: string;
  user: { id: string; name: string; role: string; avatarUrl?: string | null };
}

interface Room {
  id: string;
  kind: string;
  name?: string | null;
  joinCode?: string | null;
  members: Member[];
}

interface Participant {
  userId: string;
  role?: string;
  socketId: string;
}

interface PeerState {
  mic: boolean;
  cam: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

interface SignalPayload {
  type: 'offer' | 'answer' | 'candidate';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface IncomingSignal {
  from: string;
  fromUserId: string;
  signal: SignalPayload;
}

const COLORS = ['#1e293b', '#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899'];
const WIDTHS = [3, 6, 12];
const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

function RemoteVideo({ stream, muted = false }: { stream: MediaStream; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className="h-full w-full object-cover" />;
}

export default function LiveSession() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();

  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasJoined, setHasJoined] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [peerStates, setPeerStates] = useState<Record<string, PeerState>>({});
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Whiteboard
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState(COLORS[5]);
  const [brushWidth, setBrushWidth] = useState(WIDTHS[1]);
  const [strokeCount, setStrokeCount] = useState(0);

  // WebRTC refs
  const localStreamRef = useRef<MediaStream | null>(null);
  const participantsRef = useRef<Participant[]>([]);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  participantsRef.current = participants;

  // ---------- Load room ----------
  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    setLoading(true);
    api
      .get(`/rooms/${roomId}`)
      .then((res) => {
        if (!cancelled) setRoom(res.data.room);
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load room'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const memberByUserId = useMemo(() => {
    const map = new Map<string, Member>();
    room?.members.forEach((m) => map.set(m.userId, m));
    return map;
  }, [room]);

  const displayName = useCallback(
    (userId: string) => memberByUserId.get(userId)?.user.name || 'Participant',
    [memberByUserId]
  );

  // ---------- Whiteboard drawing ----------
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawStroke = (stroke: Stroke) => {
      if (stroke.points.length === 0) return;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = (stroke.width / 1000) * canvas.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.beginPath();
        ctx.arc(p.x * canvas.width, p.y * canvas.height, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      stroke.points.forEach((p, i) => {
        const x = p.x * canvas.width;
        const y = p.y * canvas.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    strokesRef.current.forEach(drawStroke);
    if (currentStrokeRef.current) drawStroke(currentStrokeRef.current);
  }, []);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    currentStrokeRef.current = { points: [getPoint(e)], color, width: brushWidth };
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !currentStrokeRef.current) return;
    currentStrokeRef.current.points.push(getPoint(e));
    redraw();
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (!stroke) return;

    // Ignore accidental single-click dots with no drag and no meaning? Keep short strokes (dots) if dragged.
    if (stroke.points.length === 1) {
      // Keep the dot but avoid spamming remote on stray clicks
      redraw();
      return;
    }
    strokesRef.current = [...strokesRef.current, stroke];
    setStrokeCount(strokesRef.current.length);
    redraw();
    if (socket && roomId) {
      socket.emit('wb:stroke', { roomId, stroke });
    }
  };

  const clearBoard = () => {
    strokesRef.current = [];
    currentStrokeRef.current = null;
    setStrokeCount(0);
    redraw();
    if (socket && roomId) {
      socket.emit('wb:clear', { roomId });
    }
  };

  // Realtime whiteboard listeners
  useEffect(() => {
    if (!socket) return;
    const onStroke = (data: { stroke?: Stroke }) => {
      const stroke = data?.stroke;
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return;
      strokesRef.current = [...strokesRef.current, stroke];
      setStrokeCount(strokesRef.current.length);
      redraw();
    };
    const onClear = () => {
      strokesRef.current = [];
      currentStrokeRef.current = null;
      setStrokeCount(0);
      redraw();
    };
    socket.on('wb:stroke', onStroke);
    socket.on('wb:clear', onClear);
    return () => {
      socket.off('wb:stroke', onStroke);
      socket.off('wb:clear', onClear);
    };
  }, [socket, redraw]);

  // ---------- WebRTC mesh ----------
  const sendSignal = useCallback(
    (toSocketId: string, signal: SignalPayload) => {
      if (!socket || !roomId) return;
      socket.emit('call:signal', { toSocketId, roomId, signal });
    },
    [socket, roomId]
  );

  const attachLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      const alreadyAdded = pc.getSenders().some((sender) => sender.track === track);
      if (!alreadyAdded) pc.addTrack(track, stream);
    });
  }, []);

  const createPeer = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peerConnectionsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(peerId, { type: 'candidate', candidate: event.candidate.toJSON() });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0];
        if (!stream) return;
        setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // Ignore unsupported restart
          }
        }
      };

      attachLocalTracks(pc);
      peerConnectionsRef.current.set(peerId, pc);
      return pc;
    },
    [attachLocalTracks, sendSignal]
  );

  const flushCandidates = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingCandidatesRef.current.get(peerId);
    if (!queued || queued.length === 0) return;
    pendingCandidatesRef.current.delete(peerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale candidates
      }
    }
  }, []);

  const negotiateWith = useCallback(
    async (peerId: string) => {
      try {
        const pc = createPeer(peerId);
        attachLocalTracks(pc);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal(peerId, { type: 'offer', sdp: { type: offer.type, sdp: offer.sdp } });
      } catch {
        // Negotiation will be retried when media starts
      }
    },
    [attachLocalTracks, createPeer, sendSignal]
  );

  const handleSignal = useCallback(
    async (payload: IncomingSignal) => {
      const { from, signal } = payload;
      if (!from || !signal) return;
      try {
        const pc = createPeer(from);

        if (signal.type === 'offer' && signal.sdp) {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setLocalDescription({ type: 'rollback' });
          }
          await pc.setRemoteDescription(signal.sdp);
          attachLocalTracks(pc);
          await flushCandidates(from, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal(from, { type: 'answer', sdp: { type: answer.type, sdp: answer.sdp } });
          return;
        }

        if (signal.type === 'answer' && signal.sdp) {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(signal.sdp);
            await flushCandidates(from, pc);
          }
          return;
        }

        if (signal.type === 'candidate' && signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(signal.candidate).catch(() => undefined);
          } else {
            const queued = pendingCandidatesRef.current.get(from) || [];
            queued.push(signal.candidate);
            pendingCandidatesRef.current.set(from, queued);
          }
        }
      } catch {
        // Ignore transient signaling errors
      }
    },
    [attachLocalTracks, createPeer, flushCandidates, sendSignal]
  );

  // Call listeners
  useEffect(() => {
    if (!socket || !roomId) return;

    const onParticipants = (list: Participant[]) => {
      const others = (list || []).filter((p) => p.socketId !== socket.id);
      setParticipants(others);
      // Deterministic initiator: lower socket id initiates, avoiding glare
      if (socket.id) {
        others.forEach((p) => {
          if (socket.id! < p.socketId) {
            void negotiateWith(p.socketId);
          }
        });
      }
    };

    const onUserJoined = (p: Participant & { socketId?: string }) => {
      if (!p?.socketId || p.socketId === socket.id) return;
      const participant: Participant = {
        socketId: p.socketId,
        userId: p.userId,
        role: p.role,
      };
      setParticipants((prev) =>
        prev.some((item) => item.socketId === participant.socketId) ? prev : [...prev, participant]
      );
      if (socket.id && socket.id < p.socketId) {
        void negotiateWith(p.socketId);
      }
    };

    const onUserLeft = (data: { socketId?: string }) => {
      const id = data?.socketId;
      if (!id) return;
      setParticipants((prev) => prev.filter((p) => p.socketId !== id));
      setPeerStates((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      const pc = peerConnectionsRef.current.get(id);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
        peerConnectionsRef.current.delete(id);
      }
      pendingCandidatesRef.current.delete(id);
    };

    const onState = (data: { socketId: string; userId: string; mic: boolean; cam: boolean }) => {
      if (!data?.socketId) return;
      setPeerStates((prev) => ({ ...prev, [data.socketId]: { mic: data.mic, cam: data.cam } }));
    };

    const onSignal = (payload: IncomingSignal) => {
      void handleSignal(payload);
    };

    socket.on('call:participants', onParticipants);
    socket.on('call:user-joined', onUserJoined);
    socket.on('call:user-left', onUserLeft);
    socket.on('call:state', onState);
    socket.on('call:signal', onSignal);

    return () => {
      socket.off('call:participants', onParticipants);
      socket.off('call:user-joined', onUserJoined);
      socket.off('call:user-left', onUserLeft);
      socket.off('call:state', onState);
      socket.off('call:signal', onSignal);
    };
  }, [socket, roomId, handleSignal, negotiateWith]);

  // Join the call room once joined
  useEffect(() => {
    if (!socket || !roomId || !hasJoined) return;
    const join = () => socket.emit('call:join', { roomId });
    if (socket.connected) join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
    };
  }, [socket, roomId, hasJoined]);

  // Broadcast media state
  useEffect(() => {
    if (!socket || !roomId || !hasJoined) return;
    socket.emit('call:state', { roomId, mic: micOn, cam: camOn });
  }, [socket, roomId, hasJoined, micOn, camOn]);

  // Local video element stream binding
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  const negotiateWithAll = useCallback(
    (list: Participant[]) => {
      list.forEach((p) => {
        if (p.socketId !== socket?.id) {
          void negotiateWith(p.socketId);
        }
      });
    },
    [negotiateWith, socket]
  );

  const stopLocalMedia = useCallback(() => {
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    localStreamRef.current = null;
    setLocalStream(null);
    setMicOn(false);
    setCamOn(false);
  }, []);

  const closeAllPeers = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
    });
    peerConnectionsRef.current.clear();
    pendingCandidatesRef.current.clear();
    setRemoteStreams({});
    setParticipants([]);
    setPeerStates({});
  }, []);

  const cleanupSession = useCallback(() => {
    if (socket && roomId) {
      socket.emit('call:leave', roomId);
    }
    closeAllPeers();
    stopLocalMedia();
    setHasJoined(false);
  }, [socket, roomId, closeAllPeers, stopLocalMedia]);

  // Cleanup on unmount or room change
  useEffect(() => {
    return () => {
      if (socket) {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        if (roomId) socket.emit('call:leave', roomId);
      }
      peerConnectionsRef.current.forEach((pc) => {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      });
      peerConnectionsRef.current.clear();
      pendingCandidatesRef.current.clear();
      const stream = localStreamRef.current;
      if (stream) stream.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    };
  }, [socket, roomId]);

  const startMedia = useCallback(async () => {
    if (localStreamRef.current) return;
    setMediaBusy(true);
    setMediaError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Media devices are not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      setLocalStream(stream);
      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;
      setCamOn(hasVideo);
      setMicOn(hasAudio);
      // Re-negotiate with everyone now that we have tracks
      negotiateWithAll(participantsRef.current);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Camera or microphone permission was denied.';
      setMediaError(message);
    } finally {
      setMediaBusy(false);
    }
  }, [negotiateWithAll]);

  const handleJoin = async () => {
    setHasJoined(true);
    await startMedia();
  };

  const handleLeave = () => {
    cleanupSession();
    navigate(`/chat/${roomId}`);
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) {
      void startMedia();
      return;
    }
    const next = !micOn;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicOn(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) {
      void startMedia();
      return;
    }
    const next = !camOn;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setCamOn(next);
  };

  const roomTitle = room?.name || (room?.kind === 'DIRECT' ? 'Direct session' : 'Study session');

  if (loading) return <LoadingState label="Loading live session..." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={roomId ? `/chat/${roomId}` : '/chat'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Back to chat
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Radio className="h-6 w-6 text-primary" /> {roomTitle}
            <Badge tone={isConnected ? 'green' : 'amber'}>{isConnected ? 'Connected' : 'Connecting...'}</Badge>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasJoined ? (
            <Button variant="destructive" onClick={handleLeave}>
              <PhoneOff className="mr-1.5 h-4 w-4" /> Leave session
            </Button>
          ) : (
            <Button onClick={handleJoin} disabled={!isConnected}>
              <Video className="mr-1.5 h-4 w-4" /> Join live session
            </Button>
          )}
        </div>
      </div>

      {/* Lobby */}
      {!hasJoined && (
        <div className="flex flex-col items-start justify-between gap-4 border-l-4 border-l-[hsl(var(--teal))] bg-card p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-foreground">You're in the lobby</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Join the session to share your camera and microphone with room members. You can always
              turn them off, and the shared whiteboard works even without a camera.
            </p>
          </div>
          <Button onClick={handleJoin} disabled={!isConnected || mediaBusy} size="lg">
            <Video className="mr-1.5 h-4 w-4" />
            {mediaBusy ? 'Starting...' : 'Join now'}
          </Button>
        </div>
      )}

      {mediaError && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
          {mediaError} You can still use the whiteboard and see other participants.
        </div>
      )}

      {/* Video tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* Local tile */}
        <div className="relative aspect-video overflow-hidden border bg-slate-900">
          {localStream && camOn ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full scale-x-[-1] object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-300">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-primary text-xl font-bold text-primary-foreground">
                {initials(user?.name)}
              </div>
              <p className="text-xs">{localStream ? 'Camera off' : hasJoined ? 'Camera not started' : 'Camera preview'}</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-xs text-white">
            <span className="font-medium">You ({user?.name})</span>
            <div className="flex items-center gap-1.5">
              {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5 text-red-400" />}
              {camOn ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5 text-red-400" />}
            </div>
          </div>
          {hasJoined && (
            <div className="absolute right-2 top-2 flex gap-1.5">
              <button
                type="button"
                onClick={toggleMic}
                className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition ${
                  micOn ? 'bg-white/90 text-slate-900 hover:bg-white' : 'bg-red-500 text-white hover:bg-red-600'
                }`}
                title={micOn ? 'Mute microphone' : 'Unmute microphone'}
              >
                {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                disabled={mediaBusy}
                className={`flex h-9 w-9 items-center justify-center rounded-full shadow transition ${
                  camOn ? 'bg-white/90 text-slate-900 hover:bg-white' : 'bg-red-500 text-white hover:bg-red-600'
                }`}
                title={camOn ? 'Turn camera off' : 'Turn camera on'}
              >
                {camOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
              </button>
            </div>
          )}
        </div>

        {/* Remote tiles */}
        {participants.map((p) => {
          const stream = remoteStreams[p.socketId];
          const state = peerStates[p.socketId];
          return (
            <div key={p.socketId} className="relative aspect-video overflow-hidden border bg-slate-900">
              {stream ? (
                <RemoteVideo stream={stream} />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-300">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-[hsl(var(--teal))] text-xl font-bold text-slate-950">
                    {initials(displayName(p.userId))}
                  </div>
                  <p className="text-xs">{hasJoined ? 'Connecting video...' : 'Not connected yet'}</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-xs text-white">
                <span className="truncate font-medium">
                  {displayName(p.userId)}
                  {p.role === 'MENTOR' ? ' · Mentor' : p.role === 'ADMIN' ? ' · Admin' : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  {state && (state.mic ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5 text-red-400" />)}
                  {state && (state.cam ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5 text-red-400" />)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        {/* Whiteboard */}
        <div className="overflow-hidden border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Shared whiteboard</span>
              <div className="flex items-center gap-1 rounded-full border px-2 py-1">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-5 w-5 rounded-full transition ${color === c ? 'ring-2 ring-primary ring-offset-1 ring-offset-card' : ''}`}
                    style={{ backgroundColor: c }}
                    title={`Pen color ${c}`}
                    aria-label={`Pen color ${c}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-full border px-2 py-1">
                {WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setBrushWidth(w)}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                      brushWidth === w ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-accent'
                    }`}
                    title={`Brush size ${w}`}
                    aria-label={`Brush size ${w}`}
                  >
                    <span className="rounded-full bg-current" style={{ width: Math.max(3, w * 0.9), height: Math.max(3, w * 0.9) }} />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-muted-foreground sm:inline">{strokeCount} strokes</span>
              <Button size="sm" variant="outline" onClick={clearBoard}>
                <Eraser className="mr-1.5 h-3.5 w-3.5" /> Clear
              </Button>
            </div>
          </div>
          <div className="bg-secondary p-3">
            <canvas
              ref={canvasRef}
              width={1000}
              height={560}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onPointerLeave={finishStroke}
              className="block aspect-[1000/560] w-full cursor-crosshair touch-none border bg-white"
            />
          </div>
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            Draw with your mouse, pen or finger. Strokes are synced live with everyone in the session.
          </p>
        </div>

        {/* Participants */}
        <div className="border bg-card">
          <div className="flex items-center justify-between border-b p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Users className="h-4 w-4 text-primary" /> Participants
            </h2>
            <Badge tone="gray">{participants.length + (hasJoined ? 1 : 0)}</Badge>
          </div>
          <div className="thin-scroll max-h-[440px] space-y-2 overflow-y-auto p-3">
            {/* Self */}
            <div className="flex items-center gap-3 rounded-lg bg-muted/40 p-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {initials(user?.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{user?.name} (you)</p>
                <p className="text-xs text-muted-foreground">{hasJoined ? 'In call' : 'In lobby'}</p>
              </div>
              {hasJoined && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-red-400" />}
                  {camOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4 text-red-400" />}
                </div>
              )}
            </div>

            {room?.members
              .filter((m) => m.userId !== user?.id)
              .map((member) => {
                const participant = participants.find((p) => p.userId === member.userId);
                const state = participant ? peerStates[participant.socketId] : undefined;
                return (
                  <div key={member.userId} className="flex items-center gap-3 rounded-lg p-2.5">
                    <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[hsl(var(--teal))] text-xs font-bold text-slate-950">
                      {initials(member.user.name)}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card ${
                          participant ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{member.user.name}</p>
                      <p className="text-xs capitalize text-muted-foreground">
                        {member.user.role.toLowerCase()} · {participant ? 'In call' : 'Room member'}
                      </p>
                    </div>
                    {participant && state && (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        {state.mic ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-red-400" />}
                        {state.cam ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4 text-red-400" />}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          {room?.joinCode && (
            <div className="border-t p-3 text-xs text-muted-foreground">
              Invite others with room code{' '}
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-semibold tracking-wider text-foreground">
                {room.joinCode}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

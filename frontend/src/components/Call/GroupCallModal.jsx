import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from '../../contexts/SocketContext';
import { useAuth } from '../../contexts/AuthContext';
import Avatar from '../common/Avatar';
import { FiPhoneOff, FiMic, FiMicOff, FiVideo, FiVideoOff, FiUsers } from 'react-icons/fi';
import { formatDuration } from '../../utils/dateUtils';
import clsx from 'clsx';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    // Agrega un servidor TURN para mejor conectividad en NATs:
    // { urls: 'turn:tu-servidor-turn.com:3478', username: 'user', credential: 'pass' },
  ],
};

/**
 * GroupCallModal — llamada grupal con WebRTC mesh topology.
 *
 * Props:
 *  - callInfo: { callId, conversationId, type, groupName, isInitiator }
 *    Para llamada entrante: { callId, conversationId, type, groupName, callerId, callerName, callerAvatar }
 *  - onEnd: () => void
 */
export default function GroupCallModal({ callInfo, incomingGroupCall, onEnd }) {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [status, setStatus] = useState(incomingGroupCall ? 'incoming' : 'connecting');
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [peers, setPeers] = useState({}); // peerId -> { name, avatar, stream }

  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const pcsRef = useRef({}); // peerId -> RTCPeerConnection
  const timerRef = useRef(null);
  const ringtoneRef = useRef(null);

  const callId = callInfo?.callId || incomingGroupCall?.callId;
  const isVideo = (callInfo?.type || incomingGroupCall?.type) === 'video';
  const groupName = callInfo?.groupName || incomingGroupCall?.groupName || 'Grupo';

  // ─── Ringtone ─────────────────────────────────────────────
  useEffect(() => {
    if (status !== 'incoming') return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const ring = () => {
        if (!ringtoneRef.current) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(480, ctx.currentTime);
        osc.frequency.setValueAtTime(440, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.4);
      };
      ring();
      ringtoneRef.current = setInterval(ring, 1200);
    } catch {}
    return () => { clearInterval(ringtoneRef.current); ringtoneRef.current = null; };
  }, [status]);

  // ─── Obtener stream local ─────────────────────────────────
  const getLocalStream = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    return stream;
  }, [isVideo]);

  // ─── Crear PeerConnection con un peer ─────────────────────
  const createPC = useCallback((peerId, peerInfo) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcsRef.current[peerId] = pc;

    // Agregar tracks locales
    localStreamRef.current?.getTracks().forEach(t => pc.addTrack(t, localStreamRef.current));

    // Recibir stream remoto
    pc.ontrack = ({ streams }) => {
      setPeers(prev => ({
        ...prev,
        [peerId]: { ...prev[peerId], stream: streams[0], ...peerInfo },
      }));
    };

    // ICE candidates
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket?.emit('call:group-ice', { callId, targetPeerId: peerId, candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        setPeers(prev => {
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
        pc.close();
        delete pcsRef.current[peerId];
      }
    };

    return pc;
  }, [socket, callId]);

  // ─── Handlers socket ──────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // Nuevos peers se unieron (recibo lista de peers al hacer join)
    const onGroupJoined = async ({ callId: cId, peers: peerIds }) => {
      if (cId !== callId) return;
      setStatus('connected');
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000);
      // Para cada peer existente, crear offer
      for (const peerId of peerIds) {
        const pc = createPC(peerId, {});
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:group-offer', { callId, targetPeerId: peerId, sdp: offer });
      }
    };

    // Alguien se unió mientras ya estamos en la llamada
    const onPeerJoined = ({ callId: cId, peerId, peerName, peerAvatar }) => {
      if (cId !== callId) return;
      setPeers(prev => ({ ...prev, [peerId]: { name: peerName, avatar: peerAvatar, stream: null } }));
      // Crear PC; el peer nuevo enviará offer
    };

    // Recibir offer de un peer
    const onGroupOffer = async ({ callId: cId, sdp, senderId }) => {
      if (cId !== callId) return;
      let pc = pcsRef.current[senderId];
      if (!pc) pc = createPC(senderId, {});
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:group-answer', { callId, targetPeerId: senderId, sdp: answer });
    };

    // Recibir answer
    const onGroupAnswer = async ({ callId: cId, sdp, senderId }) => {
      if (cId !== callId) return;
      const pc = pcsRef.current[senderId];
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    };

    // ICE candidate
    const onGroupIce = async ({ callId: cId, candidate, senderId }) => {
      if (cId !== callId) return;
      const pc = pcsRef.current[senderId];
      if (pc?.remoteDescription) {
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
      }
    };

    // Peer salió
    const onPeerLeft = ({ callId: cId, peerId }) => {
      if (cId !== callId) return;
      pcsRef.current[peerId]?.close();
      delete pcsRef.current[peerId];
      setPeers(prev => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
    };

    socket.on('call:group-joined', onGroupJoined);
    socket.on('call:group-peer-joined', onPeerJoined);
    socket.on('call:group-offer', onGroupOffer);
    socket.on('call:group-answer', onGroupAnswer);
    socket.on('call:group-ice', onGroupIce);
    socket.on('call:group-peer-left', onPeerLeft);

    return () => {
      socket.off('call:group-joined', onGroupJoined);
      socket.off('call:group-peer-joined', onPeerJoined);
      socket.off('call:group-offer', onGroupOffer);
      socket.off('call:group-answer', onGroupAnswer);
      socket.off('call:group-ice', onGroupIce);
      socket.off('call:group-peer-left', onPeerLeft);
    };
  }, [socket, callId, createPC]);

  // ─── Iniciar llamada (si somos el iniciador) ──────────────
  useEffect(() => {
    if (incomingGroupCall) return; // esperar aceptar
    (async () => {
      try {
        await getLocalStream();
        socket?.emit('call:group-start', {
          conversationId: callInfo.conversationId,
          type: callInfo.type,
        });
        setStatus('calling');
      } catch {
        handleLeave();
      }
    })();
  }, []); // eslint-disable-line

  // ─── Acciones del usuario ─────────────────────────────────
  const handleAccept = async () => {
    clearInterval(ringtoneRef.current);
    ringtoneRef.current = null;
    setStatus('connecting');
    try {
      await getLocalStream();
      socket?.emit('call:group-join', { callId });
    } catch {
      handleLeave();
    }
  };

  const handleReject = () => {
    clearInterval(ringtoneRef.current);
    ringtoneRef.current = null;
    onEnd();
  };

  const handleLeave = () => {
    socket?.emit('call:group-leave', { callId });
    cleanup();
    onEnd();
  };

  const cleanup = () => {
    clearInterval(ringtoneRef.current);
    clearInterval(timerRef.current);
    Object.values(pcsRef.current).forEach(pc => pc.close());
    pcsRef.current = {};
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
  };

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setIsMuted(!track.enabled); }
  };

  const toggleVideo = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) { track.enabled = !track.enabled; setIsVideoOff(!track.enabled); }
  };

  const peerList = Object.entries(peers);

  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-95 flex flex-col items-center justify-center">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2 text-white">
          <FiUsers size={18} />
          <span className="font-semibold">{groupName}</span>
        </div>
        {status === 'connected' && (
          <span className="text-green-400 font-mono text-sm">{formatDuration(duration)}</span>
        )}
      </div>

      {/* Estado */}
      {status === 'incoming' && (
        <div className="text-center text-white mb-8">
          <div className="text-5xl mb-4">👥</div>
          <h2 className="text-2xl font-bold">{incomingGroupCall?.callerName}</h2>
          <p className="text-gray-300 mt-1">Llamada grupal entrante — {groupName}</p>
          <p className="text-gray-400 text-sm mt-1">{isVideo ? '📹 Video' : '📞 Audio'}</p>
        </div>
      )}

      {(status === 'calling' || status === 'connecting') && peerList.length === 0 && (
        <div className="text-center text-white mb-8">
          <div className="text-5xl mb-4 animate-pulse">📞</div>
          <p className="text-gray-300">{status === 'calling' ? 'Iniciando llamada grupal...' : 'Conectando...'}</p>
        </div>
      )}

      {/* Grid de peers */}
      {peerList.length > 0 && (
        <div className={clsx(
          'grid gap-3 w-full max-w-3xl px-4 mb-4',
          peerList.length === 1 ? 'grid-cols-1' :
          peerList.length <= 4 ? 'grid-cols-2' : 'grid-cols-3'
        )}>
          {peerList.map(([peerId, peer]) => (
            <div key={peerId} className="bg-gray-800 rounded-2xl overflow-hidden relative aspect-video flex items-center justify-center">
              {peer.stream && isVideo ? (
                <PeerVideo stream={peer.stream} />
              ) : (
                <Avatar src={peer.avatar} name={peer.name || peerId} size="lg" />
              )}
              <div className="absolute bottom-2 left-2 text-white text-xs bg-black bg-opacity-50 px-2 py-0.5 rounded-full">
                {peer.name || 'Participante'}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Video local (miniatura) */}
      {isVideo && status !== 'incoming' && (
        <video
          ref={localVideoRef}
          autoPlay playsInline muted
          className="absolute bottom-24 right-4 w-24 h-32 object-cover rounded-xl border-2 border-white shadow-lg"
        />
      )}

      {/* Controles */}
      <div className="absolute bottom-8 flex items-center gap-5">
        {status === 'incoming' ? (
          <>
            <button onClick={handleReject} className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-xl transition-colors">
              <FiPhoneOff className="text-white text-2xl" />
            </button>
            <button onClick={handleAccept} className="w-14 h-14 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center shadow-xl transition-colors animate-bounce">
              <FiUsers className="text-white text-xl" />
            </button>
          </>
        ) : (
          <>
            <button
              onClick={toggleMute}
              className={clsx('w-12 h-12 rounded-full flex items-center justify-center transition-colors',
                isMuted ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
              )}
            >
              {isMuted ? <FiMicOff className="text-white text-lg" /> : <FiMic className="text-white text-lg" />}
            </button>
            {isVideo && (
              <button
                onClick={toggleVideo}
                className={clsx('w-12 h-12 rounded-full flex items-center justify-center transition-colors',
                  isVideoOff ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
                )}
              >
                {isVideoOff ? <FiVideoOff className="text-white text-lg" /> : <FiVideo className="text-white text-lg" />}
              </button>
            )}
            <button onClick={handleLeave} className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-xl transition-colors">
              <FiPhoneOff className="text-white text-2xl" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Helper: monta el stream de video de un peer en un video element
function PeerVideo({ stream }) {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);
  return <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />;
}

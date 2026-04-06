import { useState, useEffect, useRef } from 'react';
import { useSocket } from '../../contexts/SocketContext';
import Avatar from '../common/Avatar';
import { FiPhone, FiPhoneOff, FiVideo, FiVideoOff, FiMic, FiMicOff } from 'react-icons/fi';
import { formatDuration } from '../../utils/dateUtils';
import clsx from 'clsx';

// Flujo correcto WebRTC:
// 1. Llamante emite call:initiate  →  receptor recibe call:incoming
// 2. Receptor acepta  →  emite call:accept  →  llamante recibe call:accepted
// 3. Llamante crea offer  →  emite call:offer  →  receptor recibe call:offer
// 4. Receptor crea answer  →  emite call:sdp-answer  →  llamante recibe call:sdp-answer
// 5. Ambos intercambian ICE candidates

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

export default function CallModal({ callState, incomingCall, onEnd }) {
  const { socket } = useSocket();
  const [status, setStatus] = useState(callState ? 'calling' : 'incoming');
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const timerRef = useRef(null);
  const ringtoneRef = useRef(null);
  const pendingCandidatesRef = useRef([]);

  const isVideo = (callState?.type || incomingCall?.type) === 'video';
  const targetUser = callState?.targetUser || null;

  // ─── Ringtone Web Audio ───────────────────────────────────
  const startRingtone = () => {
    stopRingtone();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      let ringCount = 0;
      const ring = () => {
        if (!ringtoneRef.current) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        // Tono de llamada: dos pulsos
        osc.frequency.setValueAtTime(480, ctx.currentTime);
        osc.frequency.setValueAtTime(440, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.setValueAtTime(0.5, ctx.currentTime + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.4);
      };
      ring();
      ringtoneRef.current = setInterval(ring, 1200);
    } catch {}
  };

  const stopRingtone = () => {
    clearInterval(ringtoneRef.current);
    ringtoneRef.current = null;
  };

  // Iniciar/detener ringtone según estado
  useEffect(() => {
    if (status === 'incoming' || status === 'calling') {
      startRingtone();
    } else {
      stopRingtone();
    }
    return stopRingtone;
  }, [status]); // eslint-disable-line

  // ─── Limpieza ────────────────────────────────────────────
  const cleanup = () => {
    stopRingtone();
    clearInterval(timerRef.current);
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current = null;
    pendingCandidatesRef.current = [];
  };

  // ─── Obtener stream local ─────────────────────────────────
  const getLocalStream = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    return stream;
  };

  // ─── Crear PeerConnection ─────────────────────────────────
  const createPC = (stream, targetUserId) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    stream.getTracks().forEach(t => pc.addTrack(t, stream));

    pc.ontrack = ({ streams }) => {
      if (isVideo && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = streams[0];
        remoteVideoRef.current.play().catch(() => {});
      } else if (!isVideo && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = streams[0];
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && targetUserId) {
        socket?.emit('call:ice-candidate', { targetUserId, candidate });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatus('connected');
        timerRef.current = setInterval(() => setDuration(d => d + 1), 1000);
      }
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        handleEndCall();
      }
    };

    return pc;
  };

  // ─── Handlers de socket ───────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // ── Llamante: receptor aceptó → crear y enviar offer ──
    const onCallAccepted = async ({ calleeId }) => {
      setStatus('connecting');
      try {
        const stream = await getLocalStream();
        const pc = createPC(stream, calleeId);
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: isVideo });
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { targetUserId: calleeId, sdp: offer });
      } catch (err) {
        console.error('Error creando offer:', err);
        handleEndCall();
      }
    };

    // ── Receptor: recibe offer del llamante → crear answer ──
    const onCallOffer = async ({ sdp, callerId }) => {
      setStatus('connecting');
      try {
        let stream = localStreamRef.current;
        if (!stream) stream = await getLocalStream();
        const pc = createPC(stream, callerId);
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('call:sdp-answer', { callerId, sdp: answer });
      } catch (err) {
        console.error('Error creando answer:', err);
        handleEndCall();
      }
    };

    // ── Llamante: recibe answer del receptor ──
    const onSdpAnswer = async ({ sdp }) => {
      try {
        await pcRef.current?.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingCandidates();
      } catch (err) {
        console.error('Error setRemoteDescription answer:', err);
      }
    };

    // ── ICE candidate (buffer until remote description is set) ──
    const onIceCandidate = async ({ candidate }) => {
      try {
        if (pcRef.current?.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          pendingCandidatesRef.current.push(candidate);
        }
      } catch {}
    };

    const flushPendingCandidates = async () => {
      for (const c of pendingCandidatesRef.current) {
        await pcRef.current?.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      pendingCandidatesRef.current = [];
    };

    // ── Llamada rechazada ──
    const onCallAnswered = ({ accepted }) => {
      if (!accepted) { setStatus('rejected'); setTimeout(onEnd, 2500); }
    };
    const onCallRejected = () => { setStatus('rejected'); setTimeout(onEnd, 2500); };
    const onCallEnded = ({ duration: d }) => {
      setDuration(d ?? duration);
      setStatus('ended');
      cleanup();
      setTimeout(onEnd, 2500);
    };
    const onUserOffline = () => { setStatus('rejected'); setTimeout(onEnd, 2500); };

    socket.on('call:accepted', onCallAccepted);
    socket.on('call:offer', onCallOffer);
    socket.on('call:sdp-answer', onSdpAnswer);
    socket.on('call:ice-candidate', onIceCandidate);
    socket.on('call:answered', onCallAnswered);
    socket.on('call:rejected', onCallRejected);
    socket.on('call:ended', onCallEnded);
    socket.on('call:user-offline', onUserOffline);

    return () => {
      socket.off('call:accepted', onCallAccepted);
      socket.off('call:offer', onCallOffer);
      socket.off('call:sdp-answer', onSdpAnswer);
      socket.off('call:ice-candidate', onIceCandidate);
      socket.off('call:answered', onCallAnswered);
      socket.off('call:rejected', onCallRejected);
      socket.off('call:ended', onCallEnded);
      socket.off('call:user-offline', onUserOffline);
    };
  }, [socket]); // eslint-disable-line

  // ─── Acciones del usuario ─────────────────────────────────

  // Receptor acepta → solo notifica, el llamante crea el offer
  const handleAccept = async () => {
    setStatus('connecting');
    try {
      // Pre-obtener stream mientras se negocia
      await getLocalStream();
      socket?.emit('call:accept', { callerId: incomingCall.callerId });
    } catch (err) {
      console.error('Error al aceptar:', err);
      handleReject();
    }
  };

  const handleReject = () => {
    socket?.emit('call:answer', { callerId: incomingCall?.callerId, accepted: false });
    cleanup();
    onEnd();
  };

  const handleEndCall = () => {
    const targetId = targetUser?._id || incomingCall?.callerId;
    if (targetId) socket?.emit('call:end', { targetUserId: targetId, duration });
    cleanup();
    onEnd();
  };

  const toggleMute = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setIsMuted(!track.enabled); }
  };

  const toggleVideo = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) { track.enabled = !track.enabled; setIsVideoOff(!track.enabled); }
  };

  // ─── UI ───────────────────────────────────────────────────
  const displayUser = targetUser || (incomingCall
    ? { fullName: incomingCall.callerName, avatar: incomingCall.callerAvatar }
    : null);

  const statusLabel = {
    calling: 'Llamando...',
    incoming: isVideo ? '📹 Videollamada entrante' : '📞 Llamada entrante',
    connecting: 'Conectando...',
    connected: formatDuration(duration),
    rejected: 'Llamada rechazada',
    ended: 'Llamada terminada',
  }[status] || '';

  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-90 flex items-center justify-center">
      <div className={clsx(
        'relative bg-gray-900 rounded-2xl overflow-hidden shadow-2xl',
        isVideo ? 'w-full max-w-2xl h-[500px]' : 'w-80'
      )}>
        {/* Audio remoto para llamadas de voz */}
        {!isVideo && <audio ref={remoteAudioRef} autoPlay />}

        {/* Video remoto (fondo) */}
        {isVideo && (
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
        )}

        {/* Overlay */}
        <div className={clsx(
          'flex flex-col items-center',
          isVideo ? 'absolute inset-0 bg-black bg-opacity-50 p-6' : 'p-10'
        )}>
          {/* Info del usuario */}
          <div className="flex-1 flex flex-col items-center justify-center">
            <Avatar src={displayUser?.avatar} name={displayUser?.fullName || ''} size="xl" />
            <h3 className="text-white text-xl font-bold mt-4">{displayUser?.fullName}</h3>
            <p className={clsx('text-sm mt-1', status === 'connected' ? 'text-green-400' : 'text-gray-300')}>
              {statusLabel}
            </p>
          </div>

          {/* Video local (miniatura) */}
          {isVideo && (
            <video
              ref={localVideoRef} autoPlay playsInline muted
              className="absolute bottom-24 right-4 w-24 h-32 object-cover rounded-xl border-2 border-white shadow-lg"
            />
          )}

          {/* Controles */}
          <div className="flex items-center gap-5 pb-2">
            {status === 'incoming' ? (
              <>
                <button
                  onClick={handleReject}
                  className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-xl transition-colors"
                >
                  <FiPhoneOff className="text-white text-2xl" />
                </button>
                <button
                  onClick={handleAccept}
                  className="w-14 h-14 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center shadow-xl transition-colors"
                >
                  <FiPhone className="text-white text-2xl" />
                </button>
              </>
            ) : (
              <>
                {['connected', 'connecting'].includes(status) && (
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
                  </>
                )}
                <button
                  onClick={handleEndCall}
                  className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center shadow-xl transition-colors"
                >
                  <FiPhoneOff className="text-white text-2xl" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

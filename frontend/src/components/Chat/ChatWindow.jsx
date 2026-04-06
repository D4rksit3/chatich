import { useState, useEffect, useRef, useCallback } from 'react';
import { useChat } from '../../contexts/ChatContext';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';
import GroupInfo from '../Group/GroupInfo';
import Avatar from '../common/Avatar';
import CallModal from '../Call/CallModal';
import GroupCallModal from '../Call/GroupCallModal';
import { messagesAPI, conversationsAPI } from '../../services/api';
import { formatLastSeen } from '../../utils/dateUtils';
import { FiPhone, FiVideo, FiSearch, FiInfo, FiArrowLeft, FiMicOff, FiMic, FiX, FiChevronUp, FiChevronDown, FiArrowDown } from 'react-icons/fi';
import clsx from 'clsx';
import toast from 'react-hot-toast';

const MESSAGES_PER_PAGE = 50;

export default function ChatWindow({ onBack }) {
  const { activeConversation, messages, sendMessage, sendTyping, setMessages, isOnline, setActiveConversation, setConversations } = useChat();
  const { user, hasPermission } = useAuth();
  const { socket } = useSocket();
  const [replyTo, setReplyTo] = useState(null);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [callState, setCallState] = useState(null);
  const [groupCallState, setGroupCallState] = useState(null);
  const [typingList, setTypingList] = useState([]);
  const [silencing, setSilencing] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentMatchIdx, setCurrentMatchIdx] = useState(0);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const messageRefs = useRef({});
  const { typingUsers } = useChat();
  const [uploadProgress, setUploadProgress] = useState(null);

  const conv = activeConversation;
  const convMessages = messages[conv?._id] || [];

  // Obtener info del otro participante (en directo)
  const otherParticipant = conv?.type === 'direct'
    ? conv.participants?.find(p => p.user?._id !== user?._id)?.user
    : null;

  const isGroup = conv?.type === 'group';
  const convName = isGroup ? conv?.name : otherParticipant?.fullName || 'Usuario';
  const convAvatar = isGroup ? conv?.avatar : otherParticipant?.avatar;
  const convStatus = otherParticipant?.status;
  const myParticipant = conv?.participants?.find(p => p.user?._id === user?._id);
  const searchMatches = searchQuery
    ? convMessages
        .filter(m => m.type === 'text' && !m.isDeleted && m.content?.toLowerCase().includes(searchQuery.toLowerCase()))
        .map(m => m._id)
    : [];

  // Scroll al primer resultado cuando cambia la búsqueda
  useEffect(() => {
    if (!searchQuery || searchMatches.length === 0) return;
    setCurrentMatchIdx(0);
    setTimeout(() => {
      messageRefs.current[searchMatches[0]]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  }, [searchQuery]); // eslint-disable-line

  const navigateMatch = useCallback((dir) => {
    const total = searchMatches.length;
    if (total === 0) return;
    const next = (currentMatchIdx + dir + total) % total;
    setCurrentMatchIdx(next);
    messageRefs.current[searchMatches[next]]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [searchMatches, currentMatchIdx]);

  // Typing indicator
  useEffect(() => {
    if (!conv?._id) return;
    const typers = Object.values(typingUsers[conv._id] || {})
      .filter(u => u._id !== user?._id);
    setTypingList(typers);
  }, [typingUsers, conv?._id, user?._id]);

  // Scroll al fondo al cargar mensajes nuevos (solo cuando llega un mensaje nuevo al final, no al cargar antiguos)
  const lastMsgId = convMessages[convMessages.length - 1]?._id;
  useEffect(() => {
    if (!loadingMore) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [lastMsgId, conv?._id]);

  // Marcar como leído al abrir/enfocar
  useEffect(() => {
    if (!conv?._id || !convMessages.length) return;
    const lastMsg = convMessages[convMessages.length - 1];
    if (lastMsg && lastMsg.sender?._id !== user?._id) {
      messagesAPI.markAsRead(conv._id, lastMsg._id).catch(() => {});
      socket?.emit('message:read', { conversationId: conv._id, messageId: lastMsg._id });
    }
  }, [conv?._id, convMessages.length]);

  // Scroll para cargar más mensajes (hacia arriba)
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleScroll = useCallback(async () => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    setShowScrollDown(distFromBottom > 120);

    if (loadingMore || !hasMore) return;
    if (container.scrollTop < 50) {
      const oldest = convMessages[0];
      if (!oldest) return;
      setLoadingMore(true);
      try {
        const { data } = await messagesAPI.getByConversation(conv._id, { before: oldest.createdAt });
        if (data.length < MESSAGES_PER_PAGE) setHasMore(false);
        if (data.length > 0) {
          const prevScrollHeight = container.scrollHeight;
          setMessages(prev => ({
            ...prev,
            [conv._id]: [...data, ...prev[conv._id]],
          }));
          setTimeout(() => {
            container.scrollTop = container.scrollHeight - prevScrollHeight;
          }, 0);
        }
      } catch {}
      setLoadingMore(false);
    }
  }, [conv?._id, convMessages, loadingMore, hasMore, setMessages]);

  const handleSend = useCallback(async (content, type, file) => {
    try {
      const onProgress = file ? (percent) => setUploadProgress(percent) : null;
      await sendMessage(conv._id, content, type, file, replyTo?._id, onProgress);
      setReplyTo(null);
      setUploadProgress(null);
    } catch {}
  }, [conv?._id, sendMessage, replyTo]);

  const handleCall = (callType) => {
    if (callType === 'audio' && !hasPermission('make_audio_calls')) return toast.error('No permitido');
    if (callType === 'video' && !hasPermission('make_video_calls')) return toast.error('No permitido');

    if (isGroup) {
      // Llamada grupal
      setGroupCallState({
        callId: conv._id,
        conversationId: conv._id,
        type: callType,
        groupName: conv.name,
        isInitiator: true,
      });
      return;
    }

    const targetId = otherParticipant?._id;
    if (!targetId) return;

    socket?.emit('call:initiate', {
      targetUserId: targetId,
      type: callType,
      conversationId: conv._id,
    });

    setCallState({
      type: callType,
      targetUser: otherParticipant,
      status: 'calling',
    });
  };

  if (!conv) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-24 h-24 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg viewBox="0 0 24 24" className="w-14 h-14 text-primary-400" fill="currentColor">
              <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"/>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 mb-2">ChatV3</h2>
          <p className="text-gray-500 max-w-sm">
            Selecciona una conversación para comenzar a chatear.
          </p>
          <p className="text-primary-600 font-semibold mt-4 text-sm">Academia César Vallejo & ADUNI</p>
        </div>
      </div>
    );
  }

  // Agrupar mensajes por fecha
  const groupedMessages = [];
  let lastDate = null;
  convMessages.forEach(msg => {
    const msgDate = new Date(msg.createdAt).toDateString();
    if (msgDate !== lastDate) {
      groupedMessages.push({ type: 'date', date: msg.createdAt });
      lastDate = msgDate;
    }
    groupedMessages.push({ type: 'message', message: msg });
  });

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      {/* Header */}
      <div
        className="bg-primary-900 px-4 flex items-center gap-3 shadow-md"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: '12px' }}
      >
        {onBack && (
          <button onClick={onBack} className="p-1 text-gray-300 hover:text-white md:hidden">
            <FiArrowLeft size={22} />
          </button>
        )}
        <div
          className="flex items-center gap-3 flex-1 cursor-pointer"
          onClick={() => setShowGroupInfo(true)}
        >
          <Avatar src={convAvatar} name={convName} size="sm" status={!isGroup && convStatus ? convStatus : undefined} />
          <div>
            <p className="text-white font-semibold text-sm">{convName}</p>
            <p className="text-xs text-gray-300">
              {typingList.length > 0 ? (
                <span className="text-green-400">
                  {typingList.map(u => u.fullName).join(', ')} {typingList.length === 1 ? 'está' : 'están'} escribiendo...
                </span>
              ) : isGroup ? (
                `${conv.participants?.length || 0} miembros`
              ) : convStatus === 'online' ? (
                <span className="text-green-400">En línea</span>
              ) : convStatus === 'away' ? (
                <span className="text-yellow-400">Ausente</span>
              ) : convStatus === 'busy' ? (
                <span className="text-red-400">Ocupado</span>
              ) : otherParticipant?.lastSeen ? (
                `visto ${formatLastSeen(otherParticipant.lastSeen)}`
              ) : 'Desconectado'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {isGroup && conv?.type !== 'community' && (myParticipant?.role === 'owner' || myParticipant?.role === 'admin' || hasPermission('silence_group')) && (
            <button
              onClick={async () => {
                if (silencing) return;
                setSilencing(true);
                try {
                  const { data } = await conversationsAPI.toggleSilence(conv._id);
                  setActiveConversation(prev => prev && String(prev._id) === String(data._id) ? { ...prev, ...data } : prev);
                  setConversations(prev => prev.map(c => String(c._id) === String(data._id) ? { ...c, ...data } : c));
                } catch { toast.error('Error al cambiar silencio'); } finally { setSilencing(false); }
              }}
              className={clsx(
                'p-2 rounded-full transition-colors',
                conv?.isSilenced
                  ? 'bg-red-500 text-white hover:bg-red-600'
                  : 'text-gray-300 hover:text-white hover:bg-white hover:bg-opacity-10'
              )}
              title={conv?.isSilenced ? 'Activar mensajes' : 'Silenciar grupo'}
            >
              {conv?.isSilenced ? <FiMicOff size={19} /> : <FiMic size={19} />}
            </button>
          )}
          <button
            onClick={() => { setShowSearch(v => !v); setSearchQuery(''); }}
            className={clsx(
              'p-2 rounded-full transition-colors',
              showSearch ? 'bg-white bg-opacity-20 text-white' : 'text-gray-300 hover:text-white hover:bg-white hover:bg-opacity-10'
            )}
          >
            <FiSearch size={19} />
          </button>
          <button onClick={() => handleCall('audio')} className="p-2 text-gray-300 hover:text-white hover:bg-white hover:bg-opacity-10 rounded-full transition-colors">
            <FiPhone size={19} />
          </button>
          <button onClick={() => handleCall('video')} className="p-2 text-gray-300 hover:text-white hover:bg-white hover:bg-opacity-10 rounded-full transition-colors">
            <FiVideo size={19} />
          </button>
          <button onClick={() => setShowGroupInfo(true)} className="p-2 text-gray-300 hover:text-white hover:bg-white hover:bg-opacity-10 rounded-full transition-colors">
            <FiInfo size={19} />
          </button>
        </div>
      </div>

      {/* Search bar */}
      {showSearch && (
        <div className="bg-primary-800 px-3 py-2 flex items-center gap-2">
          <FiSearch className="text-gray-300 flex-shrink-0" size={16} />
          <input
            autoFocus
            type="text"
            placeholder="Buscar en la conversación..."
            value={searchQuery}
            onChange={e => { setSearchQuery(e.target.value); setCurrentMatchIdx(0); }}
            className="flex-1 bg-transparent text-white placeholder-gray-400 text-sm focus:outline-none"
          />
          {searchQuery && searchMatches.length > 0 && (
            <>
              <span className="text-xs text-gray-300 flex-shrink-0">
                {currentMatchIdx + 1}/{searchMatches.length}
              </span>
              <button
                onClick={() => navigateMatch(-1)}
                className="p-1 text-gray-300 hover:text-white rounded"
                title="Anterior"
              >
                <FiChevronUp size={16} />
              </button>
              <button
                onClick={() => navigateMatch(1)}
                className="p-1 text-gray-300 hover:text-white rounded"
                title="Siguiente"
              >
                <FiChevronDown size={16} />
              </button>
            </>
          )}
          {searchQuery && searchMatches.length === 0 && (
            <span className="text-xs text-red-300 flex-shrink-0">Sin resultados</span>
          )}
          <button onClick={() => { setShowSearch(false); setSearchQuery(''); }} className="text-gray-300 hover:text-white">
            <FiX size={16} />
          </button>
        </div>
      )}

      {/* Banner sin conexión */}
      {!isOnline && (
        <div className="bg-orange-500 text-white text-xs text-center py-1.5 px-4 flex items-center justify-center gap-2">
          <span className="animate-pulse">●</span>
          Sin conexión — los mensajes se enviarán cuando vuelva la red
        </div>
      )}

      {/* Mensajes */}
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-0.5 scrollbar-thin chat-wallpaper"
      >
        {loadingMore && (
          <div className="flex justify-center py-2">
            <div className="w-5 h-5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {groupedMessages.map((item, idx) => {
          if (item.type === 'date') {
            return (
              <div key={`date-${idx}`} className="flex justify-center my-3">
                <span className="bg-white bg-opacity-80 text-gray-500 text-xs px-3 py-1 rounded-full shadow-sm">
                  {new Date(item.date).toLocaleDateString('es-PE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
              </div>
            );
          }

          const isMatch = !!(searchQuery && item.message.type === 'text' && item.message.content?.toLowerCase().includes(searchQuery.toLowerCase()));
          return (
            <MessageBubble
              key={item.message._id}
              msgRef={el => { if (el) messageRefs.current[item.message._id] = el; }}
              message={item.message}
              isGroup={isGroup}
              onReply={setReplyTo}
              isHighlighted={isMatch}
              isCurrentMatch={isMatch && searchMatches[currentMatchIdx] === item.message._id}
              onDelete={(msgId, deleteFor) => {
                setMessages(prev => ({
                  ...prev,
                  [conv._id]: prev[conv._id].map(m =>
                    m._id === msgId ? { ...m, isDeleted: true, content: deleteFor === 'for_all' ? 'Este mensaje fue eliminado' : m.content } : m
                  ),
                }));
              }}
            />
          );
        })}

        {/* Typing indicator */}
        {typingList.length > 0 && (
          <div className="flex items-center gap-2 px-2 py-1">
            {typingList[0] && <Avatar src={typingList[0].avatar} name={typingList[0].fullName} size="xs" />}
            <div className="bg-white rounded-xl px-3 py-2 shadow-sm">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Scroll to bottom button */}
      {showScrollDown && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-20 right-4 z-10 bg-white rounded-full shadow-lg p-2.5 border border-gray-200 text-primary-700 hover:bg-primary-50 transition-colors"
          title="Ir al final"
        >
          <FiArrowDown size={18} />
        </button>
      )}

      {/* Silenced banner */}
      {conv?.isSilenced && (conv?.type === 'community' ? !hasPermission('post_in_community') : !['admin', 'auxiliar'].includes(user?.role)) && (
        <div className="bg-orange-100 text-orange-700 text-xs text-center py-2">
          🔇 {conv?.type === 'community'
            ? 'Solo administradores pueden publicar en esta comunidad.'
            : 'Este grupo está silenciado. Solo auxiliares y administradores pueden enviar mensajes.'}
        </div>
      )}

      {/* Input */}
      <MessageInput
        onSend={handleSend}
        onTyping={() => sendTyping(conv._id)}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        disabled={!hasPermission('send_messages') || (conv?.isSilenced && (conv?.type === 'community' ? !hasPermission('post_in_community') : !['admin', 'auxiliar'].includes(user?.role)))}
        participants={conv?.participants?.map(p => p.user).filter(Boolean)}
        uploadProgress={uploadProgress}
      />

      {/* Panel de info del grupo */}
      {showGroupInfo && (
        <GroupInfo
          conversation={conv}
          onClose={() => setShowGroupInfo(false)}
        />
      )}

      {/* Modal de llamada 1:1 saliente */}
      {callState && (
        <CallModal
          callState={callState}
          incomingCall={null}
          onEnd={() => setCallState(null)}
          conversation={conv}
        />
      )}

      {/* Modal de llamada grupal saliente */}
      {groupCallState && (
        <GroupCallModal
          callInfo={groupCallState}
          onEnd={() => setGroupCallState(null)}
        />
      )}
    </div>
  );
}

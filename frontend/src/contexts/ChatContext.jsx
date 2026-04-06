import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api, { conversationsAPI, messagesAPI } from '../services/api';
import { useSocket } from './SocketContext';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const OFFLINE_QUEUE_KEY = 'chatv3_offline_queue';

const ChatContext = createContext(null);

export const ChatProvider = ({ children }) => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [onlineUsers, setOnlineUsers] = useState({});
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const typingTimers = useRef({});
  const flushingRef = useRef(false);

  // Cargar conversaciones iniciales
  useEffect(() => {
    if (!user) return;
    loadConversations();
  }, [user]);

  // ── Cola offline ──────────────────────────────────────────
  const getOfflineQueue = () => {
    try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]'); } catch { return []; }
  };
  const saveOfflineQueue = (q) => localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));

  const flushOfflineQueue = useCallback(async () => {
    if (flushingRef.current) return;
    const queue = getOfflineQueue();
    if (queue.length === 0) return;
    flushingRef.current = true;
    const remaining = [];
    for (const item of queue) {
      try {
        await api.post(`/messages/conversation/${item.convId}`, {
          content: item.content,
          type: item.type,
          ...(item.replyToId && { replyToId: item.replyToId }),
        });
        // Remove optimistic pending message (will be replaced by socket event)
        setMessages(prev => ({
          ...prev,
          [item.convId]: (prev[item.convId] || []).filter(m => m._id !== item.tempId),
        }));
      } catch {
        remaining.push(item);
      }
    }
    saveOfflineQueue(remaining);
    flushingRef.current = false;
    if (remaining.length < queue.length) {
      toast.success(`${queue.length - remaining.length} mensaje(s) enviado(s)`);
    }
  }, []); // eslint-disable-line

  // Escuchar cambios de conectividad
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);

    // Evento del bridge nativo (Expo) que confirma mensaje enviado
    const handleNativeConfirmed = (e) => {
      const { tempId } = e.detail || {};
      if (!tempId) return;
      // Quitar el mensaje pendiente (el socket lo va a reponer como real)
      setMessages(prev => {
        const updated = {};
        Object.keys(prev).forEach(convId => {
          updated[convId] = prev[convId].filter(m => m._id !== tempId);
        });
        return updated;
      });
    };

    // Evento del bridge nativo: abrir conversación al tocar una notificación push
    const handleOpenConversation = async (e) => {
      const { conversationId } = e.detail || {};
      if (!conversationId) return;
      try {
        const { data } = await conversationsAPI.getById(conversationId);
        if (data) selectConversation(data);
      } catch {}
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('chatv3:message-confirmed', handleNativeConfirmed);
    window.addEventListener('native:open-conversation', handleOpenConversation);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('chatv3:message-confirmed', handleNativeConfirmed);
      window.removeEventListener('native:open-conversation', handleOpenConversation);
    };
  }, [flushOfflineQueue]);

  const loadConversations = async () => {
    try {
      setLoadingConvs(true);
      const { data } = await conversationsAPI.getAll();
      setConversations(data);
    } catch (error) {
      console.error('Error cargando conversaciones:', error);
    } finally {
      setLoadingConvs(false);
    }
  };

  // Cargar mensajes de una conversación
  const loadMessages = useCallback(async (convId) => {
    try {
      const { data } = await messagesAPI.getByConversation(convId);
      setMessages(prev => ({ ...prev, [convId]: data }));
      return data;
    } catch (error) {
      console.error('Error cargando mensajes:', error);
      return [];
    }
  }, []);

  // Seleccionar conversación activa
  const selectConversation = useCallback(async (conv) => {
    setActiveConversation(conv);
    let convMessages = messages[conv._id];
    if (!convMessages) {
      convMessages = await loadMessages(conv._id);
    }
    socket?.emit('conversation:join', { conversationId: conv._id });
    const lastMsg = convMessages?.[convMessages.length - 1];
    if (lastMsg) {
      messagesAPI.markAsRead(conv._id, lastMsg._id).catch(() => {});
      socket?.emit('message:read', { conversationId: conv._id, messageId: lastMsg._id });
    } else {
      socket?.emit('message:read', { conversationId: conv._id });
    }
    setConversations(prev => prev.map(c =>
      c._id === conv._id ? { ...c, unreadCount: 0 } : c
    ));
  }, [socket, messages, loadMessages]);

  // Enviar mensaje
  const sendMessage = useCallback(async (convId, content, type = 'text', file = null, replyToId = null, onProgress = null) => {
    // Mensajes de texto sin conexión → cola offline
    if (!navigator.onLine && !file) {
      const tempId = `pending_${Date.now()}_${Math.random()}`;
      const optimistic = {
        _id: tempId,
        conversation: convId,
        sender: user,
        content: content || '',
        type,
        createdAt: new Date().toISOString(),
        readBy: [],
        reactions: [],
        pending: true,
      };
      setMessages(prev => ({
        ...prev,
        [convId]: [...(prev[convId] || []), optimistic],
      }));
      const queue = getOfflineQueue();
      queue.push({ tempId, convId, content: content || '', type, replyToId });
      saveOfflineQueue(queue);
      toast('Sin conexión — se enviará automáticamente', { icon: '🕐', duration: 3000 });
      // Notificar al bridge nativo (Expo) si está disponible
      window.dispatchEvent(new CustomEvent('chatv3:queue-message', {
        detail: { tempId, convId, content: content || '', msgType: type, replyToId },
      }));
      return optimistic;
    }

    try {
      let response;

      if (file) {
        // Archivos: multipart/form-data
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);
        if (content) formData.append('content', content);
        if (replyToId) formData.append('replyToId', replyToId);
        response = await messagesAPI.send(convId, formData, type, onProgress);
      } else {
        // Texto: JSON normal (el backend parsea express.json())
        response = await api.post(`/messages/conversation/${convId}`, {
          content: (content || '').trim(),
          type,
          ...(replyToId && { replyToId }),
        });
      }

      const { data } = response;

      // No agregamos el mensaje aquí - el evento socket 'message:new' lo agrega
      // para todos (incluyendo el emisor), evitando duplicados.

      return data;
    } catch (error) {
      toast.error(error?.isForbidden ? 'No permitido' : 'Error al enviar mensaje');
      throw error;
    }
  }, [user]); // eslint-disable-line

  // Socket events
  useEffect(() => {
    if (!socket || !user) return;

    const handleNewMessage = (message) => {
      const convId = message.conversation;
      setMessages(prev => {
        const existing = prev[convId] || [];
        if (existing.find(m => m._id === message._id)) return prev;
        return { ...prev, [convId]: [...existing, message] };
      });

      setConversations(prev => {
        const updated = prev.map(c => {
          if (c._id === convId) {
            const isActive = activeConversation?._id === convId;
            return {
              ...c,
              lastMessage: message,
              updatedAt: new Date(),
              unreadCount: isActive ? 0 : (c.unreadCount || 0) + 1,
            };
          }
          return c;
        });
        return updated.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      });

      // Notificación de sonido (Web Audio API - no depende de archivo mp3)
      if (message.sender._id !== user._id && user.settings?.soundEnabled !== false) {
        try {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.35);
        } catch {}

        // Notificación nativa (cuando la app está en background, Expo la muestra)
        if (typeof window.__nativeNotify === 'function' && document.hidden) {
          const senderName = message.sender?.fullName || message.sender?.username || 'Mensaje nuevo';
          const preview = message.type === 'text'
            ? (message.content?.slice(0, 80) || '')
            : message.type === 'image' ? '📷 Imagen'
            : message.type === 'audio' ? '🎙 Audio'
            : '📎 Archivo';
          window.__nativeNotify(senderName, preview, message.conversation);
        }
      }
    };

    const handleMessageEdited = (message) => {
      setMessages(prev => ({
        ...prev,
        [message.conversation]: (prev[message.conversation] || []).map(m =>
          m._id === message._id ? { ...m, ...message } : m
        ),
      }));
    };

    const handleMessageDeleted = ({ messageId, conversationId, deleteFor }) => {
      setMessages(prev => ({
        ...prev,
        [conversationId]: (prev[conversationId] || []).map(m =>
          m._id === messageId
            ? { ...m, isDeleted: true, content: 'Este mensaje fue eliminado' }
            : m
        ),
      }));
    };

    const handleMessageReaction = ({ messageId, reactions }) => {
      setMessages(prev => {
        const updated = {};
        Object.keys(prev).forEach(convId => {
          updated[convId] = prev[convId].map(m =>
            m._id === messageId ? { ...m, reactions } : m
          );
        });
        return updated;
      });
    };

    const handleMessageRead = ({ conversationId, userId: readerId }) => {
      if (readerId?.toString() === user._id?.toString()) return;
      setMessages(prev => ({
        ...prev,
        [conversationId]: (prev[conversationId] || []).map(m => {
          const senderId = m.sender?._id?.toString() || m.sender?.toString();
          if (senderId === user._id?.toString()) {
            const alreadyRead = m.readBy?.find(
              r => (r.user?._id || r.user)?.toString() === readerId?.toString()
            );
            if (!alreadyRead) {
              return { ...m, readBy: [...(m.readBy || []), { user: readerId, at: new Date() }] };
            }
          }
          return m;
        }),
      }));
    };

    const handleTypingStart = ({ conversationId, user: typingUser }) => {
      setTypingUsers(prev => ({
        ...prev,
        [conversationId]: { ...prev[conversationId], [typingUser._id]: typingUser },
      }));
    };

    const handleTypingStop = ({ conversationId, userId: typingUserId }) => {
      setTypingUsers(prev => {
        const conv = { ...prev[conversationId] };
        delete conv[typingUserId];
        return { ...prev, [conversationId]: conv };
      });
    };

    const handleUserOnline = ({ userId: uid, status }) => {
      setOnlineUsers(prev => ({ ...prev, [uid]: { status, lastSeen: new Date() } }));
      setConversations(prev => prev.map(conv => ({
        ...conv,
        participants: conv.participants?.map(p =>
          p.user._id === uid ? { ...p, user: { ...p.user, status } } : p
        ),
      })));
    };

    const handleUserOffline = ({ userId: uid, lastSeen }) => {
      setOnlineUsers(prev => ({ ...prev, [uid]: { status: 'offline', lastSeen } }));
    };

    const handleNewConversation = (conv) => {
      setConversations(prev => {
        if (prev.find(c => c._id === conv._id)) return prev;
        return [conv, ...prev];
      });
    };

    const handleConversationUpdated = (conv) => {
      setConversations(prev => prev.map(c => c._id === conv._id ? { ...c, ...conv } : c));
      setActiveConversation(prev => prev?._id === conv._id ? { ...prev, ...conv } : prev);
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:edited', handleMessageEdited);
    socket.on('message:deleted', handleMessageDeleted);
    socket.on('message:reaction', handleMessageReaction);
    socket.on('message:read', handleMessageRead);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);
    socket.on('user:online', handleUserOnline);
    socket.on('user:offline', handleUserOffline);
    socket.on('user:status', handleUserOnline);
    socket.on('conversation:new', handleNewConversation);
    socket.on('conversation:updated', handleConversationUpdated);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:edited', handleMessageEdited);
      socket.off('message:deleted', handleMessageDeleted);
      socket.off('message:reaction', handleMessageReaction);
      socket.off('message:read', handleMessageRead);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
      socket.off('user:online', handleUserOnline);
      socket.off('user:offline', handleUserOffline);
      socket.off('user:status', handleUserOnline);
      socket.off('conversation:new', handleNewConversation);
      socket.off('conversation:updated', handleConversationUpdated);
    };
  }, [socket, user, activeConversation]);

  const sendTyping = useCallback((convId) => {
    socket?.emit('typing:start', { conversationId: convId });
    clearTimeout(typingTimers.current[convId]);
    typingTimers.current[convId] = setTimeout(() => {
      socket?.emit('typing:stop', { conversationId: convId });
    }, 2000);
  }, [socket]);

  return (
    <ChatContext.Provider value={{
      conversations, activeConversation, messages, typingUsers,
      onlineUsers, loadingConvs, isOnline,
      loadConversations, loadMessages, selectConversation,
      sendMessage, sendTyping,
      setConversations, setMessages, setActiveConversation,
    }}>
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat debe usarse dentro de ChatProvider');
  return ctx;
};

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const onlineUsers = require('../utils/onlineUsers');
const { notifyOfflineParticipants, sendCallPush } = require('../utils/pushNotifications');

// Map de groupCallId -> Set de userIds participando
const groupCalls = new Map();

module.exports = (io) => {
  // Namespace público para QR (sin autenticación)
  const qrNs = io.of('/qr');
  qrNs.on('connection', (socket) => {
    socket.on('qr:join', (code) => {
      if (code && typeof code === 'string') socket.join(`qr:${code}`);
    });
    socket.on('qr:leave', (code) => {
      if (code && typeof code === 'string') socket.leave(`qr:${code}`);
    });
  });

  // Autenticación en el socket
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Token requerido'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user || !user.isActive) return next(new Error('Usuario no válido'));

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Token inválido'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    const deviceId = socket.handshake.auth?.deviceId;
    if (deviceId) socket.deviceId = deviceId;
    console.log(`🔌 Usuario conectado: ${socket.user.username} (${socket.id}, device: ${deviceId || 'none'})`);

    // Registrar usuario como online
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);

    // Actualizar status en DB
    await User.findByIdAndUpdate(userId, { status: 'online', lastSeen: new Date() });

    // Unirse a sala personal
    socket.join(`user:${userId}`);

    // Unirse a todas sus conversaciones
    const conversations = await Conversation.find({ 'participants.user': userId });
    conversations.forEach(conv => socket.join(`conv:${conv._id}`));

    // Notificar a todos que el usuario está online
    socket.broadcast.emit('user:online', { userId, status: 'online' });

    // ── MENSAJES ──────────────────────────────────────────
    socket.on('message:send', async (data) => {
      try {
        const { conversationId, content, type = 'text', replyToId, mentions } = data;

        const conv = await Conversation.findById(conversationId);
        if (!conv) return socket.emit('error', { message: 'Conversación no encontrada' });

        const isMember = conv.participants.some(p => p.user.toString() === userId);
        if (!isMember) return socket.emit('error', { message: 'Sin acceso' });

        const message = await Message.create({
          conversation: conversationId,
          sender: userId,
          type,
          content: content || '',
          replyTo: replyToId || null,
          mentions: mentions || [],
        });

        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        const populated = await Message.findById(message._id)
          .populate('sender', 'username fullName avatar')
          .populate('replyTo', 'content type sender fileUrl');

        io.to(`conv:${conversationId}`).emit('message:new', populated);

        // Push a participantes offline
        const preview = type === 'text'
          ? (content?.length > 60 ? content.slice(0, 60) + '…' : content)
          : type === 'image' ? '📷 Imagen' : type === 'audio' ? '🎵 Audio' : type === 'video' ? '🎬 Video' : '📎 Archivo';
        notifyOfflineParticipants(conv, userId, socket.user.fullName, preview);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // ── TYPING ────────────────────────────────────────────
    socket.on('typing:start', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('typing:start', {
        conversationId,
        user: { _id: userId, username: socket.user.username, fullName: socket.user.fullName },
      });
    });

    socket.on('typing:stop', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('typing:stop', {
        conversationId, userId,
      });
    });

    // ── LECTURA ───────────────────────────────────────────
    socket.on('message:read', async ({ conversationId, messageId }) => {
      try {
        await Message.updateMany(
          {
            conversation: conversationId,
            sender: { $ne: userId },
            'readBy.user': { $ne: userId },
          },
          { $addToSet: { readBy: { user: userId, at: new Date() } } }
        );

        // Always update lastRead — use provided messageId or find the latest message
        const lastMsg = messageId
          ? { _id: messageId }
          : await Message.findOne({ conversation: conversationId }).sort({ createdAt: -1 }).select('_id');
        if (lastMsg) {
          await Conversation.updateOne(
            { _id: conversationId, 'participants.user': userId },
            { $set: { 'participants.$.lastRead': lastMsg._id } }
          );
        }

        io.to(`conv:${conversationId}`).emit('message:read', {
          conversationId, userId, messageId,
        });
      } catch (error) {
        console.error('Error marking as read:', error);
      }
    });

    // ── LLAMADAS WEBRTC ───────────────────────────────────
    socket.on('call:initiate', async ({ targetUserId, type, conversationId }) => {
      const callData = {
        callerId: userId,
        callerName: socket.user.fullName,
        callerAvatar: socket.user.avatar,
        type,
        conversationId,
        socketId: socket.id,
      };

      // Siempre intentar push (el app puede estar en background con socket desconectado)
      try {
        const targetUser = await User.findById(targetUserId).select('expoPushToken settings');
        if (targetUser?.expoPushToken && targetUser.settings?.notifications !== false) {
          await sendCallPush(targetUser.expoPushToken, socket.user.fullName, type, {
            callerId: userId,
            callerName: socket.user.fullName,
            callerAvatar: socket.user.avatar || '',
            conversationId,
          });
        }
      } catch (pushErr) {
        console.error('[Call] Push error:', pushErr.message);
      }

      const targetSockets = onlineUsers.get(targetUserId);
      if (!targetSockets || targetSockets.size === 0) {
        return socket.emit('call:user-offline', { targetUserId });
      }

      io.to(`user:${targetUserId}`).emit('call:incoming', callData);
      socket.emit('call:ringing', { targetUserId });
    });

    // Callee acepta (sin SDP aún - solo notifica al llamante)
    socket.on('call:accept', ({ callerId }) => {
      io.to(`user:${callerId}`).emit('call:accepted', { calleeId: userId });
    });

    // Callee rechaza
    socket.on('call:answer', ({ callerId, accepted }) => {
      if (!accepted) {
        io.to(`user:${callerId}`).emit('call:answered', { accepted: false, answererId: userId });
      }
    });

    socket.on('call:reject', ({ callerId }) => {
      io.to(`user:${callerId}`).emit('call:rejected', { rejecterId: userId });
    });

    socket.on('call:end', ({ targetUserId, conversationId, duration }) => {
      io.to(`user:${targetUserId}`).emit('call:ended', { enderId: userId, duration });
    });

    socket.on('call:ice-candidate', ({ targetUserId, candidate }) => {
      io.to(`user:${targetUserId}`).emit('call:ice-candidate', {
        candidate, senderId: userId,
      });
    });

    socket.on('call:offer', ({ targetUserId, sdp }) => {
      io.to(`user:${targetUserId}`).emit('call:offer', { sdp, callerId: userId });
    });

    socket.on('call:sdp-answer', ({ callerId, sdp }) => {
      io.to(`user:${callerId}`).emit('call:sdp-answer', { sdp, answererId: userId });
    });

    // ── LLAMADAS GRUPALES ─────────────────────────────────
    // Iniciar llamada grupal: notifica a todos los miembros del grupo
    socket.on('call:group-start', async ({ conversationId, type }) => {
      try {
        const conv = await Conversation.findById(conversationId);
        if (!conv) return;
        const callId = conversationId;
        if (!groupCalls.has(callId)) groupCalls.set(callId, new Set());
        groupCalls.get(callId).add(userId);

        // Notificar a los demás miembros
        conv.participants.forEach(p => {
          const memberId = p.user.toString();
          if (memberId !== userId) {
            io.to(`user:${memberId}`).emit('call:group-incoming', {
              callId,
              conversationId,
              type,
              callerId: userId,
              callerName: socket.user.fullName,
              callerAvatar: socket.user.avatar,
              groupName: conv.name,
            });
          }
        });
        socket.emit('call:group-started', { callId, participants: [userId] });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    // Unirse a una llamada grupal en curso
    socket.on('call:group-join', ({ callId }) => {
      const participants = groupCalls.get(callId);
      if (!participants) return socket.emit('call:group-error', { message: 'Llamada no encontrada' });

      const existingParticipants = [...participants];
      participants.add(userId);

      // Notificar a los participantes existentes que alguien se unió
      existingParticipants.forEach(peerId => {
        io.to(`user:${peerId}`).emit('call:group-peer-joined', {
          callId,
          peerId: userId,
          peerName: socket.user.fullName,
          peerAvatar: socket.user.avatar,
        });
      });

      // Enviar al nuevo participante la lista de peers para que cree offers
      socket.emit('call:group-joined', {
        callId,
        peers: existingParticipants,
      });
    });

    // Offer/Answer/ICE entre peers de la llamada grupal
    socket.on('call:group-offer', ({ callId, targetPeerId, sdp }) => {
      io.to(`user:${targetPeerId}`).emit('call:group-offer', {
        callId, sdp, senderId: userId,
      });
    });

    socket.on('call:group-answer', ({ callId, targetPeerId, sdp }) => {
      io.to(`user:${targetPeerId}`).emit('call:group-answer', {
        callId, sdp, senderId: userId,
      });
    });

    socket.on('call:group-ice', ({ callId, targetPeerId, candidate }) => {
      io.to(`user:${targetPeerId}`).emit('call:group-ice', {
        callId, candidate, senderId: userId,
      });
    });

    // Salir de llamada grupal
    socket.on('call:group-leave', ({ callId }) => {
      const participants = groupCalls.get(callId);
      if (participants) {
        participants.delete(userId);
        if (participants.size === 0) groupCalls.delete(callId);
      }
      // Notificar a los demás
      if (participants) {
        [...participants].forEach(peerId => {
          io.to(`user:${peerId}`).emit('call:group-peer-left', { callId, peerId: userId });
        });
      }
    });

    // ── ESTADO ────────────────────────────────────────────
    socket.on('status:update', async ({ status }) => {
      const validStatuses = ['online', 'away', 'busy', 'offline'];
      if (!validStatuses.includes(status)) return;

      await User.findByIdAndUpdate(userId, { status });
      socket.broadcast.emit('user:status', { userId, status });
    });

    // ── UNIRSE A NUEVA CONVERSACIÓN ───────────────────────
    socket.on('conversation:join', ({ conversationId }) => {
      socket.join(`conv:${conversationId}`);
    });

    // ── DESCONEXIÓN ───────────────────────────────────────
    socket.on('disconnect', async () => {
      console.log(`🔌 Usuario desconectado: ${socket.user.username}`);

      const userSockets = onlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUsers.delete(userId);
          await User.findByIdAndUpdate(userId, { status: 'offline', lastSeen: new Date() });
          io.emit('user:offline', { userId, lastSeen: new Date() });

          // Limpiar de llamadas grupales activas
          groupCalls.forEach((participants, callId) => {
            if (participants.has(userId)) {
              participants.delete(userId);
              [...participants].forEach(peerId => {
                io.to(`user:${peerId}`).emit('call:group-peer-left', { callId, peerId: userId });
              });
              if (participants.size === 0) groupCalls.delete(callId);
            }
          });
        }
      }
    });
  });
};

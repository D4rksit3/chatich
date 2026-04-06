const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const { notifyOfflineParticipants } = require('../utils/pushNotifications');

const getMessages = async (req, res) => {
  try {
    const { id: convId } = req.params;
    const { page = 1, limit = 50, before } = req.query;

    const conv = await Conversation.findById(convId);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    const isMember = conv.participants.some(p => p.user.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Sin acceso' });

    const query = { conversation: convId, deleteType: { $ne: 'for_all' } };
    if (before) query.createdAt = { $lt: new Date(before) };

    const messages = await Message.find(query)
      .populate('sender', 'username fullName avatar')
      .populate('replyTo', 'content type sender fileUrl')
      .populate('readBy.user', 'username fullName avatar')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    // Marcar como entregado
    const msgIds = messages.map(m => m._id);
    await Message.updateMany(
      { _id: { $in: msgIds }, 'deliveredTo.user': { $ne: req.user._id }, sender: { $ne: req.user._id } },
      { $addToSet: { deliveredTo: { user: req.user._id, at: new Date() } } }
    );

    res.json(messages.reverse());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const sendMessage = async (req, res) => {
  try {
    const { id: convId } = req.params;
    const { content, replyToId, mentions } = req.body;
    const type = req.query.type || req.body.type || 'text';

    const conv = await Conversation.findById(convId);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    const isMember = conv.participants.some(p => p.user.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Sin acceso' });

    // Silence check: only admin/auxiliar roles can send messages in silenced groups
    if (conv.isSilenced && conv.type === 'group') {
      const userRole = req.user.role;
      if (userRole !== 'admin' && userRole !== 'auxiliar') {
        return res.status(403).json({ message: 'Este grupo está silenciado. Solo administradores y auxiliares pueden enviar mensajes.' });
      }
    }

    const msgData = {
      conversation: convId,
      sender: req.user._id,
      type,
      content: content || '',
      replyTo: replyToId || null,
      mentions: mentions ? JSON.parse(mentions) : [],
    };

    if (req.file) {
      msgData.fileUrl = `/uploads/${type === 'image' ? 'images' : type === 'audio' ? 'audio' : type === 'video' ? 'videos' : 'files'}/${req.file.filename}`;
      msgData.fileName = req.file.originalname;
      msgData.fileSize = req.file.size;
      msgData.fileMimeType = req.file.mimetype;
    }

    const message = await Message.create(msgData);
    await Conversation.findByIdAndUpdate(convId, { lastMessage: message._id, updatedAt: new Date() });

    const populated = await Message.findById(message._id)
      .populate('sender', 'username fullName avatar')
      .populate('replyTo', 'content type sender fileUrl');

    // Emitir a todos en la sala
    req.io && req.io.to(`conv:${convId}`).emit('message:new', populated);

    // Push a participantes offline
    const preview = type === 'text'
      ? (content?.length > 60 ? content.slice(0, 60) + '…' : content)
      : type === 'image' ? '📷 Imagen' : type === 'audio' ? '🎵 Audio' : type === 'video' ? '🎬 Video' : '📎 Archivo';
    notifyOfflineParticipants(conv, req.user._id, req.user.fullName, preview);

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const editMessage = async (req, res) => {
  try {
    const { content } = req.body;
    const message = await Message.findById(req.params.msgId);

    if (!message) return res.status(404).json({ message: 'Mensaje no encontrado' });
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Solo puedes editar tus mensajes' });
    }

    message.originalContent = message.originalContent || message.content;
    message.content = content;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    req.io && req.io.to(`conv:${message.conversation}`).emit('message:edited', message);
    res.json(message);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteMessage = async (req, res) => {
  try {
    const { deleteFor = 'for_me' } = req.body;
    const message = await Message.findById(req.params.msgId);

    if (!message) return res.status(404).json({ message: 'Mensaje no encontrado' });

    const isOwner = message.sender.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (deleteFor === 'for_all' && !isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Solo puedes eliminar para todos tus propios mensajes' });
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = req.user._id;
    message.deleteType = deleteFor;
    if (deleteFor === 'for_all') message.content = 'Este mensaje fue eliminado';
    await message.save();

    req.io && req.io.to(`conv:${message.conversation}`).emit('message:deleted', {
      messageId: message._id,
      conversationId: message.conversation,
      deleteFor,
    });

    res.json({ message: 'Mensaje eliminado' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const reactToMessage = async (req, res) => {
  try {
    const { emoji } = req.body;
    const message = await Message.findById(req.params.msgId);
    if (!message) return res.status(404).json({ message: 'Mensaje no encontrado' });

    const userId = req.user._id.toString();

    // Verificar si el usuario ya tenía ESTE emoji (para toggle)
    const alreadyHasThisEmoji = message.reactions.some(r =>
      r.emoji === emoji && r.users.some(u => u.toString() === userId)
    );

    // Quitar al usuario de TODAS las reacciones (solo 1 reacción por usuario)
    for (const reaction of message.reactions) {
      reaction.users = reaction.users.filter(u => u.toString() !== userId);
    }
    message.reactions = message.reactions.filter(r => r.users.length > 0);

    // Si no tenía este emoji → agregar la nueva reacción
    if (!alreadyHasThisEmoji) {
      const emojiIdx = message.reactions.findIndex(r => r.emoji === emoji);
      if (emojiIdx === -1) {
        message.reactions.push({ emoji, users: [req.user._id] });
      } else {
        message.reactions[emojiIdx].users.push(req.user._id);
      }
    }
    // Si ya tenía este emoji → se eliminó (toggle off), no se agrega nada

    await message.save();
    req.io && req.io.to(`conv:${message.conversation}`).emit('message:reaction', {
      messageId: message._id,
      reactions: message.reactions,
    });

    res.json(message.reactions);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const markAsRead = async (req, res) => {
  try {
    const { id: convId } = req.params;
    const { messageId } = req.body;

    await Message.updateMany(
      {
        conversation: convId,
        sender: { $ne: req.user._id },
        'readBy.user': { $ne: req.user._id },
        ...(messageId ? { _id: { $lte: messageId } } : {}),
      },
      { $addToSet: { readBy: { user: req.user._id, at: new Date() } } }
    );

    // Always update lastRead - find latest msg if none provided
    const lastMsgId = messageId ||
      (await Message.findOne({ conversation: convId }).sort({ createdAt: -1 }).select('_id'))?._id;
    if (lastMsgId) {
      await Conversation.updateOne(
        { _id: convId, 'participants.user': req.user._id },
        { $set: { 'participants.$.lastRead': lastMsgId } }
      );
    }

    req.io && req.io.to(`conv:${convId}`).emit('message:read', {
      conversationId: convId,
      userId: req.user._id,
      messageId,
    });

    res.json({ message: 'Marcado como leído' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMessageReaders = async (req, res) => {
  try {
    const message = await Message.findById(req.params.msgId)
      .populate('readBy.user', 'username fullName avatar')
      .populate('deliveredTo.user', 'username fullName avatar');

    if (!message) return res.status(404).json({ message: 'Mensaje no encontrado' });
    res.json({ readBy: message.readBy, deliveredTo: message.deliveredTo });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getLinkPreview = async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ message: 'url requerida' });

    // Basic URL validation
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({ message: 'URL inválida' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    let html;
    try {
      const response = await fetch(parsedUrl.href, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ChatBot/1.0; +https://chatv3)',
          'Accept': 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
      });
      clearTimeout(timeout);

      if (!response.ok) {
        return res.status(200).json({ url, title: null, description: null, image: null, siteName: null });
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) {
        return res.status(200).json({ url, title: null, description: null, image: null, siteName: null });
      }

      // Read only first 100KB to avoid large payloads
      const buffer = await response.arrayBuffer();
      html = new TextDecoder().decode(buffer.slice(0, 102400));
    } catch (fetchErr) {
      clearTimeout(timeout);
      // CORS / network errors — return empty preview gracefully
      return res.status(200).json({ url, title: null, description: null, image: null, siteName: null, error: 'No se pudo obtener la vista previa' });
    }

    const getMeta = (property) => {
      // Match og: and name= variants
      const ogMatch = html.match(new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i'))
        || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, 'i'));
      return ogMatch ? ogMatch[1] : null;
    };

    const getTitle = () => {
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      return titleMatch ? titleMatch[1].trim() : null;
    };

    const title = getMeta('og:title') || getTitle();
    const description = getMeta('og:description')
      || (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) || [])[1]
      || null;
    const image = getMeta('og:image');
    const siteName = getMeta('og:site_name');

    res.json({ url, title, description, image, siteName });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getMessages, sendMessage, editMessage, deleteMessage,
  reactToMessage, markAsRead, getMessageReaders, getLinkPreview,
};

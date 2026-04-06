const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { v4: uuidv4 } = require('uuid');

const getConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      'participants.user': req.user._id,
      isActive: true,
      type: { $ne: 'community' },
      archivedBy: { $nin: [req.user._id] },
    })
      .populate('participants.user', 'username fullName avatar status lastSeen')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'username fullName' },
      })
      .sort({ updatedAt: -1 });

    // Calcular unread count para cada conversación
    const convsWithUnread = await Promise.all(conversations.map(async (conv) => {
      const participant = conv.participants.find(p => p.user._id.toString() === req.user._id.toString());
      let unreadCount = 0;

      if (participant?.lastRead) {
        const lastReadMsg = await Message.findById(participant.lastRead);
        if (lastReadMsg) {
          unreadCount = await Message.countDocuments({
            conversation: conv._id,
            createdAt: { $gt: lastReadMsg.createdAt },
            sender: { $ne: req.user._id },
            isDeleted: false,
          });
        }
      } else {
        unreadCount = await Message.countDocuments({
          conversation: conv._id,
          sender: { $ne: req.user._id },
          isDeleted: false,
        });
      }

      return { ...conv.toObject(), unreadCount };
    }));

    res.json(convsWithUnread);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createOrGetDirect = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'userId requerido' });

    const otherUser = await User.findById(userId);
    if (!otherUser) return res.status(404).json({ message: 'Usuario no encontrado' });

    // Buscar si ya existe conversación directa
    let conv = await Conversation.findOne({
      type: 'direct',
      'participants.user': { $all: [req.user._id, userId] },
      isActive: true,
    }).populate('participants.user', 'username fullName avatar status lastSeen')
      .populate('lastMessage');

    if (!conv) {
      conv = await Conversation.create({
        type: 'direct',
        participants: [
          { user: req.user._id, role: 'member' },
          { user: userId, role: 'member' },
        ],
        createdBy: req.user._id,
      });
      conv = await Conversation.findById(conv._id)
        .populate('participants.user', 'username fullName avatar status lastSeen')
        .populate('lastMessage');
    }

    res.json(conv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createGroup = async (req, res) => {
  try {
    const { name, description, participants: memberIds } = req.body;
    if (!name) return res.status(400).json({ message: 'Nombre del grupo requerido' });

    const members = memberIds ? JSON.parse(memberIds) : [];
    const participantList = [
      { user: req.user._id, role: 'owner' },
      ...members.filter(id => id !== req.user._id.toString())
        .map(id => ({ user: id, role: 'member' })),
    ];

    let avatarUrl = null;
    if (req.file) avatarUrl = `/uploads/groups/${req.file.filename}`;

    const conv = await Conversation.create({
      type: 'group',
      name,
      description: description || '',
      avatar: avatarUrl,
      participants: participantList,
      createdBy: req.user._id,
      inviteLink: uuidv4(),
    });

    const populated = await Conversation.findById(conv._id)
      .populate('participants.user', 'username fullName avatar status');

    // Notificar a todos los participantes
    if (req.io) {
      populated.participants.forEach(p => {
        req.io.to(`user:${p.user._id}`).emit('conversation:new', populated);
      });
    }

    // Mensaje de sistema
    await Message.create({
      conversation: conv._id,
      sender: req.user._id,
      type: 'system',
      content: `${req.user.fullName} creó el grupo "${name}"`,
    });

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateGroup = async (req, res) => {
  try {
    const { name, description } = req.body;
    const conv = await Conversation.findById(req.params.id);
    if (!conv || conv.type !== 'group') return res.status(404).json({ message: 'Grupo no encontrado' });

    const participant = conv.participants.find(p => p.user.toString() === req.user._id.toString());
    if (!participant || !['owner', 'admin'].includes(participant.role)) {
      return res.status(403).json({ message: 'No tienes permisos para editar este grupo' });
    }

    if (name) conv.name = name;
    if (description !== undefined) conv.description = description;
    if (req.file) conv.avatar = `/uploads/groups/${req.file.filename}`;

    await conv.save();

    const updated = await Conversation.findById(conv._id)
      .populate('participants.user', 'username fullName avatar status');

    req.io && req.io.to(`conv:${conv._id}`).emit('conversation:updated', updated);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const addMembers = async (req, res) => {
  try {
    const { userIds } = req.body;
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    const participant = conv.participants.find(p => p.user.toString() === req.user._id.toString());
    if (!participant || !['owner', 'admin'].includes(participant.role)) {
      return res.status(403).json({ message: 'Sin permisos' });
    }

    const existingIds = conv.participants.map(p => p.user.toString());
    const newMembers = userIds.filter(id => !existingIds.includes(id));

    newMembers.forEach(id => conv.participants.push({ user: id, role: 'member' }));
    await conv.save();

    const updated = await Conversation.findById(conv._id)
      .populate('participants.user', 'username fullName avatar status');

    req.io && req.io.to(`conv:${conv._id}`).emit('conversation:updated', updated);

    // Añadir nuevos miembros a la sala
    newMembers.forEach(id => {
      req.io && req.io.to(`user:${id}`).emit('conversation:new', updated);
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const removeMember = async (req, res) => {
  try {
    const { userId } = req.params;
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    const participant = conv.participants.find(p => p.user.toString() === req.user._id.toString());
    const isOwnerOrAdmin = ['owner', 'admin'].includes(participant?.role);
    const isSelf = userId === req.user._id.toString();

    if (!isSelf && !isOwnerOrAdmin) {
      return res.status(403).json({ message: 'Sin permisos' });
    }

    conv.participants = conv.participants.filter(p => p.user.toString() !== userId);
    await conv.save();

    req.io && req.io.to(`conv:${conv._id}`).emit('conversation:member-removed', { conversationId: conv._id, userId });
    req.io && req.io.to(`user:${userId}`).emit('conversation:removed', { conversationId: conv._id });

    res.json({ message: 'Miembro eliminado' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getConversationById = async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id)
      .populate('participants.user', 'username fullName avatar status lastSeen role');

    if (!conv) return res.status(404).json({ message: 'No encontrado' });

    const isMember = conv.participants.some(p => p.user._id.toString() === req.user._id.toString());
    if (!isMember) return res.status(403).json({ message: 'Sin acceso' });

    res.json(conv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const toggleSilence = async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    // Check requester is a participant
    const participant = conv.participants.find(p => p.user.toString() === req.user._id.toString());
    if (!participant) return res.status(403).json({ message: 'Sin acceso' });

    // Allow if participant has owner/admin role in the group OR user has silence_group system permission
    const hasGroupRole = ['owner', 'admin'].includes(participant.role);
    const hasSystemPermission = req.user.role === 'admin' || req.user.role === 'auxiliar';

    if (!hasGroupRole && !hasSystemPermission) {
      return res.status(403).json({ message: 'No tienes permisos para silenciar este grupo' });
    }

    conv.isSilenced = !conv.isSilenced;
    await conv.save();

    const updated = await Conversation.findById(conv._id)
      .populate('participants.user', 'username fullName avatar status');

    req.io && req.io.to(`conv:${conv._id}`).emit('conversation:updated', updated);

    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getCommunities = async (req, res) => {
  try {
    const communities = await Conversation.find({
      type: 'community',
      'participants.user': req.user._id,
      isActive: true,
    })
      .populate('participants.user', 'username fullName avatar status')
      .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'username fullName' } })
      .sort({ updatedAt: -1 });
    const result = await Promise.all(communities.map(async (conv) => {
      const participant = conv.participants.find(p => p.user._id.toString() === req.user._id.toString());
      let unreadCount = 0;
      if (participant?.lastRead) {
        const lastReadMsg = await Message.findById(participant.lastRead);
        if (lastReadMsg) {
          unreadCount = await Message.countDocuments({
            conversation: conv._id, createdAt: { $gt: lastReadMsg.createdAt },
            sender: { $ne: req.user._id }, isDeleted: false,
          });
        }
      } else {
        unreadCount = await Message.countDocuments({ conversation: conv._id, sender: { $ne: req.user._id }, isDeleted: false });
      }
      return { ...conv.toObject(), unreadCount };
    }));
    res.json(result);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const createCommunity = async (req, res) => {
  try {
    if (!['admin', 'auxiliar'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Solo auxiliares y administradores pueden crear comunidades' });
    }
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ message: 'Nombre requerido' });
    // Add all active users as participants
    const allUsers = await User.find({ _id: { $ne: req.user._id }, isActive: true }).select('_id');
    const conv = await Conversation.create({
      type: 'community',
      name: name.trim(),
      description: description || '',
      participants: [
        { user: req.user._id, role: 'owner' },
        ...allUsers.map(u => ({ user: u._id, role: 'member' })),
      ],
      createdBy: req.user._id,
    });
    const populated = await Conversation.findById(conv._id)
      .populate('participants.user', 'username fullName avatar status');
    if (req.io) {
      populated.participants.forEach(p => {
        req.io.to(`user:${p.user._id}`).emit('conversation:new', populated);
      });
    }
    await Message.create({
      conversation: conv._id, sender: req.user._id,
      type: 'system', content: `${req.user.fullName} creó la comunidad "${name}"`,
    });
    res.status(201).json(populated);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// Get archived conversations for current user
const getArchivedConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      'participants.user': req.user._id,
      isActive: true,
      type: { $ne: 'community' },
      archivedBy: req.user._id,
    })
      .populate('participants.user', 'username fullName avatar status lastSeen')
      .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'username fullName' } })
      .sort({ updatedAt: -1 });

    const result = await Promise.all(conversations.map(async (conv) => {
      const participant = conv.participants.find(p => p.user._id.toString() === req.user._id.toString());
      let unreadCount = 0;
      if (participant?.lastRead) {
        const lastReadMsg = await Message.findById(participant.lastRead);
        if (lastReadMsg) {
          unreadCount = await Message.countDocuments({
            conversation: conv._id, createdAt: { $gt: lastReadMsg.createdAt },
            sender: { $ne: req.user._id }, isDeleted: false,
          });
        }
      }
      return { ...conv.toObject(), unreadCount };
    }));
    res.json(result);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// Unarchive conversation for current user
const unarchiveConversation = async (req, res) => {
  try {
    await Conversation.findByIdAndUpdate(req.params.id, {
      $pull: { archivedBy: req.user._id },
    });
    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// Archive conversation for current user
const archiveConversation = async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    // Add user to archivedBy if not already
    if (!conv.archivedBy) conv.archivedBy = [];
    const userIdStr = req.user._id.toString();
    if (!conv.archivedBy.map(id => id.toString()).includes(userIdStr)) {
      conv.archivedBy.push(req.user._id);
      await conv.save();
    }

    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// Delete conversation for all participants
const deleteConversation = async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });

    // Only allow deletion for groups/communities by admins
    if (conv.type === 'direct') {
      return res.status(403).json({ message: 'No puedes eliminar un chat directo' });
    }

    const userIdStr = req.user._id.toString();
    const isParticipant = conv.participants.some(p => p.user.toString() === userIdStr);
    const hasPermission = req.user.role === 'admin' || req.user.role === 'auxiliar' || 
      (isParticipant && conv.participants.find(p => p.user.toString() === userIdStr)?.role === 'owner');

    if (!hasPermission) {
      return res.status(403).json({ message: 'No tienes permisos para eliminar esta conversación' });
    }

    // Delete the conversation
    await Conversation.findByIdAndDelete(req.params.id);

    // Notify participants via socket
    req.io && req.io.to(`conv:${req.params.id}`).emit('conversation:deleted', { conversationId: req.params.id });

    res.json({ success: true });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

module.exports = {
  getConversations, createOrGetDirect, createGroup,
  updateGroup, addMembers, removeMember, getConversationById,
  toggleSilence, getCommunities, createCommunity,
  archiveConversation, unarchiveConversation, getArchivedConversations, deleteConversation,
};

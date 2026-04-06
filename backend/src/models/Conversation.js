const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['direct', 'group', 'community'],
    required: true,
  },
  name: {
    type: String,
    trim: true,
    maxlength: 100,
  },
  description: {
    type: String,
    default: '',
    maxlength: 300,
  },
  avatar: {
    type: String,
    default: null,
  },
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['member', 'admin', 'owner'], default: 'member' },
    joinedAt: { type: Date, default: Date.now },
    mutedUntil: { type: Date, default: null },
    isArchived: { type: Boolean, default: false },
    lastRead: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    notificationsEnabled: { type: Boolean, default: true },
  }],
  lastMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
    default: null,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  pinnedMessages: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
  }],
  inviteLink: {
    type: String,
    default: null,
  },
  isSilenced: {
    type: Boolean,
    default: false,
  },
  archivedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
}, {
  timestamps: true,
});

// Index para búsquedas rápidas
conversationSchema.index({ 'participants.user': 1 });
conversationSchema.index({ updatedAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);

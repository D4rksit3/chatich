const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['text', 'image', 'audio', 'video', 'file', 'sticker', 'gif', 'call', 'system'],
    default: 'text',
  },
  content: {
    type: String,
    default: '',
  },
  // Para archivos/media
  fileUrl: {
    type: String,
    default: null,
  },
  fileName: {
    type: String,
    default: null,
  },
  fileSize: {
    type: Number,
    default: null,
  },
  fileMimeType: {
    type: String,
    default: null,
  },
  // Para audio/video
  duration: {
    type: Number, // en segundos
    default: null,
  },
  // Para imágenes
  thumbnailUrl: {
    type: String,
    default: null,
  },
  width: { type: Number, default: null },
  height: { type: Number, default: null },

  // Responder a mensaje
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
    default: null,
  },

  // Reacciones
  reactions: [{
    emoji: String,
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  }],

  // Estado de entrega/lectura
  deliveredTo: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  }],
  readBy: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  }],

  // Para mensajes editados
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date, default: null },
  originalContent: { type: String, default: null },

  // Borrado
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  deleteType: { type: String, enum: ['for_me', 'for_all', null], default: null },

  // Fijado
  isPinned: { type: Boolean, default: false },
  pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  pinnedAt: { type: Date, default: null },

  // Llamadas
  callData: {
    type: { type: String, enum: ['audio', 'video'] },
    status: { type: String, enum: ['missed', 'answered', 'rejected'] },
    duration: Number,
  },

  // Menciones
  mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  mentionAll: { type: Boolean, default: false },

}, {
  timestamps: true,
});

messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ sender: 1 });

module.exports = mongoose.model('Message', messageSchema);

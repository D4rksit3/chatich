const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
  },
  fullName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  role: {
    type: String,
    enum: ['admin', 'auxiliar', 'alumno'],
    default: 'alumno',
  },
  avatar: {
    type: String,
    default: null,
  },
  status: {
    type: String,
    enum: ['online', 'offline', 'away', 'busy'],
    default: 'offline',
  },
  statusMessage: {
    type: String,
    default: '',
    maxlength: 100,
  },
  lastSeen: {
    type: Date,
    default: Date.now,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  permissions: [{
    type: String,
  }],
  // Notificaciones push (web)
  pushSubscription: {
    type: Object,
    default: null,
  },
  // Token Expo para push nativo (iOS/Android)
  expoPushToken: {
    type: String,
    default: null,
  },
  // Configuración del usuario
  settings: {
    notifications: { type: Boolean, default: true },
    soundEnabled: { type: Boolean, default: true },
    theme: { type: String, enum: ['light', 'dark', 'auto'], default: 'light' },
    language: { type: String, default: 'es' },
    showReadReceipts: { type: Boolean, default: true },
    showOnlineStatus: { type: Boolean, default: true },
    wallpaper: { type: String, default: null },
  },
  // Para integración con sistema externo
  externalId: {
    type: String,
    default: null,
    sparse: true,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  devices: [{
    deviceId: { type: String, required: true },
    deviceName: { type: String, default: 'Dispositivo desconocido' },
    deviceType: { type: String, enum: ['web', 'mobile', 'tablet'], default: 'web' },
    browser: { type: String, default: 'Desconocido' },
    os: { type: String, default: 'Desconocido' },
    ip: { type: String, default: '' },
    lastSeen: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
    linkedByQR: { type: Boolean, default: false },
  }],
}, {
  timestamps: true,
});

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function(password) {
  return await bcrypt.compare(password, this.password);
};

userSchema.methods.hasPermission = function(permission) {
  if (this.role === 'admin') return true;
  return this.permissions.includes(permission);
};

// No devolver password en JSON
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  delete obj.pushSubscription;
  return obj;
};

module.exports = mongoose.model('User', userSchema);

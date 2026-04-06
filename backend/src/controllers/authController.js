const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const { DEFAULT_ROLE_PERMISSIONS } = require('../config/permissions');

function parseUserAgent(ua = '') {
  const u = ua.toLowerCase();
  let browser = 'Navegador';
  let os = 'Sistema desconocido';
  let type = 'web';

  if (u.includes('expo') || u.includes('exponent') || u.includes('okhttp')) {
    browser = 'App Móvil'; type = 'mobile';
  } else if (u.includes('edg/') || u.includes('edge/')) browser = 'Edge';
  else if (u.includes('chrome') && !u.includes('chromium')) browser = 'Chrome';
  else if (u.includes('firefox')) browser = 'Firefox';
  else if (u.includes('safari') && !u.includes('chrome')) browser = 'Safari';
  else if (u.includes('opera') || u.includes('opr/')) browser = 'Opera';

  if (u.includes('iphone')) { os = 'iPhone'; type = 'mobile'; }
  else if (u.includes('ipad')) { os = 'iPad'; type = 'tablet'; }
  else if (u.includes('android')) {
    os = 'Android';
    type = u.includes('tablet') ? 'tablet' : 'mobile';
  } else if (u.includes('windows')) os = 'Windows';
  else if (u.includes('mac os')) os = 'macOS';
  else if (u.includes('linux')) os = 'Linux';

  return { browser, os, type, deviceName: `${browser} en ${os}` };
}

const qrCodes = new Map();

const generateTokens = (userId) => {
  const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE });
  const refreshToken = jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRE });
  return { token, refreshToken };
};

const generateQRCode = async (req, res) => {
  try {
    const { code, expiresAt } = req.body;
    if (!code || !expiresAt) {
      return res.status(400).json({ message: 'Código y expiración requeridos' });
    }

    qrCodes.set(code, {
      code,
      expiresAt,
      createdAt: Date.now()
    });

    setTimeout(() => {
      qrCodes.delete(code);
    }, (expiresAt - Math.floor(Date.now() / 1000)) * 1000);

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const qrLogin = async (req, res) => {
  try {
    const code = req.headers['x-qr-code'] || req.body.code;
    if (!code) {
      return res.status(400).json({ message: 'Código QR requerido' });
    }

    const qrData = qrCodes.get(code);
    if (!qrData) {
      return res.status(401).json({ message: 'Código QR inválido o expirado' });
    }

    const now = Math.floor(Date.now() / 1000);
    if (qrData.expiresAt < now) {
      qrCodes.delete(code);
      return res.status(401).json({ message: 'Código QR expirado' });
    }

    const userId = qrData.userId;
    if (!userId) {
      return res.status(400).json({ message: 'Código QR no ha sido vinculado' });
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Usuario no válido o inactivo' });
    }

    user.status = 'online';
    user.lastSeen = new Date();

    const deviceId = uuidv4();
    const { browser, os, type, deviceName } = parseUserAgent(req.headers['user-agent'] || '');
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.connection?.remoteAddress || '';

    if (!user.devices) user.devices = [];
    user.devices.push({
      deviceId,
      deviceName: req.body.deviceName || deviceName || 'Dispositivo móvil',
      deviceType: type || 'mobile',
      browser: browser || 'App móvil',
      os: os || 'Móvil',
      ip,
      lastSeen: new Date(),
      createdAt: new Date(),
      linkedByQR: true,
    });

    user.markModified('devices');
    await user.save();

    qrCodes.delete(code);

    const { token, refreshToken } = generateTokens(user._id);

    res.json({
      token,
      refreshToken,
      user: user.toJSON(),
      deviceId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const linkQRCode = async (req, res) => {
  try {
    const { code, userId } = req.body;
    if (!code || !userId) {
      return res.status(400).json({ message: 'Código y usuario requeridos' });
    }

    const qrData = qrCodes.get(code);
    if (!qrData) {
      return res.status(404).json({ message: 'Código QR no encontrado' });
    }

    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    const qrDeviceCount = (user.devices || []).filter(d => d.linkedByQR === true).length;
    if (qrDeviceCount >= 4) {
      return res.status(403).json({ message: 'Ya tienes 4 dispositivos vinculados. Desvincula uno para añadir otro.' });
    }

    qrCodes.set(code, {
      ...qrData,
      userId: user._id.toString(),
      linkedAt: Date.now()
    });

    // Notificar al navegador vía socket (namespace /qr, sin auth)
    if (req.io) {
      req.io.of('/qr').to(`qr:${code}`).emit('qr:linked', { code });
    }

    res.json({ ok: true, message: 'Código QR vinculado correctamente' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Usuario y contraseña requeridos' });
    }

    const user = await User.findOne({
      $or: [{ username }, { email: username }],
      isActive: true,
    });

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Credenciales incorrectas' });
    }

    user.status = 'online';
    user.lastSeen = new Date();

    const deviceId = req.body.deviceId || uuidv4();
    const { browser, os, type, deviceName } = parseUserAgent(req.headers['user-agent'] || '');
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.connection?.remoteAddress || '';

    if (!user.devices) user.devices = [];
    const existingIdx = user.devices.findIndex(d => d.deviceId === deviceId);
    if (existingIdx >= 0) {
      user.devices[existingIdx].lastSeen = new Date();
      user.devices[existingIdx].ip = ip;
    } else {
      const deviceType = type || 'mobile';

      if (deviceType === 'mobile') {
        // Solo 1 dispositivo móvil permitido — expulsar y eliminar los anteriores
        const oldMobileDeviceIds = user.devices
          .filter(d => d.deviceType === 'mobile' || d.linkedByQR === true)
          .map(d => d.deviceId);

        if (oldMobileDeviceIds.length > 0 && req.io) {
          const sockets = await req.io.in(`user:${user._id}`).allSockets();
          sockets.forEach(socketId => {
            const sock = req.io.sockets.sockets.get(socketId);
            if (sock && oldMobileDeviceIds.includes(sock.deviceId)) {
              sock.emit('device:removed', { message: 'Sesión cerrada: iniciaste sesión en otro dispositivo.' });
              setTimeout(() => sock.disconnect(true), 1000);
            }
          });
        }
        user.devices = user.devices.filter(d => d.deviceType !== 'mobile' && d.linkedByQR !== true);
      } else {
        // Web: máximo 4 sesiones. Si ya hay 4, eliminar la más antigua
        const webDevices = user.devices.filter(d => d.deviceType === 'web');
        if (webDevices.length >= 4) {
          const oldest = [...webDevices].sort((a, b) => new Date(a.lastSeen) - new Date(b.lastSeen))[0];
          if (oldest && req.io) {
            const sockets = await req.io.in(`user:${user._id}`).allSockets();
            sockets.forEach(socketId => {
              const sock = req.io.sockets.sockets.get(socketId);
              if (sock && sock.deviceId === oldest.deviceId) {
                sock.emit('device:removed', { message: 'Sesión cerrada: límite de 4 dispositivos web alcanzado.' });
                setTimeout(() => sock.disconnect(true), 1000);
              }
            });
          }
          user.devices = user.devices.filter(d => d.deviceId !== oldest.deviceId);
        }
      }

      user.devices.push({
        deviceId,
        deviceName: req.body.deviceName || deviceName || 'Dispositivo',
        deviceType,
        browser: browser || 'Desconocido',
        os: os || 'Desconocido',
        ip,
        lastSeen: new Date(),
        createdAt: new Date(),
        linkedByQR: false,
      });
    }
    user.markModified('devices');
    await user.save();

    const { token, refreshToken } = generateTokens(user._id);

    res.json({
      token,
      refreshToken,
      user: user.toJSON(),
      deviceId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const logout = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      status: 'offline',
      lastSeen: new Date(),
    });
    res.json({ message: 'Sesión cerrada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const refreshToken = async (req, res) => {
  try {
    const { refreshToken: token } = req.body;
    if (!token) return res.status(401).json({ message: 'Token requerido' });

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) return res.status(401).json({ message: 'Usuario no válido' });

    const tokens = generateTokens(user._id);
    res.json(tokens);
  } catch (error) {
    res.status(401).json({ message: 'Refresh token inválido' });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    res.json(user.toJSON());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { fullName, statusMessage, settings, status } = req.body;
    const updates = {};
    if (fullName) updates.fullName = fullName;
    if (statusMessage !== undefined) updates.statusMessage = statusMessage;
    if (settings) updates.settings = { ...req.user.settings, ...settings };
    if (status) {
      const valid = ['online', 'away', 'busy', 'offline'];
      if (valid.includes(status)) {
        updates.status = status;
        req.io && req.io.emit('user:status', { userId: req.user._id, status });
      }
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true });
    res.json(user.toJSON());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateAvatar = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No se subió ninguna imagen' });

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatarUrl },
      { new: true }
    );

    // Notificar a socket
    req.io && req.io.emit('user:avatar-updated', { userId: user._id, avatar: avatarUrl });

    res.json({ avatar: avatarUrl, user: user.toJSON() });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ message: 'Contraseña actual incorrecta' });
    }

    user.password = newPassword;
    await user.save();
    res.json({ message: 'Contraseña actualizada correctamente' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const savePushToken = async (req, res) => {
  try {
    const { pushToken } = req.body;
    if (!pushToken || !pushToken.startsWith('ExponentPushToken[')) {
      return res.status(400).json({ message: 'Token Expo inválido' });
    }
    await User.findByIdAndUpdate(req.user._id, { expoPushToken: pushToken });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getDevices = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const currentDeviceId = req.headers['x-device-id'] || '';
    const includeAll = req.query.all === 'true';
    
    const devices = (user.devices || [])
      .map(d => ({
        ...d.toObject ? d.toObject() : d,
        isCurrent: d.deviceId === currentDeviceId,
      }))
      .sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen));

    res.json(devices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteDevice = async (req, res) => {
  try {
    const { deviceId } = req.params;
    
    // Encontrar sockets de ese usuario con ese deviceId y desconectarlos
    if (req.io) {
      const sockets = await req.io.in(`user:${req.user._id}`).allSockets();
      sockets.forEach(socketId => {
        const socket = req.io.sockets.sockets.get(socketId);
        if (socket && socket.deviceId === deviceId) {
          socket.emit('device:removed', { message: 'Tu sesión ha sido cerrada por el administrador' });
          setTimeout(() => socket.disconnect(true), 1000);
        }
      });
    }

    await User.findByIdAndUpdate(req.user._id, {
      $pull: { devices: { deviceId } },
    });
    res.json({ message: 'Dispositivo eliminado' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const saveWebPushSubscription = async (req, res) => {
  try {
    const subscription = req.body;
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ message: 'Suscripción inválida' });
    }

    await User.findByIdAndUpdate(req.user._id, {
      pushSubscription: subscription,
    });

    res.json({ message: 'Suscripción guardada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteWebPushSubscription = async (req, res) => {
  try {
    const { endpoint } = req.body;
    
    const user = await User.findById(req.user._id);
    if (user.pushSubscription && user.pushSubscription.endpoint === endpoint) {
      await User.findByIdAndUpdate(req.user._id, {
        pushSubscription: null,
      });
    }

    res.json({ message: 'Suscripción eliminada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  login, logout, refreshToken, getMe, updateProfile, updateAvatar, changePassword, savePushToken,
  generateQRCode, qrLogin, linkQRCode, getDevices, deleteDevice,
  saveWebPushSubscription, deleteWebPushSubscription,
};

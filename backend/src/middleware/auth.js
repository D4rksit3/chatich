const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'No autorizado, token requerido' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');

    if (!req.user || !req.user.isActive) {
      return res.status(401).json({ message: 'Usuario no encontrado o inactivo' });
    }

    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token inválido o expirado' });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'No tienes permisos para esta acción' });
  }
  next();
};

const requirePermission = (permission) => (req, res, next) => {
  if (!req.user.hasPermission(permission)) {
    return res.status(403).json({ message: `Permiso requerido: ${permission}` });
  }
  next();
};

// API Key para integraciones externas
const apiKeyAuth = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== process.env.EXTERNAL_API_SECRET) {
    return res.status(401).json({ message: 'API Key inválida' });
  }
  next();
};

module.exports = { protect, requireRole, requirePermission, apiKeyAuth };

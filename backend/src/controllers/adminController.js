const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Settings = require('../models/Settings');
const AuditLog = require('../models/AuditLog');
const { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } = require('../config/permissions');

// ── USUARIOS ──────────────────────────────────────────
const createUser = async (req, res) => {
  try {
    const { username, fullName, email, password, role } = req.body;

    if (!username || !fullName || !email || !password) {
      return res.status(400).json({ message: 'Todos los campos son requeridos' });
    }

    const exists = await User.findOne({ $or: [{ username }, { email }] });
    if (exists) return res.status(400).json({ message: 'Usuario o email ya existe' });

    const permissions = DEFAULT_ROLE_PERMISSIONS[role || 'alumno'] || [];

    const user = await User.create({
      username, fullName, email, password,
      role: role || 'alumno',
      permissions,
      createdBy: req.user._id,
    });

    await AuditLog.create({
      user: req.user._id, action: 'create_user',
      resource: 'User', resourceId: user._id,
      details: { username, role },
      ip: req.ip,
    });

    res.status(201).json(user.toJSON());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateUser = async (req, res) => {
  try {
    const { fullName, email, role, isActive, permissions } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });

    if (fullName) user.fullName = fullName;
    if (email) user.email = email;
    if (role) {
      user.role = role;
      user.permissions = DEFAULT_ROLE_PERMISSIONS[role] || [];
    }
    if (permissions) user.permissions = permissions;
    if (isActive !== undefined) user.isActive = isActive;

    await user.save();

    await AuditLog.create({
      user: req.user._id, action: 'update_user',
      resource: 'User', resourceId: user._id,
      details: { changes: req.body }, ip: req.ip,
    });

    res.json(user.toJSON());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateUserByUsername = async (req, res) => {
  try {
    const { username } = req.params;
    const { fullName, email, role, isActive, permissions, status, password } = req.body;

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }

    if (fullName) user.fullName = fullName;
    if (email) {
      const existingEmail = await User.findOne({ email, _id: { $ne: user._id } });
      if (existingEmail) {
        return res.status(409).json({ success: false, message: 'Email ya está en uso por otro usuario' });
      }
      user.email = email;
    }
    if (role) {
      user.role = role;
      user.permissions = DEFAULT_ROLE_PERMISSIONS[role] || [];
    }
    if (permissions) user.permissions = permissions;
    if (isActive !== undefined) user.isActive = isActive;
    if (status) user.status = status;
    if (password) user.password = password;

    await user.save();

    await AuditLog.create({
      user: req.user._id, action: 'update_user_by_username',
      resource: 'User', resourceId: user._id,
      details: { username, changes: req.body }, ip: req.ip,
    });

    res.json({
      success: true,
      user: user.toJSON(),
      message: 'Usuario actualizado exitosamente por username',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const deleteUser = async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'No puedes eliminarte a ti mismo' });
    }

    await User.findByIdAndUpdate(req.params.id, { isActive: false });
    await AuditLog.create({
      user: req.user._id, action: 'delete_user',
      resource: 'User', resourceId: req.params.id, ip: req.ip,
    });

    res.json({ message: 'Usuario desactivado' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { newPassword } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });

    user.password = newPassword;
    await user.save();

    await AuditLog.create({
      user: req.user._id, action: 'reset_password',
      resource: 'User', resourceId: user._id, ip: req.ip,
    });

    res.json({ message: 'Contraseña restablecida' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateRolePermissions = async (req, res) => {
  try {
    const { role, permissions } = req.body;
    if (!['admin', 'auxiliar', 'alumno'].includes(role)) {
      return res.status(400).json({ message: 'Rol inválido' });
    }

    // Actualizar permisos para todos los usuarios de ese rol
    await User.updateMany({ role }, { $set: { permissions } });

    await AuditLog.create({
      user: req.user._id, action: 'update_role_permissions',
      details: { role, permissions }, ip: req.ip,
    });

    res.json({ message: 'Permisos actualizados para el rol', role, permissions });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateUserPermissions = async (req, res) => {
  try {
    const { permissions } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { permissions },
      { new: true }
    );
    if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });

    await AuditLog.create({
      user: req.user._id, action: 'update_user_permissions',
      resource: 'User', resourceId: user._id,
      details: { permissions }, ip: req.ip,
    });

    res.json(user.toJSON());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getRolePermissions = async (req, res) => {
  try {
    const { role } = req.params;
    if (!['admin', 'auxiliar', 'alumno'].includes(role)) {
      return res.status(400).json({ message: 'Rol inválido' });
    }

    const userWithRole = await User.findOne({ role }).select('permissions');
    if (!userWithRole) {
      return res.json({ permissions: DEFAULT_ROLE_PERMISSIONS[role] || [] });
    }

    res.json({ permissions: userWithRole.permissions || [] });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ── CONFIGURACIÓN ─────────────────────────────────────
const getSettings = async (req, res) => {
  try {
    const settings = await Settings.find();
    const obj = {};
    settings.forEach(s => { obj[s.key] = s.value; });
    res.json(obj);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateSettings = async (req, res) => {
  try {
    const updates = req.body;
    await Promise.all(Object.entries(updates).map(([key, value]) =>
      Settings.findOneAndUpdate({ key }, { key, value, updatedBy: req.user._id },
        { upsert: true, new: true })
    ));
    res.json({ message: 'Configuración guardada' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ── ESTADÍSTICAS ──────────────────────────────────────
const getStats = async (req, res) => {
  try {
    const [totalUsers, onlineUsers, totalMessages, totalGroups] = await Promise.all([
      User.countDocuments({ isActive: true }),
      User.countDocuments({ status: 'online' }),
      Message.countDocuments({ isDeleted: false }),
      Conversation.countDocuments({ type: 'group', isActive: true }),
    ]);

    const usersByRole = await User.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]);

    const recentActivity = await AuditLog.find()
      .populate('user', 'username fullName')
      .sort({ createdAt: -1 })
      .limit(20);

    res.json({ totalUsers, onlineUsers, totalMessages, totalGroups, usersByRole, recentActivity });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const logs = await AuditLog.find()
      .populate('user', 'username fullName')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await AuditLog.countDocuments();
    res.json({ logs, total });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ── API EXTERNA — GRUPOS ──────────────────────────────

const createGroupExternal = async (req, res) => {
  try {
    const { name, description, memberUsernames, memberIds } = req.body;
    if (!name) return res.status(400).json({ message: 'El campo name es requerido' });

    // Resolver usuarios por username o _id
    let userIds = [];
    if (memberIds?.length) {
      userIds = memberIds;
    } else if (memberUsernames?.length) {
      const users = await User.find({ username: { $in: memberUsernames }, isActive: true }).select('_id');
      userIds = users.map(u => u._id);
    }

    if (userIds.length === 0) {
      return res.status(400).json({ message: 'Se requiere al menos un miembro (memberIds o memberUsernames)' });
    }

    // El "dueño" del grupo es el primer admin activo del sistema
    const adminUser = await User.findOne({ role: 'admin', isActive: true }).select('_id');
    const ownerId = adminUser?._id || userIds[0];

    const participants = [
      { user: ownerId, role: 'owner' },
      ...userIds
        .filter(id => id.toString() !== ownerId.toString())
        .map(id => ({ user: id, role: 'member' })),
    ];

    const group = await Conversation.create({
      type: 'group',
      name,
      description: description || '',
      participants,
      createdBy: ownerId,
    });

    const populated = await Conversation.findById(group._id)
      .populate('participants.user', 'username fullName avatar role');

    res.status(201).json({ success: true, group: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getGroupsExternal = async (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const query = { type: 'group', isActive: true };
    if (search) query.name = { $regex: search, $options: 'i' };

    const groups = await Conversation.find(query)
      .populate('participants.user', 'username fullName avatar role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Conversation.countDocuments(query);
    res.json({ groups, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getGroupByIdExternal = async (req, res) => {
  try {
    const group = await Conversation.findOne({ _id: req.params.id, type: 'group' })
      .populate('participants.user', 'username fullName avatar role status');
    if (!group) return res.status(404).json({ message: 'Grupo no encontrado' });
    res.json(group);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const addMembersExternal = async (req, res) => {
  try {
    const { memberIds, memberUsernames } = req.body;

    const group = await Conversation.findOne({ _id: req.params.id, type: 'group' });
    if (!group) return res.status(404).json({ message: 'Grupo no encontrado' });

    let userIds = [];
    if (memberIds?.length) {
      userIds = memberIds;
    } else if (memberUsernames?.length) {
      const users = await User.find({ username: { $in: memberUsernames }, isActive: true }).select('_id');
      userIds = users.map(u => u._id.toString());
    } else {
      return res.status(400).json({ message: 'Se requiere memberIds o memberUsernames' });
    }

    const existingIds = group.participants.map(p => p.user.toString());
    const newIds = userIds.filter(id => !existingIds.includes(id.toString()));

    if (newIds.length === 0) {
      return res.status(400).json({ message: 'Todos los usuarios ya son miembros del grupo' });
    }

    newIds.forEach(id => group.participants.push({ user: id, role: 'member' }));
    await group.save();

    const updated = await Conversation.findById(group._id)
      .populate('participants.user', 'username fullName avatar role');

    res.json({ success: true, added: newIds.length, group: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const removeMemberExternal = async (req, res) => {
  try {
    const group = await Conversation.findOne({ _id: req.params.id, type: 'group' });
    if (!group) return res.status(404).json({ message: 'Grupo no encontrado' });

    const before = group.participants.length;
    group.participants = group.participants.filter(
      p => p.user.toString() !== req.params.userId
    );

    if (group.participants.length === before) {
      return res.status(404).json({ message: 'Usuario no es miembro del grupo' });
    }

    await group.save();
    res.json({ success: true, message: 'Miembro eliminado del grupo' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── API EXTERNA — USUARIOS ────────────────────────────
const createUserExternal = async (req, res) => {
  try {
    const { username, fullName, email, password, role, externalId } = req.body;

    if (!username || !fullName || !email || !password) {
      return res.status(400).json({ message: 'username, fullName, email y password son requeridos' });
    }

    const exists = await User.findOne({ $or: [{ username }, { email }] });
    if (exists) {
      return res.status(409).json({
        message: 'Usuario ya existe',
        user: exists.toJSON(),
      });
    }

    const permissions = DEFAULT_ROLE_PERMISSIONS[role || 'alumno'] || [];
    const user = await User.create({
      username, fullName, email, password,
      role: role || 'alumno',
      permissions,
      externalId: externalId || null,
    });

    res.status(201).json({
      success: true,
      user: user.toJSON(),
      message: 'Usuario creado exitosamente',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const { search, role, page = 1, limit = 50, isActive } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { username: { $regex: search, $options: 'i' } },
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }
    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive === 'true';

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await User.countDocuments(query);
    res.json({ users, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ── API EXTERNA — ACTUALIZAR USUARIO ─────────────────────
const updateUserExternal = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, email, role, isActive, externalId } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }

    if (fullName) user.fullName = fullName;
    if (email) {
      const existingEmail = await User.findOne({ email, _id: { $ne: user._id } });
      if (existingEmail) {
        return res.status(409).json({ success: false, message: 'Email ya está en uso por otro usuario' });
      }
      user.email = email;
    }
    if (role) {
      user.role = role;
      user.permissions = DEFAULT_ROLE_PERMISSIONS[role] || [];
    }
    if (isActive !== undefined) user.isActive = isActive;
    if (externalId !== undefined) user.externalId = externalId;

    await user.save();

    res.json({
      success: true,
      user: user.toJSON(),
      message: 'Usuario actualizado exitosamente',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── API EXTERNA — ACTUALIZAR GRUPO ─────────────────────
const updateGroupExternal = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, avatar } = req.body;

    const group = await Conversation.findOne({ _id: id, type: 'group' });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Grupo no encontrado' });
    }

    if (name) group.name = name;
    if (description !== undefined) group.description = description;
    if (avatar !== undefined) group.avatar = avatar;

    await group.save();

    const updated = await Conversation.findById(group._id)
      .populate('participants.user', 'username fullName avatar role');

    res.json({
      success: true,
      group: updated,
      message: 'Grupo actualizado exitosamente',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── API EXTERNA — CAMBIAR CONTRASEÑA ───────────────────
const changePasswordExternal = async (req, res) => {
  try {
    const { id } = req.params;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'currentPassword y newPassword son requeridos' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'La nueva contraseña debe tener al menos 6 caracteres' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Contraseña actual incorrecta' });
    }

    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Contraseña actualizada exitosamente',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createUser, updateUser, updateUserByUsername, deleteUser, resetPassword,
  updateRolePermissions, updateUserPermissions, getRolePermissions,
  getSettings, updateSettings, getStats, getAuditLogs,
  createUserExternal, getAllUsers, updateUserExternal, changePasswordExternal,
  createGroupExternal, getGroupsExternal, getGroupByIdExternal,
  addMembersExternal, removeMemberExternal, updateGroupExternal,
};

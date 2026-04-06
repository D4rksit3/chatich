const express = require('express');
const router = express.Router();
const { protect, requireRole, requirePermission, apiKeyAuth } = require('../middleware/auth');
const { PERMISSIONS } = require('../config/permissions');
const {
  createUser, updateUser, deleteUser, resetPassword,
  updateRolePermissions, updateUserPermissions, getRolePermissions,
  getSettings, updateSettings, getStats, getAuditLogs,
  createUserExternal, getAllUsers, updateUserByUsername,
} = require('../controllers/adminController');

// Rutas del panel de admin (requiere autenticación + permiso)
router.use(protect);

router.get('/stats', requirePermission(PERMISSIONS.VIEW_ADMIN_PANEL), getStats);
router.get('/audit-logs', requirePermission(PERMISSIONS.VIEW_AUDIT_LOGS), getAuditLogs);

router.get('/users', requirePermission(PERMISSIONS.MANAGE_USERS), getAllUsers);
router.post('/users', requirePermission(PERMISSIONS.MANAGE_USERS), createUser);
router.put('/users/username/:username', requirePermission(PERMISSIONS.MANAGE_USERS), updateUserByUsername);
router.put('/users/:id', requirePermission(PERMISSIONS.MANAGE_USERS), updateUser);
router.delete('/users/:id', requirePermission(PERMISSIONS.MANAGE_USERS), deleteUser);
router.post('/users/:id/reset-password', requirePermission(PERMISSIONS.MANAGE_USERS), resetPassword);
router.put('/users/:id/permissions', requirePermission(PERMISSIONS.MANAGE_PERMISSIONS), updateUserPermissions);

router.put('/roles/permissions', requirePermission(PERMISSIONS.MANAGE_PERMISSIONS), updateRolePermissions);
router.get('/roles/permissions/:role', requirePermission(PERMISSIONS.MANAGE_PERMISSIONS), getRolePermissions);

router.get('/settings', requirePermission(PERMISSIONS.MANAGE_SETTINGS), getSettings);
router.put('/settings', requirePermission(PERMISSIONS.MANAGE_SETTINGS), updateSettings);

module.exports = router;

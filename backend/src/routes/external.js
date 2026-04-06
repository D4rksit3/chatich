const express = require('express');
const router = express.Router();
const { apiKeyAuth } = require('../middleware/auth');
const {
  createUserExternal, getAllUsers, updateUserExternal, changePasswordExternal,
  createGroupExternal, getGroupsExternal, getGroupByIdExternal,
  addMembersExternal, removeMemberExternal, updateGroupExternal,
} = require('../controllers/adminController');

// API Externa - autenticación por API Key en header X-API-Key
router.use(apiKeyAuth);

// ── USUARIOS ──────────────────────────────────────────
router.post('/users', createUserExternal);
router.get('/users', getAllUsers);
router.put('/users/:id', updateUserExternal);
router.put('/users/:id/password', changePasswordExternal);

// ── GRUPOS ────────────────────────────────────────────
router.post('/groups', createGroupExternal);
router.get('/groups', getGroupsExternal);
router.get('/groups/:id', getGroupByIdExternal);
router.put('/groups/:id', updateGroupExternal);
router.post('/groups/:id/members', addMembersExternal);
router.delete('/groups/:id/members/:userId', removeMemberExternal);

module.exports = router;

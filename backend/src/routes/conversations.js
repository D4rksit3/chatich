const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadGroupAvatar } = require('../middleware/upload');
const { compressImage } = require('../middleware/imageProcessor');
const {
  getConversations, createOrGetDirect, createGroup,
  updateGroup, addMembers, removeMember, getConversationById,
  toggleSilence, getCommunities, createCommunity,
  archiveConversation, unarchiveConversation, getArchivedConversations, deleteConversation,
} = require('../controllers/conversationController');

router.use(protect);
router.get('/', getConversations);
router.get('/archived', getArchivedConversations);
router.post('/direct', createOrGetDirect);
router.post('/group', (req, res, next) => {
  uploadGroupAvatar.single('avatar')(req, res, (err) => {
    if (err) return next(err);
    compressImage(req, res, next);
  });
}, createGroup);
router.get('/communities', getCommunities);
router.post('/community', createCommunity);
router.get('/:id', getConversationById);
router.put('/:id', (req, res, next) => {
  uploadGroupAvatar.single('avatar')(req, res, (err) => {
    if (err) return next(err);
    if (req.file) compressImage(req, res, next);
    else next();
  });
}, updateGroup);
router.post('/:id/members', addMembers);
router.delete('/:id/members/:userId', removeMember);
router.put('/:id/silence', toggleSilence);
router.put('/:id/archive', archiveConversation);
router.put('/:id/unarchive', unarchiveConversation);
router.delete('/:id', deleteConversation);

module.exports = router;

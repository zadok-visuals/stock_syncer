const express = require('express');
const router = express.Router();
const invitationController = require('../controllers/invitation.controller');

router.get('/verify', invitationController.verifyToken);
router.post('/accept', invitationController.acceptInvite);

module.exports = router;

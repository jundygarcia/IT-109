const express = require('express');
const { verifyToken, requireRole } = require('../middleware/auth');
const { summary } = require('../controllers/analyticsController');

const router = express.Router();

// Only a logged-in admin can see analytics
router.get('/summary', verifyToken, requireRole('admin'), summary);

module.exports = router;
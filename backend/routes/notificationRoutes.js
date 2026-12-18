const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const c = require('../controllers/notificationController');

const router = express.Router();

// ---- Every logged-in user: own in-app notifications ----
router.get('/mine', verifyToken, query('unread').optional().isIn(['true', 'false']), validate, c.listMine);
router.get('/mine/unread-count', verifyToken, c.unreadCount);
router.patch('/read-all', verifyToken, c.markAllRead);
router.patch('/:id/read', verifyToken, param('id').isInt({ min: 1 }), validate, c.markRead);
router.delete('/:id', verifyToken, param('id').isInt({ min: 1 }), validate, c.removeMine);

// ---- Admin only ----
// View notification delivery history
router.get('/', verifyToken, requireRole('admin'),
  query('status').optional({ values: 'falsy' }).isIn(['pending', 'sent', 'failed', 'skipped']), validate,
  c.getNotifications);

// Send an announcement (in-app + e-mail when configured)
router.post('/broadcast', verifyToken, requireRole('admin'), [
  body('title').trim().isLength({ min: 3, max: 200 }).withMessage('Title must be 3 to 200 characters'),
  body('message').trim().isLength({ min: 3, max: 2000 }).withMessage('Message must be 3 to 2000 characters'),
  body('role').optional({ values: 'falsy' }).isIn(ROLES),
  body('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt()
], validate, c.broadcast);

// Send an email notification
router.post('/email', verifyToken, requireRole('admin'), [
  body('recipient_email').trim().isEmail().normalizeEmail({ gmail_remove_dots: false }),
  body('subject').trim().notEmpty().isLength({ max: 200 }),
  body('message').trim().notEmpty().isLength({ max: 5000 }),
  body('user_id').optional({ values: 'null' }).isInt({ min: 1 }),
  body('notification_type').optional().trim().isLength({ max: 50 })
], validate, c.sendNotification);

module.exports = router;

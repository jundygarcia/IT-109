
const express = require('express');
const {
  body,
  validationResult
} = require('express-validator');

const {
  verifyToken,
  requireRole
} = require('../middleware/auth');

const c = require('../controllers/notificationController');

const router = express.Router();

// Check validation errors
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      errors: errors.array()
    });
  }

  next();
};

// View notification history (Admin only)
router.get(
  '/',
  verifyToken,
  requireRole('admin'),
  c.getNotifications
);

// Send an email notification (Admin only)
router.post(
  '/email',
  verifyToken,
  requireRole('admin'),
  body('recipient_email').isEmail().normalizeEmail(),
  body('subject').trim().notEmpty().isLength({ max: 200 }),
  body('message').trim().notEmpty(),
  body('user_id').optional({ values: 'null' }).isInt({ min: 1 }),
  body('notification_type').optional().trim().isLength({ max: 50 }),
  validate,
  c.sendNotification
);

module.exports = router;

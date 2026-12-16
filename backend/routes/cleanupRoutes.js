
const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const c = require('../controllers/cleanupController');

const router = express.Router();

// Check validation errors
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  next();
};

// View all cleanup events
router.get(
  '/',
  verifyToken,
  requireRole('admin', 'collector', 'resident'),
  c.list
);

// View one cleanup event
router.get(
  '/:id',
  verifyToken,
  requireRole('admin', 'collector', 'resident'),
  param('id').isInt({ min: 1 }),
  validate,
  c.getOne
);

// Create cleanup event (admin only)
router.post(
  '/',
  verifyToken,
  requireRole('admin'),
  body('title').trim().notEmpty().isLength({ max: 150 }),
  body('description').optional({ values: 'null' }).trim(),
  body('barangay_id').isInt({ min: 1 }),
  body('event_date').isISO8601(),
  body('start_time').matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/),
  body('location').trim().notEmpty().isLength({ max: 255 }),
  validate,
  c.create
);

// Update cleanup event (admin only)
router.put(
  '/:id',
  verifyToken,
  requireRole('admin'),
  param('id').isInt({ min: 1 }),
  body('title').trim().notEmpty().isLength({ max: 150 }),
  body('description').optional({ values: 'null' }).trim(),
  body('barangay_id').isInt({ min: 1 }),
  body('event_date').isISO8601(),
  body('start_time').matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/),
  body('location').trim().notEmpty().isLength({ max: 255 }),
  body('status').isIn(['scheduled', 'completed', 'cancelled']),
  validate,
  c.update
);

// Delete cleanup event (admin only)
router.delete(
  '/:id',
  verifyToken,
  requireRole('admin'),
  param('id').isInt({ min: 1 }),
  validate,
  c.remove
);

module.exports = router;

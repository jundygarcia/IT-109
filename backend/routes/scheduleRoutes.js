const express = require('express');
const {
  body,
  param,
  validationResult
} = require('express-validator');

const {
  verifyToken,
  requireRole
} = require('../middleware/auth');

const c = require('../controllers/scheduleController');

const router = express.Router();

// Validate request data
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      errors: errors.array()
    });
  }

  next();
};

// Schedule validation rules
const scheduleRules = [
  body('route_name')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Route name must be 2-120 characters'),

  body('collection_day')
    .isIn([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday'
    ])
    .withMessage('Invalid collection day'),

  body('collection_time')
    .matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)
    .withMessage('Invalid collection time'),

  body('barangay_id')
    .isInt({ min: 1 })
    .withMessage('Valid barangay ID is required'),

  body('assigned_collector_id')
    .isInt({ min: 1 })
    .withMessage('Valid collector ID is required'),

  body('notes')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters')
];

// ADMIN AND COLLECTOR: View schedules
router.get(
  '/',
  verifyToken,
  requireRole('admin', 'collector'),
  c.list
);

// ADMIN AND COLLECTOR: View one schedule
router.get(
  '/:id',
  verifyToken,
  requireRole('admin', 'collector'),
  param('id').isInt({ min: 1 }),
  validate,
  c.getOne
);

// ADMIN ONLY: Create schedule
router.post(
  '/',
  verifyToken,
  requireRole('admin'),
  scheduleRules,
  validate,
  c.create
);

// ADMIN ONLY: Update schedule
router.put(
  '/:id',
  verifyToken,
  requireRole('admin'),
  param('id').isInt({ min: 1 }),
  scheduleRules,
  validate,
  c.update
);

// ADMIN ONLY: Delete schedule
router.delete(
  '/:id',
  verifyToken,
  requireRole('admin'),
  param('id').isInt({ min: 1 }),
  validate,
  c.remove
);

module.exports = router;
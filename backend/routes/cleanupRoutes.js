const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { CLEANUP_STATUSES, TIME_REGEX } = require('../config/constants');
const c = require('../controllers/cleanupController');

const router = express.Router();

const eventRules = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 150 }),
  body('description').optional({ values: 'null' }).trim().isLength({ max: 2000 }),
  body('barangay_id').isInt({ min: 1 }).withMessage('Choose a barangay').toInt(),
  body('event_date').isISO8601().withMessage('Invalid event date'),
  body('start_time').matches(TIME_REGEX).withMessage('Invalid start time'),
  body('end_time').optional({ values: 'falsy' }).matches(TIME_REGEX).withMessage('Invalid end time'),
  body('location').trim().notEmpty().withMessage('Location is required').isLength({ max: 255 }),
  body('latitude').optional({ values: 'null' }).isFloat({ min: -90, max: 90 }).toFloat(),
  body('longitude').optional({ values: 'null' }).isFloat({ min: -180, max: 180 }).toFloat(),
  body('max_participants').optional({ values: 'falsy' }).isInt({ min: 1, max: 10000 }).toInt()
];

// View cleanup events (all roles)
router.get('/', verifyToken, [
  query('status').optional({ values: 'falsy' }).isIn(CLEANUP_STATUSES),
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('upcoming').optional().isIn(['true', 'false'])
], validate, c.list);

router.get('/:id', verifyToken, param('id').isInt({ min: 1 }), validate, c.getOne);

// Create cleanup event (admin only) - new events must not be in the past
router.post('/', verifyToken, requireRole('admin'), [
  ...eventRules,
  body('event_date').custom((v) => v >= new Date(Date.now() - 86400000).toISOString().slice(0, 10))
    .withMessage('Event date cannot be in the past')
], validate, c.create);

// Update cleanup event (admin only)
router.put('/:id', verifyToken, requireRole('admin'), [
  param('id').isInt({ min: 1 }),
  ...eventRules,
  body('status').isIn(CLEANUP_STATUSES).withMessage('Invalid status')
], validate, c.update);

router.delete('/:id', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), validate, c.remove);

// Send reminder to registered residents (admin only)
router.post('/:id/remind', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), validate, c.remind);

module.exports = router;

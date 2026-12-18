const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { DAYS, TIME_REGEX } = require('../config/constants');
const c = require('../controllers/scheduleController');

const router = express.Router();

// Schedule validation rules
const scheduleRules = [
  body('route_name').trim().isLength({ min: 2, max: 120 }).withMessage('Route name must be 2-120 characters'),
  body('collection_day').isIn(DAYS).withMessage('Invalid collection day'),
  body('collection_time').matches(TIME_REGEX).withMessage('Invalid collection time'),
  body('barangay_id').isInt({ min: 1 }).withMessage('Valid barangay ID is required').toInt(),
  body('assigned_collector_id').isInt({ min: 1 }).withMessage('Valid collector ID is required').toInt(),
  body('notes').optional({ values: 'null' }).trim().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters'),
  body('is_active').optional().isBoolean().toBoolean()
];

// ALL ROLES: view schedules (filtered by role inside the controller)
router.get('/', verifyToken, [
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('collector_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('day').optional({ values: 'falsy' }).isIn(DAYS)
], validate, c.list);
router.get('/:id', verifyToken, param('id').isInt({ min: 1 }), validate, c.getOne);

// ADMIN ONLY: Create / update / delete
router.post('/', verifyToken, requireRole('admin'), scheduleRules, validate, c.create);
router.put('/:id', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), scheduleRules, validate, c.update);
router.delete('/:id', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), validate, c.remove);

module.exports = router;

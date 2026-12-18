const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { TRACKING_STATUSES } = require('../config/constants');
const c = require('../controllers/trackingController');

const router = express.Router();

// View tracking records (admin: all, collector: own, resident: own barangay)
router.get('/', verifyToken, [
  query('date').optional({ values: 'falsy' }).isISO8601(),
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601(),
  query('status').optional({ values: 'falsy' }).isIn(TRACKING_STATUSES),
  query('schedule_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 })
], validate, c.list);

router.get('/:id', verifyToken, param('id').isInt({ min: 1 }), validate, c.getOne);

// Create tracking record (admin, or collector for own schedule)
router.post('/', verifyToken, requireRole('admin', 'collector'), [
  body('schedule_id').isInt({ min: 1 }).toInt(),
  body('collection_date').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date')
], validate, c.create);

// Create today's (or a given date's) records for all matching schedules
router.post('/generate', verifyToken, requireRole('admin', 'collector'), [
  body('date').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date')
], validate, c.generate);

// Update collection status
router.patch('/:id/status', verifyToken, requireRole('admin', 'collector'), [
  param('id').isInt({ min: 1 }),
  body('status').isIn(TRACKING_STATUSES).withMessage('Status must be pending, ongoing or collected'),
  body('remarks').optional({ values: 'null' }).trim().isLength({ max: 500 })
], validate, c.updateStatus);

router.delete('/:id', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), validate, c.remove);

module.exports = router;

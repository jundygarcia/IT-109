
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

const c = require('../controllers/trackingController');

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

// View all tracking records
router.get(
  '/',
  verifyToken,
  requireRole('admin', 'collector'),
  c.list
);

// View one tracking record
router.get(
  '/:id',
  verifyToken,
  requireRole('admin', 'collector'),
  param('id').isInt({ min: 1 }),
  validate,
  c.getOne
);

// Create tracking record (admin only)
router.post(
  '/',
  verifyToken,
  requireRole('admin'),
  body('schedule_id').isInt({ min: 1 }),
  validate,
  c.create
);

// Update collection status
router.patch(
  '/:id/status',
  verifyToken,
  requireRole('admin', 'collector'),
  param('id').isInt({ min: 1 }),
  body('status').isIn([
    'pending',
    'ongoing',
    'collected'
  ]),
  body('remarks')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 500 }),
  validate,
  c.updateStatus
);

module.exports = router;

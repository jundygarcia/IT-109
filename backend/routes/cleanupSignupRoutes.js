
const express = require('express');
const { param, validationResult } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const c = require('../controllers/cleanupSignupController');

const router = express.Router();

// Check validation errors
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  next();
};

// View the logged-in resident's sign-ups
router.get(
  '/mine',
  verifyToken,
  requireRole('resident'),
  c.listMine
);

// View all sign-ups for one cleanup event (admin only)
router.get(
  '/:eventId/signups',
  verifyToken,
  requireRole('admin'),
  param('eventId').isInt({ min: 1 }),
  validate,
  c.listForEvent
);

// Register for a cleanup event (resident only)
router.post(
  '/:eventId/signup',
  verifyToken,
  requireRole('resident'),
  param('eventId').isInt({ min: 1 }),
  validate,
  c.signup
);

// Cancel registration (resident only)
router.patch(
  '/:eventId/signup/cancel',
  verifyToken,
  requireRole('resident'),
  param('eventId').isInt({ min: 1 }),
  validate,
  c.cancel
);

module.exports = router;

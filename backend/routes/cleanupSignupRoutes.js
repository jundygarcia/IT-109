const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const c = require('../controllers/cleanupSignupController');

const router = express.Router();

// View the logged-in resident's sign-ups
router.get('/mine', verifyToken, requireRole('resident'), c.listMine);

// View all sign-ups for one cleanup event (admin only)
router.get('/:eventId/signups', verifyToken, requireRole('admin'),
  param('eventId').isInt({ min: 1 }), validate, c.listForEvent);

// Register for a cleanup event (resident only)
router.post('/:eventId/signup', verifyToken, requireRole('resident'),
  param('eventId').isInt({ min: 1 }), validate, c.signup);

// Cancel registration (resident only)
router.patch('/:eventId/signup/cancel', verifyToken, requireRole('resident'),
  param('eventId').isInt({ min: 1 }), validate, c.cancel);

// Mark attendance (admin only)
router.patch('/:eventId/signups/:signupId/attendance', verifyToken, requireRole('admin'), [
  param('eventId').isInt({ min: 1 }),
  param('signupId').isInt({ min: 1 }),
  body('status').isIn(['attended', 'registered']).withMessage('Status must be attended or registered')
], validate, c.setAttendance);

module.exports = router;

const express = require('express');
const { query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { summary } = require('../controllers/analyticsController');

const router = express.Router();

// Only a logged-in admin can see analytics
router.get('/summary', verifyToken, requireRole('admin'), [
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601()
], validate, summary);

module.exports = router;

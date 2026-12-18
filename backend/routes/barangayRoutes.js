const express = require('express');
const { body, param } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const c = require('../controllers/barangayController');

const router = express.Router();

const rules = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2 to 100 characters'),
  body('center_lat').optional({ values: 'null' }).isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90').toFloat(),
  body('center_lng').optional({ values: 'null' }).isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180').toFloat()
];

// Public: needed by the registration form dropdown
router.get('/', c.list);
router.get('/:id', param('id').isInt({ min: 1 }), validate, c.getOne);

// Admin only
router.post('/', verifyToken, requireRole('admin'), rules, validate, c.create);
router.put('/:id', verifyToken, requireRole('admin'), [param('id').isInt({ min: 1 }), ...rules], validate, c.update);
router.delete('/:id', verifyToken, requireRole('admin'), param('id').isInt({ min: 1 }), validate, c.remove);

module.exports = router;

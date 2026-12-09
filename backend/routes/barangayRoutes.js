const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const c = require('../controllers/barangayController');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

const nameRule = body('name').trim().isLength({ min: 2, max: 100 }).escape();

// Public: needed by the registration form dropdown
router.get('/', c.list);
router.get('/:id', param('id').isInt(), validate, c.getOne);

// Admin only
router.post('/', verifyToken, requireRole('admin'), [nameRule], validate, c.create);
router.put('/:id', verifyToken, requireRole('admin'), [param('id').isInt(), nameRule], validate, c.update);
router.delete('/:id', verifyToken, requireRole('admin'), param('id').isInt(), validate, c.remove);

module.exports = router;
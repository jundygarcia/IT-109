const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const c = require('../controllers/userController');

const router = express.Router();
const ROLES = ['resident', 'collector', 'admin'];

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

// Every route below needs a valid token AND the admin role
router.use(verifyToken, requireRole('admin'));

router.get('/', c.list);
router.get('/:id', param('id').isInt(), validate, c.getOne);

router.post('/', [
  body('full_name').trim().isLength({ min: 2, max: 100 }).escape(),
  body('email').isEmail().normalizeEmail(),
  body('password').isString().bail().isByteLength({max:72}).hide()
  .isLength({ min: 8, max: 72 })
  .matches(/[A-Za-z]/)
  .matches(/\d/)
  .withMessage('Password must be 8 to 72 characters with letters and numbers'),
  body('role').isIn(ROLES),
  body('barangay_id').optional().isInt()
], validate, c.create);

router.put('/:id', [
  param('id').isInt(),
  body('full_name').optional().trim().isLength({ min: 2, max: 100 }).escape(),
  body('role').optional().isIn(ROLES),
  body('barangay_id').optional().isInt(),
  body('is_active').optional().isBoolean()
], validate, c.update);

router.delete('/:id', param('id').isInt(), validate, c.remove);

module.exports = router;
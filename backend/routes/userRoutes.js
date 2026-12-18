const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const c = require('../controllers/userController');

const router = express.Router();

const password = (field, optional) => {
  let chain = body(field);
  if (optional) chain = chain.optional({ values: 'falsy' });
  return chain.isLength({ min: 8, max: 72 }).matches(/[A-Za-z]/).matches(/\d/)
    .withMessage('Password must be 8 to 72 characters with letters and numbers');
};
const phone = body('phone').optional({ values: 'falsy' }).trim().matches(/^[0-9+\-\s()]{7,20}$/)
  .withMessage('Enter a valid phone number');

// Every route below needs a valid token AND the admin role
router.use(verifyToken, requireRole('admin'));

router.get('/', [
  query('role').optional({ values: 'falsy' }).isIn(ROLES),
  query('status').optional({ values: 'falsy' }).isIn(['active', 'inactive']),
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('search').optional().isString().isLength({ max: 100 })
], validate, c.list);

router.get('/:id', param('id').isInt({ min: 1 }), validate, c.getOne);

router.post('/', [
  body('full_name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2 to 100 characters'),
  body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
  password('password'),
  body('role').isIn(ROLES).withMessage('Role must be resident, collector or admin'),
  body('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  phone
], validate, c.create);

router.put('/:id', [
  param('id').isInt({ min: 1 }),
  body('full_name').optional().trim().isLength({ min: 2, max: 100 }),
  body('role').optional().isIn(ROLES),
  body('barangay_id').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('is_active').optional().isBoolean().toBoolean(),
  password('password', true),
  phone
], validate, c.update);

router.patch('/:id/status', [
  param('id').isInt({ min: 1 }),
  body('is_active').isBoolean().withMessage('is_active must be true or false').toBoolean()
], validate, c.setStatus);

router.delete('/:id', param('id').isInt({ min: 1 }), validate, c.remove);

module.exports = router;

const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { COMPLIANCE_STATUSES, SEGREGATION_TYPES } = require('../config/constants');
const c = require('../controllers/segregationController');

const router = express.Router();

const kg = (f) => body(f).optional({ values: 'falsy' })
  .isFloat({ min: 0, max: 10000 }).withMessage('Weight must be between 0 and 10000 kg').toFloat();

const rules = (optional) => {
  const o = (chain) => (optional ? chain.optional() : chain);
  return [
    o(body('household_or_area')).trim().isLength({ min: 2, max: 150 }).withMessage('Household or area name must be 2 to 150 characters'),
    o(body('compliance_status')).isIn(COMPLIANCE_STATUSES).withMessage('Choose a compliance status'),
    body('log_type').optional().isIn(SEGREGATION_TYPES),
    body('log_date').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date')
      .custom((v) => new Date(v) <= new Date(Date.now() + 86400000)).withMessage('Log date cannot be in the future'),
    body('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    kg('biodegradable_kg'), kg('recyclable_kg'), kg('residual_kg'), kg('special_kg'),
    body('notes').optional({ values: 'null' }).trim().isLength({ max: 500 })
  ];
};

router.use(verifyToken);

router.get('/', [
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('compliance_status').optional({ values: 'falsy' }).isIn(COMPLIANCE_STATUSES),
  query('log_type').optional({ values: 'falsy' }).isIn(SEGREGATION_TYPES),
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601(),
  query('search').optional().isString().isLength({ max: 100 })
], validate, c.list);
router.get('/:id', param('id').isInt({ min: 1 }), validate, c.getOne);
router.post('/', rules(false), validate, c.create);
router.put('/:id', [param('id').isInt({ min: 1 }), ...rules(true)], validate, c.update);
router.delete('/:id', param('id').isInt({ min: 1 }), validate, c.remove);

module.exports = router;

const express = require('express');
const { body, param, query } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { singlePhoto } = require('../middleware/upload');
const { REPORT_STATUSES } = require('../config/constants');
const c = require('../controllers/reportController');

const router = express.Router();

const fields = (optional) => {
  const o = (chain) => (optional ? chain.optional() : chain);
  return [
    o(body('title')).trim().isLength({ min: 3, max: 150 }).withMessage('Title must be 3 to 150 characters'),
    o(body('description')).trim().isLength({ min: 10, max: 2000 }).withMessage('Description must be 10 to 2000 characters'),
    o(body('latitude')).isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90').toFloat(),
    o(body('longitude')).isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180').toFloat(),
    body('address').optional({ values: 'falsy' }).trim().isLength({ max: 255 }),
    body('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Invalid barangay').toInt()
  ];
};

const listRules = [
  query('status').optional({ values: 'falsy' }).isIn(REPORT_STATUSES),
  query('barangay_id').optional({ values: 'falsy' }).isInt({ min: 1 }),
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601(),
  query('search').optional().isString().isLength({ max: 100 })
];

router.use(verifyToken);

router.get('/', listRules, validate, c.list);
router.get('/map', listRules, validate, c.mapMarkers);
router.get('/:id', param('id').isInt({ min: 1 }), validate, c.getOne);

router.post('/', requireRole('resident'), singlePhoto('photo'), fields(false), validate, c.create);
router.put('/:id', requireRole('resident'), singlePhoto('photo'),
  [param('id').isInt({ min: 1 }), ...fields(true)], validate, c.update);
router.delete('/:id', requireRole('resident', 'admin'), param('id').isInt({ min: 1 }), validate, c.remove);

router.patch('/:id/status', requireRole('admin'), [
  param('id').isInt({ min: 1 }),
  body('status').isIn(REPORT_STATUSES).withMessage('Invalid status'),
  body('remarks').optional({ values: 'falsy' }).trim().isLength({ max: 500 })
], validate, c.updateStatus);

module.exports = router;

const express = require('express');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const { register, login, me } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
};

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { message: 'Too many attempts, try again later' }
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: { message: 'Too many accounts created, try again later' }
});

router.post('/register', registerLimiter, [
  body('full_name').trim().isLength({ min: 2, max: 100 }).escape(),
  body('email').isEmail().normalizeEmail(),
  body('password').isString().bail().isByteLength({max:72}).hide()
    .isLength({ min: 8, max: 72 })
    .matches(/[A-Za-z]/)
    .matches(/\d/)
    .withMessage('Password must be 8 to 72 characters with letters and numbers'),
  body('barangay_id').optional().isInt()
], validate, register);

router.post('/login', loginLimiter, [
  body('email').isEmail().normalizeEmail(),
  body('password').isString().bail().isByteLength({max:72}).hide().notEmpty()
], validate, login);

router.get('/me', verifyToken, me);

module.exports = router;
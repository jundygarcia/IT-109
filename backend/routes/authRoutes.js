const express = require('express');
const { body } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');
const validate = require('../middleware/validate');

const passwordRule = (field) => body(field)
  .isLength({ min: 8, max: 72 })
  .matches(/[A-Za-z]/)
  .matches(/\d/)
  .withMessage('Password must be 8 to 72 characters with letters and numbers');

const phoneRule = body('phone').optional({ values: 'falsy' }).trim()
  .matches(/^[0-9+\-\s()]{7,20}$/).withMessage('Enter a valid phone number');

module.exports = (authLimit = 10) => {
  const router = express.Router();

  // Brute-force protection: only a few login attempts per 15 minutes per IP
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: authLimit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { message: 'Too many login attempts. Please wait 15 minutes and try again.' }
  });
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: authLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many accounts created, try again later' }
  });

  router.post('/register', registerLimiter, [
    body('full_name').trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2 to 100 characters'),
    body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
    passwordRule('password'),
    body('barangay_id').isInt({ min: 1 }).withMessage('Please select your barangay').toInt(),
    phoneRule
  ], validate, c.register);

  router.post('/login', loginLimiter, [
    body('email').trim().isEmail().withMessage('Enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
    body('password').isString().notEmpty().withMessage('Password is required')
  ], validate, c.login);

  router.get('/me', verifyToken, c.me);

  router.put('/me', verifyToken, [
    body('full_name').optional().trim().isLength({ min: 2, max: 100 }),
    phoneRule,
    body('barangay_id').optional().isInt({ min: 1 }).toInt()
  ], validate, c.updateMe);

  router.put('/me/password', verifyToken, [
    body('current_password').isString().notEmpty(),
    passwordRule('new_password')
  ], validate, c.changePassword);

  return router;
};

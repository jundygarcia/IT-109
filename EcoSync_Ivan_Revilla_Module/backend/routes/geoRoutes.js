const express = require('express');
const { query } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const { verifyToken } = require('../middleware/auth');
const validate = require('../middleware/validate');
const geo = require('../services/geocodingService');

/*
 * Geocoding proxy (Ivan Revilla - maps integration)
 * The browser asks our server, our server asks OpenStreetMap Nominatim.
 * This keeps the usage policy (User-Agent, caching, 1 request/second).
 */
const router = express.Router();
router.use(verifyToken, rateLimit({ windowMs: 60 * 1000, limit: 30, message: { message: 'Too many map searches, wait a minute' } }));

router.get('/search', query('q').trim().isLength({ min: 3, max: 200 }).withMessage('Type at least 3 characters'), validate,
  async (req, res) => {
    try {
      res.json(await geo.search(req.query.q.trim()));
    } catch (err) {
      res.status(err.status || 502).json({ message: 'Address search is unavailable right now. Click the map to place the pin manually.' });
    }
  });

router.get('/reverse', [
  query('lat').isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90'),
  query('lng').isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180')
], validate, async (req, res) => {
  try {
    res.json(await geo.reverse(Number(req.query.lat), Number(req.query.lng)));
  } catch (err) {
    res.status(err.status || 502).json({ message: 'Address lookup is unavailable right now. You can type the address yourself.' });
  }
});

module.exports = router;

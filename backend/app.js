require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const path = require('path');
const pool = require('./config/db');

/**
 * Builds the Express application. server.js starts it; the automated tests
 * create their own copy so they can run on a random port.
 */
function createApp(options = {}) {
  const app = express();
  const authLimit = options.authLimit ?? (Number(process.env.AUTH_RATE_LIMIT_MAX) || 10);
  const apiLimit = options.apiLimit ?? (Number(process.env.API_RATE_LIMIT_MAX) || 600);

  app.disable('x-powered-by');

  // Secure HTTP headers, including a Content Security Policy that only allows
  // our own scripts plus OpenStreetMap map tiles.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null
      }
    },
    crossOriginEmbedderPolicy: false
  }));

  const origins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',').map((s) => s.trim()).filter(Boolean);
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '20kb' }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));

  // General limit for the whole API
  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: apiLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests, please slow down' }
  }));
  app.locals.authLimit = authLimit;

  // Frontend files and third-party browser libraries served locally
  app.use(express.static(path.join(__dirname, 'public')));
  app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules', 'leaflet', 'dist')));
  app.use('/vendor/chart.js', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));
  // Uploaded report photos (random file names; never executed)
  app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
    fallthrough: false,
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff')
  }));

  // ---- API routes ----
  // Jundy Tautjo - core, security, government side
  app.use('/api/auth', require('./routes/authRoutes')(authLimit));
  app.use('/api/users', require('./routes/userRoutes'));
  app.use('/api/barangays', require('./routes/barangayRoutes'));
  app.use('/api/analytics', require('./routes/analyticsRoutes'));
  // Ivan Revilla - resident side and maps
  app.use('/api/reports', require('./routes/reportRoutes'));
  app.use('/api/segregation', require('./routes/segregationRoutes'));
  app.use('/api/geo', require('./routes/geoRoutes'));
  // Hector - collection operations and notifications
  app.use('/api/schedules', require('./routes/scheduleRoutes'));
  app.use('/api/tracking', require('./routes/trackingRoutes'));
  app.use('/api/cleanup-events', require('./routes/cleanupRoutes'));
  app.use('/api/cleanup-signups', require('./routes/cleanupSignupRoutes'));
  app.use('/api/notifications', require('./routes/notificationRoutes'));

  // Public settings the browser needs (no secrets)
  app.get('/api/config', (req, res) => {
    res.json({
      map: {
        lat: Number(process.env.MAP_DEFAULT_LAT) || 14.5995,
        lng: Number(process.env.MAP_DEFAULT_LNG) || 120.9842,
        zoom: Number(process.env.MAP_DEFAULT_ZOOM) || 14
      },
      geocoder: (process.env.GEOCODER || 'nominatim').toLowerCase(),
      email_enabled: require('./services/emailService').isEnabled(),
      max_upload_mb: Number(process.env.MAX_UPLOAD_MB) || 5
    });
  });

  app.get('/api/health', async (req, res) => {
    try {
      const r = await pool.query('SELECT current_database() AS db, NOW() AS time');
      res.json({ status: 'ok', database: 'connected', db_name: r.rows[0].db, server_time: r.rows[0].time });
    } catch (err) {
      console.error('Health check failed:', err.message);
      res.status(500).json({ status: 'error', database: 'disconnected' });
    }
  });

  // Unknown API routes
  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

  // Unknown pages -> friendly 404 page
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

  // Error handler: no stack traces or SQL details are sent to the client
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request too large' });
    if (err.status === 404 || err.statusCode === 404) return res.status(404).json({ message: 'Not found' });
    if (err.code === '23505') return res.status(409).json({ message: 'This record already exists' });
    if (err.code === '23503') return res.status(409).json({ message: 'This record is linked to other data' });
    if (err.code === '22P02' || err.code === '22007' || err.code === '22008') {
      return res.status(400).json({ message: 'Invalid value' });
    }
    if (err.code === '23514') return res.status(400).json({ message: 'A value is outside the allowed range' });
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  });

  return app;
}

module.exports = createApp;

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const pool = require('./config/db');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
app.use(express.json({ limit: '10kb' }));

// General limit for the whole API
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please slow down' }
}));

app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/barangays', require('./routes/barangayRoutes'));
app.use('/api/schedules', require('./routes/scheduleRoutes'));
app.use('/api/tracking', require('./routes/trackingRoutes'));
app.use('/api/cleanup-events', require('./routes/cleanupRoutes'));
app.use('/api/cleanup-signups', require('./routes/cleanupSignupRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
// Ivan's and Hector's routes will be added here when their code is merged

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error' });
  }
});

// Unknown API routes
app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

// Error handler: no stack traces are sent to the client
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request too large' });
  console.error(err.message);
  res.status(500).json({ message: 'Server error' });
});

app.listen(process.env.PORT, () =>
  console.log(`EcoSync API running on port ${process.env.PORT}`)
);
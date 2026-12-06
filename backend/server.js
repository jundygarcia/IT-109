const path = require('path');
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pool = require('./config/db');

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/barangays', require('./routes/barangayRoutes'));
app.use('/api/schedules', require('./routes/scheduleRoutes'));
app.use('/api/tracking', require('./routes/trackingRoutes'));
app.use('/api/cleanup-events', require('./routes/cleanupRoutes'));
app.use('/api/cleanup-signups', require('./routes/cleanupSignupRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error' });
  }
});

app.listen(process.env.PORT, () =>
  console.log(`EcoSync API running on port ${process.env.PORT}`)
);
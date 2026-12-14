require('dotenv').config({path:require('node:path').resolve(__dirname,'.env'),quiet:true});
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

app.use(helmet({contentSecurityPolicy:{directives:{scriptSrc:["'self'","https://unpkg.com"],styleSrc:["'self'","https://unpkg.com","'unsafe-inline'"],imgSrc:["'self'","data:","blob:","https://*.tile.openstreetmap.org","https://unpkg.com"]}}}));
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
app.use((req,res,next) => express.json({limit: /^\/api\/dumping-reports(?:\/\d+)?$/.test(req.path) && ['POST','PUT'].includes(req.method) ? '7mb' : '10kb'})(req,res,next));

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
app.use('/api', require('./routes/residentRoutes'));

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


async function start() {
  const port = Number(process.env.PORT || 3000);
  await pool.query('SELECT id FROM users LIMIT 0');
  const server = app.listen(port, process.env.BIND_HOST || undefined, err => {
    if (err) {
      console.error('Server listen failed', err.code);
      process.exit(1);
    }
    console.log('EcoSync API running on port', server.address().port);
    process.send?.({port:server.address().port});
    require('./services/reportNotification').startReportNotificationWorker();
  });
}
start().catch(err => {
  console.error('Check database configuration and schema', err.code);
  process.exit(1);
});

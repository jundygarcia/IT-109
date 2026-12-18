require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });
const pool = require('./config/db');
const createApp = require('./app');
const { flush } = require('./services/notificationService');

// Refuse to start with a missing or weak JWT secret
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters. Set it in backend/.env');
  console.error('Tip: run  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  process.exit(1);
}
for (const key of ['DB_USER', 'DB_NAME']) {
  if (!process.env[key]) {
    console.error(`${key} is missing in backend/.env (copy .env.example to .env first)`);
    process.exit(1);
  }
}

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

(async () => {
  try {
    const r = await pool.query('SELECT current_database() AS db');
    const t = await pool.query(`SELECT to_regclass('public.dumping_reports') AS t`);
    console.log(`Database connected: ${r.rows[0].db}`);
    if (!t.rows[0].t) {
      console.warn('WARNING: tables are missing. Run "npm run db:setup" in the backend folder.');
    }
  } catch (err) {
    console.error('Could not connect to PostgreSQL:', err.message);
    console.error('Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME in backend/.env');
  }

  const server = app.listen(PORT, () => {
    console.log(`EcoSync running at http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await flush();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();

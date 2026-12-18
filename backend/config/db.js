const { Pool, types } = require('pg');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });

// Return DATE columns as plain 'YYYY-MM-DD' strings so dates never shift
// because of time zones (e.g. 2026-12-20 becoming 2026-12-19T16:00:00Z).
types.setTypeParser(1082, (value) => value);
// Return NUMERIC columns (coordinates, kilograms) as JavaScript numbers.
types.setTypeParser(1700, (value) => (value === null ? null : parseFloat(value)));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  max: 10
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err.message);
});

module.exports = pool;

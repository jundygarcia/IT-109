/*
 * npm run db:setup
 * 1. Creates the database named in DB_NAME if it does not exist yet.
 * 2. Applies every file in database/migrations/ that has not been applied.
 *    Applied files are remembered in the schema_migrations table, so this is
 *    safe to run again and it never deletes existing data.
 * Add --seed to also load the demo data (database/seed.sql).
 */
const fs = require('fs');
const path = require('path');
const { connect } = require('./sqlRunner');

const MIGRATIONS = path.join(__dirname, '..', '..', 'database', 'migrations');

async function ensureDatabase() {
  const name = process.env.DB_NAME;
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name || '')) {
    throw new Error('DB_NAME must contain only letters, numbers and underscores');
  }
  try {
    const c = await connect();
    await c.end();
  } catch (err) {
    if (err.code !== '3D000') throw err; // 3D000 = database does not exist
    console.log(`Database "${name}" not found - creating it...`);
    const admin = await connect('postgres');
    await admin.query(`CREATE DATABASE "${name}"`);
    await admin.end();
  }
}

async function main() {
  await ensureDatabase();
  const client = await connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    const done = new Set((await client.query('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
    const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
    let applied = 0;
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
      process.stdout.write(`Applying ${file} ... `);
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log('done');
        applied += 1;
      } catch (err) {
        await client.query('ROLLBACK');
        console.log('FAILED');
        throw new Error(`${file}: ${err.message}`);
      }
    }
    console.log(applied ? `${applied} migration(s) applied.` : 'Database is already up to date.');

    if (process.argv.includes('--seed')) {
      const seed = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'seed.sql'), 'utf8');
      console.log('Loading demo data (seed.sql) ...');
      await client.query(seed);
    }
  } finally {
    await client.end();
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error('Database setup failed:', err.message);
  if (err.code === '28P01') console.error('Wrong DB_USER or DB_PASSWORD in backend/.env');
  if (err.code === 'ECONNREFUSED') console.error('PostgreSQL is not running or DB_HOST/DB_PORT is wrong');
  process.exit(1);
});

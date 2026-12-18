// npm run db:seed  - loads database/seed.sql (fictional demo data, safe to re-run)
const fs = require('fs');
const path = require('path');
const { connect } = require('./sqlRunner');

(async () => {
  const client = await connect();
  try {
    await client.query(fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'seed.sql'), 'utf8'));
    console.log('Seed finished.');
  } finally {
    await client.end();
  }
})().catch((err) => {
  console.error('Seed failed:', err.message);
  console.error('Did you run "npm run db:setup" first?');
  process.exit(1);
});

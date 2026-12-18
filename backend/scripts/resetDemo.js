// npm run db:reset-demo -- --yes
// OPTIONAL and DESTRUCTIVE: removes only the demo data (see database/reset_demo_data.sql)
const fs = require('fs');
const path = require('path');
const { connect } = require('./sqlRunner');

if (!process.argv.includes('--yes')) {
  console.log('This deletes all demo accounts (@ecosync.demo), demo barangays and their records.');
  console.log('Real data is kept. To continue run:  npm run db:reset-demo -- --yes');
  process.exit(0);
}

(async () => {
  const client = await connect();
  try {
    const res = await client.query(fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'reset_demo_data.sql'), 'utf8'));
    const kept = [].concat(res).find((r) => r.command === 'SELECT');
    if (kept && kept.rows.length) {
      console.log('Kept these demo barangays because real users still use them:', kept.rows.map((r) => Object.values(r)[0]).join(', '));
    }
    console.log('Demo data removed.');
  } finally {
    await client.end();
  }
})().catch((err) => { console.error('Reset failed:', err.message); process.exit(1); });

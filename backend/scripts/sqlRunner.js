// Small helper used by the setup scripts: connects with the .env settings.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const { Client } = require('pg');

function config(database) {
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: database || process.env.DB_NAME
  };
}

async function connect(database) {
  const client = new Client(config(database));
  await client.connect();
  // Show PostgreSQL NOTICE messages (e.g. from seed.sql)
  client.on('notice', (n) => {
    if (!/does not exist, skipping|already exists, skipping/.test(n.message)) console.log('  NOTICE:', n.message);
  });
  return client;
}

module.exports = { connect, config };

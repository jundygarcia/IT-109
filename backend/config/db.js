const { Pool } = require('pg');
require('dotenv').config({path:require('node:path').resolve(__dirname,'../.env'),quiet:true});

require('pg').types.setTypeParser(1082, value => value); // Preserve calendar dates across time zones
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  max: 10
});

module.exports = pool;

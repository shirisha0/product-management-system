const { Pool } = require('pg');
const config = require('./env');

const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Execute a parameterized SQL query to prevent SQL injection.
 * @param {string} text
 * @param {Array} params
 */
async function query(text, params = []) {
  return pool.query(text, params);
}

module.exports = { pool, query };

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const db = require('../config/db');

async function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token missing.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid or expired access token.' });
  }

  try {
    // Authoritative role/existence check so deleted or demoted users lose access immediately.
    const { rows } = await db.query('SELECT id, email, name, role FROM users WHERE id = $1', [
      payload.sub,
    ]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    req.user = rows[0];
    return next();
  } catch (err) {
    return next(err); // DB outage is a 500, not a forced logout
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions.' });
    }
    return next();
  };
}

module.exports = { authenticateJWT, requireRole };

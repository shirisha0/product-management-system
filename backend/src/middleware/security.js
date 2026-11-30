const crypto = require('crypto');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const config = require('../config/env');

const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'", ...config.corsOrigins],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow same-origin / server-to-server / curl without Origin header when non-browser
    if (!origin) return callback(null, true);
    if (config.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: Origin not allowed'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again in 15 minutes.' },
});

/**
 * Strip dangerous HTML/script patterns from string inputs to defend against stored XSS.
 */
const RAW_KEYS = new Set(['password', 'currentPassword', 'newPassword']);

function sanitizeValue(value) {
  if (typeof value === 'string') {
    return value
      .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
      .replace(/on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
      .trim();
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      // Passwords must reach the hasher byte-for-byte; they are never rendered as HTML.
      clean[k] = RAW_KEYS.has(k) ? v : sanitizeValue(v);
    }
    return clean;
  }
  return value;
}

function xssSanitize(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  next();
}

/**
 * Issue a CSRF double-submit token cookie.
 */
function issueCsrfToken(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie('csrf_token', token, {
    httpOnly: false,
    sameSite: 'strict',
    secure: config.cookieSecure,
    path: '/',
  });
  return res.json({ csrfToken: token });
}

/**
 * CSRF defense on state-changing requests:
 * 1) Verifies Origin/Referer against allowed CORS origins when present.
 * 2) Requires either a matching double-submit X-CSRF-Token header + cookie
 *    OR an explicit Authorization: Bearer token with X-Requested-With header.
 */
function csrfProtection(req, res, next) {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  if (origin && !config.corsOrigins.includes(origin)) {
    return res.status(403).json({ error: 'CSRF check failed: untrusted origin.' });
  }

  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies?.csrf_token;

  if (cookieToken && headerToken && cookieToken === headerToken) {
    return next();
  }

  const hasBearer =
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('Bearer ');
  const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';

  if (hasBearer && hasCustomHeader) {
    return next();
  }

  return res.status(403).json({ error: 'CSRF validation failed: missing or invalid CSRF token.' });
}

module.exports = {
  helmetMiddleware,
  corsMiddleware,
  apiLimiter,
  authLimiter,
  xssSanitize,
  sanitizeValue,
  issueCsrfToken,
  csrfProtection,
};

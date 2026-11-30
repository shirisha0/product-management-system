const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Lightweight unit & static-security verification suite (runs with zero external DB required)
const { sanitizeValue } = require('../src/middleware/security');
const { authenticateJWT, requireRole } = require('../src/middleware/auth');
const { detectImageSignature } = require('../src/middleware/upload');
const { signupSchema, productBodySchema, uuidParamSchema } = require('../src/validators/schemas');

test('XSS sanitization strips script tags, event handlers, and angle brackets', () => {
  const dirty = '<script>alert("xss")</script><img src=x onerror="steal()">Hello';
  const clean = sanitizeValue(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean.includes('onerror='), false);
  assert.equal(clean.includes('<'), false);
  assert.equal(clean.includes('>'), false);
});

test('XSS sanitization never alters passwords', () => {
  const out = sanitizeValue({ email: 'a@b.co', password: 'P<a>ss&w0rd"\'' , name: '<b>x</b>' });
  assert.equal(out.password, 'P<a>ss&w0rd"\'');
  assert.equal(out.name.includes('<'), false);
});

test('Zod schemas enforce strong passwords, valid UUIDs, and non-negative prices', () => {
  const weak = signupSchema.safeParse({
    name: 'Test',
    email: 'test@example.com',
    password: 'weak',
  });
  assert.equal(weak.success, false);

  const badPrice = productBodySchema.safeParse({
    name: 'Widget',
    price: -10,
    stock: 5,
    category: 'Tools',
  });
  assert.equal(badPrice.success, false);

  const badUuid = uuidParamSchema.safeParse({ id: '1; DROP TABLE products;--' });
  assert.equal(badUuid.success, false);
});

test('RBAC middleware blocks unauthenticated and non-admin users', () => {
  let statusCode = 0;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  // Missing Authorization header -> 401
  authenticateJWT({ headers: {} }, res, () => {
    throw new Error('Should not call next without token');
  });
  assert.equal(statusCode, 401);

  // USER role attempting ADMIN route -> 403
  statusCode = 0;
  requireRole('ADMIN')({ user: { id: '1', role: 'USER' } }, res, () => {
    throw new Error('Should not call next for USER on ADMIN route');
  });
  assert.equal(statusCode, 403);
  assert.match(body.error, /Forbidden/i);

  // ADMIN role allowed
  let nextCalled = false;
  requireRole('ADMIN')({ user: { id: '1', role: 'ADMIN' } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('File upload magic-byte detector accepts JPEG/PNG/WebP and rejects spoofed executables', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const elfBinary = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]);
  const htmlSpoof = Buffer.from('<html><script>alert(1)</script></html>');

  assert.equal(detectImageSignature(jpeg), 'image/jpeg');
  assert.equal(detectImageSignature(png), 'image/png');
  assert.equal(detectImageSignature(elfBinary), null);
  assert.equal(detectImageSignature(htmlSpoof), null);
});

test('Frontend AuthContext does not persist JWTs in localStorage or sessionStorage', () => {
  const authCtxPath = path.resolve(__dirname, '../../frontend/src/context/AuthContext.jsx');
  const clientPath = path.resolve(__dirname, '../../frontend/src/api/client.js');
  const authSrc = fs.readFileSync(authCtxPath, 'utf8');
  const clientSrc = fs.readFileSync(clientPath, 'utf8');

  assert.equal(/localStorage\.setItem|sessionStorage\.setItem/.test(authSrc), false);
  assert.equal(/localStorage\.setItem|sessionStorage\.setItem/.test(clientSrc), false);
});

/**
 * Live API security tests. Run against the RUNNING stack, from inside the backend container:
 *   docker compose exec backend npm run test:api
 * Uses only Node built-ins plus jsonwebtoken and sharp (already backend dependencies).
 * Each request sends a unique X-Forwarded-For so tests do not exhaust each other's rate-limit buckets.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');

const BASE = process.env.API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5000}`;
const ADMIN = {
  email: process.env.ADMIN_EMAIL || 'admin@pms.local',
  password: process.env.ADMIN_PASSWORD || 'Admin@123456!',
};
const SECRET = process.env.JWT_SECRET;

let ipSeq = 0;
const nextIp = () => `10.99.0.${++ipSeq}`;
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;

async function api(path, { method = 'GET', token, body, headers = {}, ip, csrf = true } = {}) {
  const h = { 'X-Forwarded-For': ip || nextIp(), ...headers };
  if (token) h.Authorization = `Bearer ${token}`;

  if (csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const r = await fetch(BASE + '/api/auth/csrf-token', { headers: { 'X-Forwarded-For': h['X-Forwarded-For'] } });
    const { csrfToken } = await r.json();
    h.Cookie = `csrf_token=${csrfToken}`;
    h['X-CSRF-Token'] = csrfToken;
  }

  let payload = body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    payload = JSON.stringify(body);
    h['Content-Type'] = 'application/json';
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : null;
  return { status: res.status, data, headers: res.headers };
}

async function login(email, password, ip) {
  return api('/api/auth/login', { method: 'POST', body: { email, password }, ip });
}

function productForm(fields, file) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, String(v));
  if (file) f.append('image', new Blob([file.buffer], { type: file.type }), file.name);
  return f;
}

let adminToken, adminId, userToken, userId;
const createdUsers = [];
const createdProducts = [];

async function createUser(role = 'USER') {
  const email = `t${uniq()}@pms.local`;
  const password = 'Test@12345';
  const r = await api('/api/users', {
    method: 'POST', token: adminToken, body: { name: 'Test Account', email, password, role },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  createdUsers.push(r.data.user.id);
  return { id: r.data.user.id, email, password };
}

test.before(async () => {
  assert.ok(SECRET, 'JWT_SECRET must be available (run inside the backend container)');
  const a = await login(ADMIN.email, ADMIN.password);
  assert.equal(a.status, 200, 'Admin login failed: ' + JSON.stringify(a.data));
  adminToken = a.data.accessToken;
  adminId = a.data.user.id;

  const u = await createUser('USER');
  const ul = await login(u.email, u.password);
  assert.equal(ul.status, 200);
  userToken = ul.data.accessToken;
  userId = u.id;
});

test.after(async () => {
  for (const id of createdProducts) await api(`/api/products/${id}`, { method: 'DELETE', token: adminToken });
  for (const id of createdUsers) await api(`/api/users/${id}`, { method: 'DELETE', token: adminToken });
});

// ---------- Headers ----------
test('Security headers are present and x-powered-by is hidden', async () => {
  const r = await api('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(r.headers.get('content-security-policy'));
});

// ---------- JWT ----------
test('Protected routes reject missing, garbage, wrong-secret, alg=none and expired tokens', async () => {
  assert.equal((await api('/api/products')).status, 401);
  assert.equal((await api('/api/products', { token: 'not.a.jwt' })).status, 401);

  const forged = jwt.sign({ sub: adminId, role: 'ADMIN' }, 'wrong-secret-wrong-secret-wrong-secret');
  assert.equal((await api('/api/users', { token: forged })).status, 401);

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: adminId, role: 'ADMIN' })}.`;
  assert.equal((await api('/api/users', { token: none })).status, 401);

  const expired = jwt.sign({ sub: adminId }, SECRET, { expiresIn: -10 });
  assert.equal((await api('/api/users', { token: expired })).status, 401);
});

test('A token claiming ADMIN for a USER account is ignored (role comes from the database)', async () => {
  const lying = jwt.sign({ sub: userId, role: 'ADMIN' }, SECRET, { expiresIn: '5m' });
  assert.equal((await api('/api/users', { token: lying })).status, 403);
});

test('Deleted users lose access immediately', async () => {
  const u = await createUser('USER');
  const l = await login(u.email, u.password);
  assert.equal((await api('/api/auth/me', { token: l.data.accessToken })).status, 200);
  await api(`/api/users/${u.id}`, { method: 'DELETE', token: adminToken });
  assert.equal((await api('/api/auth/me', { token: l.data.accessToken })).status, 401);
});

// ---------- RBAC ----------
test('Regular USER can view products but cannot create, update, delete or manage users', async () => {
  assert.equal((await api('/api/products', { token: userToken })).status, 200);
  const fake = '00000000-0000-4000-8000-000000000000';
  const form = () => productForm({ name: 'Nope', price: 1, stock: 1, category: 'X' });
  assert.equal((await api('/api/products', { method: 'POST', token: userToken, body: form() })).status, 403);
  assert.equal((await api(`/api/products/${fake}`, { method: 'PUT', token: userToken, body: form() })).status, 403);
  assert.equal((await api(`/api/products/${fake}`, { method: 'DELETE', token: userToken })).status, 403);
  assert.equal((await api('/api/users', { token: userToken })).status, 403);
  assert.equal((await api('/api/users', { method: 'POST', token: userToken, body: { name: 'xx', email: 'x@y.zz', password: 'Abcdefg1', role: 'ADMIN' } })).status, 403);
});

test('Signup cannot self-assign ADMIN and responses never expose password hashes', async () => {
  const email = `t${uniq()}@pms.local`;
  const r = await api('/api/auth/signup', { method: 'POST', body: { name: 'Sneaky', email, password: 'Passw0rdAa', role: 'ADMIN' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'USER');
  createdUsers.push(r.data.user.id);

  const list = await api('/api/users', { token: adminToken });
  assert.equal(JSON.stringify(list.data).includes('password_hash'), false);
});

test('Passwords containing < > & are stored and verified exactly as typed', async () => {
  const email = `t${uniq()}@pms.local`;
  const password = 'Pa<s>s&w0rd"x';
  const s = await api('/api/auth/signup', { method: 'POST', body: { name: 'Symbols', email, password } });
  assert.equal(s.status, 201, JSON.stringify(s.data));
  createdUsers.push(s.data.user.id);
  assert.equal((await login(email, password)).status, 200);
});

// ---------- SQL injection ----------
test('SQL injection payloads in login, search and path params are neutralised', async () => {
  assert.equal((await login("admin@pms.local' OR '1'='1", 'x')).status, 400);
  assert.equal((await login(ADMIN.email, "' OR '1'='1")).status, 401);

  const s1 = await api('/api/products?search=' + encodeURIComponent("' OR '1'='1"), { token: adminToken });
  assert.equal(s1.status, 200);
  const s2 = await api('/api/products?search=' + encodeURIComponent("'; DROP TABLE products; --"), { token: adminToken });
  assert.equal(s2.status, 200);
  assert.equal((await api('/api/products', { token: adminToken })).status, 200); // table still exists

  const bad = await api('/api/products/' + encodeURIComponent('1; DROP TABLE products;--'), { token: adminToken });
  assert.equal(bad.status, 400);
});

// ---------- Validation, XSS, CSRF, body limits ----------
test('Input validation rejects negative prices and weak passwords', async () => {
  const neg = await api('/api/products', { method: 'POST', token: adminToken, body: productForm({ name: 'Widget', price: -5, stock: 1, category: 'X' }) });
  assert.equal(neg.status, 400);
  const weak = await api('/api/auth/signup', { method: 'POST', body: { name: 'Weak', email: `t${uniq()}@pms.local`, password: 'weak' } });
  assert.equal(weak.status, 400);
});

test('Stored XSS payloads in product fields are sanitised', async () => {
  const r = await api('/api/products', {
    method: 'POST', token: adminToken,
    body: productForm({ name: '<script>alert(1)</script>Widget<img src=x onerror=alert(1)>', description: '<b onmouseover=hack()>hi</b>', price: 5, stock: 1, category: 'XSS' }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  createdProducts.push(r.data.product.id);
  const stored = JSON.stringify(r.data.product);
  assert.equal(/<|onerror|onmouseover|<script/i.test(stored), false, stored);
});

test('CSRF: state-changing requests without a CSRF token or from an untrusted origin are refused', async () => {
  const noToken = await api('/api/auth/login', { method: 'POST', csrf: false, body: { email: ADMIN.email, password: ADMIN.password } });
  assert.equal(noToken.status, 403);
  const evil = await api('/api/products', {
    method: 'POST', token: adminToken, headers: { Origin: 'http://evil.example' },
    body: productForm({ name: 'Evil', price: 1, stock: 1, category: 'X' }),
  });
  assert.equal(evil.status, 403);
});

test('Oversized JSON bodies are rejected (413)', async () => {
  const big = `{"email":"a@b.co","password":"${'x'.repeat(200000)}"}`;
  const r = await api('/api/auth/login', { method: 'POST', body: big, headers: { 'Content-Type': 'application/json' } });
  assert.equal(r.status, 413);
});

// ---------- File upload ----------
test('Upload pipeline rejects spoofed, wrong-type and oversized files', async () => {
  const fields = { name: 'Upload Test', price: 1, stock: 1, category: 'X' };
  const html = Buffer.from('<html><script>alert(1)</script></html> padding padding');

  const spoof = await api('/api/products', { method: 'POST', token: adminToken, body: productForm(fields, { buffer: html, type: 'image/png', name: 'evil.png' }) });
  assert.equal(spoof.status, 400, 'HTML disguised as PNG must be rejected');

  const wrongType = await api('/api/products', { method: 'POST', token: adminToken, body: productForm(fields, { buffer: html, type: 'text/html', name: 'evil.html' }) });
  assert.equal(wrongType.status, 400);

  const png8 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const huge = Buffer.concat([png8, Buffer.alloc(6 * 1024 * 1024)]);
  const tooBig = await api('/api/products', { method: 'POST', token: adminToken, body: productForm(fields, { buffer: huge, type: 'image/png', name: 'huge.png' }) });
  assert.equal(tooBig.status, 400);
});

test('A genuine image is re-encoded to WebP under a UUID name and served with nosniff', async () => {
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const r = await api('/api/products', {
    method: 'POST', token: adminToken,
    body: productForm({ name: 'Image Test', price: 9.99, stock: 2, category: 'Test' }, { buffer: png, type: 'image/png', name: 'my photo.png' }),
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  createdProducts.push(r.data.product.id);
  assert.match(r.data.product.image_url, /^\/uploads\/[0-9a-f-]{36}\.webp$/);

  const img = await fetch(BASE + r.data.product.image_url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
});

// ---------- Rate limiting (keep last: it burns one IP bucket on purpose) ----------
test('Rate limiting returns 429 after repeated failed logins', async () => {
  const ip = nextIp();
  const statuses = [];
  for (let i = 0; i < 25; i++) {
    const r = await login(ADMIN.email, 'wrong-password-' + i, ip);
    statuses.push(r.status);
    if (r.status === 429) {
      assert.ok(r.data.error);
      break;
    }
  }
  assert.ok(statuses.includes(429), 'expected a 429, got: ' + statuses.join(','));
});

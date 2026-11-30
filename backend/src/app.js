const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const {
  helmetMiddleware,
  corsMiddleware,
  apiLimiter,
  xssSanitize,
  csrfProtection,
} = require('./middleware/security');
const { ensureUploadDir } = require('./middleware/upload');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth.routes');
const productRoutes = require('./routes/product.routes');
const userRoutes = require('./routes/user.routes');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// 1. Security headers & CORS
app.use(helmetMiddleware);
app.use(corsMiddleware);

// 2. Rate limiting
app.use('/api', apiLimiter);

// 3. Body & cookie parsing with explicit payload size limits
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

// 4. XSS input sanitization & CSRF protection
app.use(xssSanitize);
app.use('/api', csrfProtection);

// 5. Safe static serving of sanitized uploaded images (nosniff)
const uploadDir = ensureUploadDir();
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(uploadDir)
);

// 6. Health & API docs
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const openApiPath = path.resolve(__dirname, '../docs/openapi.yaml');
try {
  const swaggerDocument = YAML.load(openApiPath);
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
} catch (_err) {
  // OpenAPI spec optional if not mounted in minimal test runs
}

// 7. API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);

// 8. 404 & centralized error handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});
app.use(errorHandler);

module.exports = app;

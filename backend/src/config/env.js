const dotenv = require('dotenv');
dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('FATAL: JWT_SECRET must be set to at least 32 characters in production.');
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://pms_user:pms_secret_password@localhost:5432/pms_db',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_secret_change_me_min_32_chars_long!',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_BYTES || String(5 * 1024 * 1024), 10),
};

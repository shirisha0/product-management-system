const config = require('../config/env');

function errorHandler(err, _req, res, _next) {
  if (err.message && err.message.startsWith('CORS policy:')) {
    return res.status(403).json({ error: err.message });
  }

  if (err.name === 'MulterError' && err.code !== 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Invalid upload: ' + err.message });
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded file exceeds the 5 MB size limit.' });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && config.nodeEnv === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error(err);
  }

  return res.status(statusCode).json({ error: message });
}

module.exports = { errorHandler };

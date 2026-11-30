const config = require('./config/env');
const { runMigrations } = require('./migrations/run');
const { seed } = require('./migrations/seed');
const app = require('./app');

async function start() {
  await runMigrations();
  if (process.env.RUN_SEED === 'true') {
    await seed();
  }
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`PMS Backend listening on port ${config.port} (${config.nodeEnv})`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

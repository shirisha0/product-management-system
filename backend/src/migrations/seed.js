const bcrypt = require('bcryptjs');
const { query, pool } = require('../config/db');

async function seed() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@pms.local';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456!';
  const userEmail = process.env.DEMO_USER_EMAIL || 'user@pms.local';
  const userPassword = process.env.DEMO_USER_PASSWORD || 'User@123456!';

  const adminHash = await bcrypt.hash(adminPassword, 12);
  const userHash = await bcrypt.hash(userPassword, 12);

  await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')
     ON CONFLICT (email) DO NOTHING`,
    ['System Admin', adminEmail, adminHash]
  );

  await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'USER')
     ON CONFLICT (email) DO NOTHING`,
    ['Standard User', userEmail, userHash]
  );

  const { rows: countRows } = await query('SELECT COUNT(*)::int AS count FROM products');
  if (countRows[0].count === 0) {
    const { rows: adminRows } = await query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    const adminId = adminRows[0]?.id || null;

    await query(
      `INSERT INTO products (name, description, price, stock, category, created_by)
       VALUES
         ($1, $2, $3, $4, $5, $6),
         ($7, $8, $9, $10, $11, $6)`,
      [
        'Wireless Mechanical Keyboard',
        'Compact 75% hot-swappable mechanical keyboard with aluminum frame.',
        129.99,
        24,
        'Electronics',
        adminId,
        'Ergonomic Desk Stand',
        'Adjustable anodized aluminum laptop riser for better posture.',
        49.5,
        40,
        'Accessories',
      ]
    );
  }

  console.log('Database seeding completed.');
}

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };

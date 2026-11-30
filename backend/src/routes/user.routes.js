const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticateJWT, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createUserSchema,
  updateUserRoleSchema,
  uuidParamSchema,
} = require('../validators/schemas');

const router = express.Router();

// All user management routes require ADMIN role
router.use(authenticateJWT, requireRole('ADMIN'));

router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, name, email, role, created_at, updated_at FROM users ORDER BY created_at DESC'
    );
    return res.json({ users: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', validate(createUserSchema), async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'User with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at, updated_at`,
      [name, email, passwordHash, role]
    );

    return res.status(201).json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/:id/role',
  validate(uuidParamSchema, 'params'),
  validate(updateUserRoleSchema),
  async (req, res, next) => {
    try {
      if (req.params.id === req.user.id) {
        return res.status(400).json({ error: 'Admins cannot demote or change their own role.' });
      }

      const { rows } = await db.query(
        `UPDATE users SET role = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, name, email, role, created_at, updated_at`,
        [req.body.role, req.params.id]
      );

      if (rows.length === 0) {
        return res.status(404).json({ error: 'User not found.' });
      }
      return res.json({ user: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete('/:id', validate(uuidParamSchema, 'params'), async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own active admin account.' });
    }

    const { rows } = await db.query('DELETE FROM users WHERE id = $1 RETURNING id', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ message: 'User deleted successfully.', id: rows[0].id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

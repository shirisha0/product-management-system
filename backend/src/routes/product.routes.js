const express = require('express');
const db = require('../config/db');
const { authenticateJWT, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { xssSanitize } = require('../middleware/security');
const { upload, processAndSaveImage, removeImageFile } = require('../middleware/upload');
const { productBodySchema, uuidParamSchema } = require('../validators/schemas');

const router = express.Router();

function formatProduct(row) {
  return {
    ...row,
    price: Number(row.price),
    image_url: row.image_key ? `/uploads/${row.image_key}` : null,
  };
}

// View all products (Admin and Regular Users)
router.get('/', authenticateJWT, requireRole('ADMIN', 'USER'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(name ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }
    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT id, name, description, price, stock, category, image_key, created_by, created_at, updated_at
       FROM products
       ${whereClause}
       ORDER BY created_at DESC`,
      params
    );

    return res.json({ products: rows.map(formatProduct) });
  } catch (err) {
    return next(err);
  }
});

// View single product (Admin and Regular Users)
router.get(
  '/:id',
  authenticateJWT,
  requireRole('ADMIN', 'USER'),
  validate(uuidParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT id, name, description, price, stock, category, image_key, created_by, created_at, updated_at
         FROM products WHERE id = $1`,
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      return res.json({ product: formatProduct(rows[0]) });
    } catch (err) {
      return next(err);
    }
  }
);

// Create product (Admin only)
router.post(
  '/',
  authenticateJWT,
  requireRole('ADMIN'),
  upload.single('image'),
  xssSanitize, // multipart fields are only parsed by multer, so sanitize after it
  validate(productBodySchema),
  async (req, res, next) => {
    try {
      const { name, description, price, stock, category } = req.body;
      const imageKey = req.file ? await processAndSaveImage(req.file) : null;

      const { rows } = await db.query(
        `INSERT INTO products (name, description, price, stock, category, image_key, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, description, price, stock, category, image_key, created_by, created_at, updated_at`,
        [name, description, price, stock, category, imageKey, req.user.id]
      );

      return res.status(201).json({ product: formatProduct(rows[0]) });
    } catch (err) {
      return next(err);
    }
  }
);

// Update product (Admin only)
router.put(
  '/:id',
  authenticateJWT,
  requireRole('ADMIN'),
  validate(uuidParamSchema, 'params'),
  upload.single('image'),
  xssSanitize, // multipart fields are only parsed by multer, so sanitize after it
  validate(productBodySchema),
  async (req, res, next) => {
    try {
      const existing = await db.query('SELECT id, image_key FROM products WHERE id = $1', [
        req.params.id,
      ]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const oldImageKey = existing.rows[0].image_key;
      const newImageKey = req.file ? await processAndSaveImage(req.file) : oldImageKey;

      const { name, description, price, stock, category } = req.body;
      const { rows } = await db.query(
        `UPDATE products
         SET name = $1, description = $2, price = $3, stock = $4, category = $5, image_key = $6, updated_at = NOW()
         WHERE id = $7
         RETURNING id, name, description, price, stock, category, image_key, created_by, created_at, updated_at`,
        [name, description, price, stock, category, newImageKey, req.params.id]
      );

      if (req.file && oldImageKey && oldImageKey !== newImageKey) {
        removeImageFile(oldImageKey);
      }

      return res.json({ product: formatProduct(rows[0]) });
    } catch (err) {
      return next(err);
    }
  }
);

// Delete product (Admin only)
router.delete(
  '/:id',
  authenticateJWT,
  requireRole('ADMIN'),
  validate(uuidParamSchema, 'params'),
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        'DELETE FROM products WHERE id = $1 RETURNING id, image_key',
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      if (rows[0].image_key) {
        removeImageFile(rows[0].image_key);
      }

      return res.json({ message: 'Product deleted successfully.', id: rows[0].id });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;

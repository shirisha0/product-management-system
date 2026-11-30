const { z } = require('zod');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit');

const signupSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255).toLowerCase(),
  password: passwordSchema,
});

const loginSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
  password: z.string().min(1).max(128),
});

const createUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255).toLowerCase(),
  password: passwordSchema,
  role: z.enum(['ADMIN', 'USER']).default('USER'),
});

const updateUserRoleSchema = z.object({
  role: z.enum(['ADMIN', 'USER']),
});

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid UUID identifier'),
});

const productBodySchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(''),
  price: z.coerce.number().min(0, 'Price must be >= 0').max(9999999.99),
  stock: z.coerce.number().int().min(0, 'Stock must be >= 0').max(1000000).default(0),
  category: z.string().min(1).max(80).default('General'),
});

module.exports = {
  signupSchema,
  loginSchema,
  createUserSchema,
  updateUserRoleSchema,
  uuidParamSchema,
  productBodySchema,
};

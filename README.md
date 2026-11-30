# Secure Product Management System

Full-stack Product Management System built with **React.js (Vite)**, **Node.js (Express.js)**, **PostgreSQL**, and **Docker**.

## Security & Architecture Highlights

- **In-Memory JWT Sessions:** Access tokens are stored strictly in React memory (`AuthContext`), never in `localStorage`, `sessionStorage`, or persistent cookies. Refreshing the browser clears memory and expires the session.
- **Role-Based Access Control (RBAC):** Server-side `authenticateJWT` + `requireRole('ADMIN' | 'USER')` guards. Admins can CRUD products and manage users; regular Users have read-only access to products.
- **Password Hashing:** `bcryptjs` with cost factor 12 and strict password complexity rules enforced via Zod.
- **Input Validation & SQL Injection Defense:** Zod schemas validate all payloads and UUID params; all PostgreSQL queries use `$1, $2` parameterized statements.
- **XSS, CSRF, Helmet & CORS:** `helmet` CSP headers, strict `cors` origin allowlist, `express-rate-limit` (global + strict `/api/auth` limiter), recursive XSS input sanitization, and double-submit `X-CSRF-Token` + `X-Requested-With` CSRF protection.
- **Hardened Image Uploads:** `multer` memory storage (5 MB max), magic-byte signature verification (JPEG/PNG/WebP), `sharp` re-encoding (strips EXIF and embedded payloads), UUID filenames, and `X-Content-Type-Options: nosniff`.

## Quick Start with Docker

1. Copy the environment template and update secrets:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL, Express API, and Nginx/React frontend:
   ```bash
   docker compose up --build -d
   ```
3. Open the application:
   - **Frontend:** http://localhost:3000
   - **Swagger API Docs:** http://localhost:3000/api/docs

## Default Seeded Accounts (when `RUN_SEED=true`)

- **Admin:** `admin@pms.local` / `Admin@123456!`
- **User:** `user@pms.local` / `User@123456!`

> Change these credentials in `.env` before deploying to production.

## Local Development (Without Docker)

1. Start PostgreSQL and configure `backend/.env` (see `.env.example`).
2. Run migrations, seed data, and start the backend:
   ```bash
   cd backend
   npm install
   npm run migrate
   npm run seed
   npm start
   ```
3. Start the frontend dev server:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Running Security Tests

```bash
cd backend
npm test
```

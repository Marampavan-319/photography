> **Pavan integration:** Start with [PAVAN_INTEGRATION.md](PAVAN_INTEGRATION.md). The original Karthi instructions below describe the historical backend; do not use the Ganesh database or legacy routes for Pavan.

# Mindful Photography — Backend Service

Production-grade Node.js, Express, and TypeScript backend for the Mindful Photography platform.

> **Current Phase:** Phase 2 (Database Connectivity Foundation).
> Connected read-only to Supabase using the project publishable key; business domain modules and write operations remain deferred.

## Architecture

```text
backend/
├── src/
│   ├── config/         # Env validation (Zod), Pino logger, Helmet, CORS, rate limiters, Supabase client factory
│   ├── constants/      # HTTP status codes, error codes, header constants
│   ├── controllers/    # HTTP request/response handlers
│   ├── jobs/           # Background job lifecycle registry for graceful shutdown
│   ├── middleware/     # Request ID, pino-http logging, Zod validation, 404, centralized error handler
│   ├── repositories/   # Data-access boundary (Supabase read-only health check & future RLS repositories)
│   ├── routes/         # Versioned API router (/api/v1)
│   ├── schemas/        # Reusable Zod validation schemas
│   ├── services/       # Business/application services
│   ├── types/          # Shared TypeScript interfaces & Express augmentations
│   ├── utils/          # AppError hierarchy, asyncHandler, response helpers, sanitizers
│   ├── app.ts          # Express app factory (testable without binding a port)
│   └── server.ts       # HTTP server bootstrap & graceful shutdown handlers
└── tests/
    ├── unit/           # Unit tests for config, errors, sanitization, health, shutdown
    └── integration/    # Supertest API tests for health, CORS, rate limits, validation, errors
```

## Prerequisites

- **Node.js**: `>= 22.0.0` (verified on `v22.23.2`)
- **npm**: `>= 10.x`

## Setup

1. Install dependencies from `backend/`:

   ```bash
   npm install
   ```

2. Create your local environment file from the example template:

   ```bash
   cp .env.example .env
   ```

   Edit `.env` for your local environment. **Never commit `.env` or real secrets.**

## Supabase Configuration

Set the following variables in `backend/.env` using placeholders from `.env.example` as a guide:

- `SUPABASE_URL`: Your Supabase project URL (e.g., `https://<project-ref>.supabase.co`).
- `SUPABASE_PUBLISHABLE_KEY`: Your Supabase publishable API key (`sb_publishable_...`).

Notes:
- `SUPABASE_SERVICE_ROLE_KEY` is **not** required and must **not** be used by the backend.
- Client initialization is isolated in `src/config/supabase.ts` with `persistSession: false`, `autoRefreshToken: false`, and `detectSessionInUrl: false`.
- Future authenticated database operations can obtain a request-scoped Supabase client via `createRequestScopedSupabaseClient(config, verifiedAccessToken)`, passing a verified user JWT in the `Authorization` header to enforce existing PostgreSQL Row-Level Security (RLS) policies. The publishable key is never used as proof of user identity.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server with `tsx watch` |
| `npm run typecheck` | Run strict TypeScript type-checking across `src/` and `tests/` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production build (`node dist/server.js`) |
| `npm test` | Run all unit and integration tests with Vitest |
| `npm run test:unit` | Run unit tests only |
| `npm run test:integration` | Run integration tests only |

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Root API status, process state, and live read-only Supabase connectivity |
| `GET` | `/api/v1/health` | Service health, process metadata, and read-only Supabase connectivity (`connected`, `not_configured`, or `disconnected` via `photo_catalogue`) |
| `POST` | `/api/v1/auth/register` | Register a user through Supabase Auth (delegating profile creation to the database trigger) |
| `POST` | `/api/v1/auth/login` | Authenticate with email and password through Supabase Auth |
| `GET` | `/api/v1/auth/me` | Return the verified user's safe Supabase Auth profile (`Authorization: Bearer <token>`) |
| `GET` | `/api/v1/catalogue` | List published products from `photo_catalogue` with optional `category`, `q`, `page`, and `limit` query filters |
| `GET` | `/api/v1/catalogue/:id` | Get a single published product by ID from `photo_catalogue` |
| `GET` | `/api/v1/customers/me` | Return the authenticated customer's `photo_profiles` record under RLS (profile update is blocked because `photo_profiles` lacks an `UPDATE` table grant) |
| `GET` | `/api/v1/customers/me/state` | Return the authenticated customer's saved `addresses` and `wishlist` from `photo_customer_state` under RLS |
| `PUT` | `/api/v1/customers/me/state` | Update `addresses` and/or `wishlist` in `photo_customer_state` under RLS while preserving omitted sections |
| `GET` | `/api/v1/cart` | Return the authenticated user's saved cart from `photo_saved_cart` under RLS |
| `PUT` | `/api/v1/cart` | Persist the authenticated user's saved cart items in `photo_saved_cart` under RLS with item count and payload size validation |
| `GET` | `/api/v1/orders` | List the authenticated customer's orders from `photo_orders` under RLS (paginated, newest-first) |
| `GET` | `/api/v1/orders/:id` | Return a single order with items, product snapshots, quantities, prices, and options (`photo_orders`, `photo_order_items`) |
| `GET` | `/api/v1/orders/:id/history` | Return chronological production/order history (`photo_order_history`) for an authenticated customer's order |
| `POST` | `/api/v1/uploads/photos` | Authenticated single-file `multipart/form-data` image upload (`JPEG`, `PNG`, `WebP`, max `5 MB`, magic-byte verified) to private bucket `photo-order-images` under `<userId>/<uuid>.<ext>` |
| `POST` | `/api/v1/uploads/photos/signed-urls` | Authenticated batch short-lived signed read URL generation for customer-owned paths (`<userId>/...`) in `photo-order-images` |

## Photo Upload Contracts (Phase 3B)

- **`POST /api/v1/uploads/photos`** (`Authorization: Bearer <token>`, `Content-Type: multipart/form-data`, field `file` or `photo`):
  - Enforces route-scoped `5 MB` memory limit (global `REQUEST_BODY_LIMIT` remains `100kb`) and dedicated `UPLOAD_RATE_LIMIT_MAX_REQUESTS` (default `120` per window).
  - Verifies MIME type, filename extension, and magic bytes (`JPEG`, `PNG`, `WebP`), uploads original bytes with `upsert: false`, and returns `{ photoPath, fileName, fileSize, mimeType }` (never a permanent public URL).
- **`POST /api/v1/uploads/photos/signed-urls`** (`Authorization: Bearer <token>`, `Content-Type: application/json`):
  - Enforces dedicated `SIGNED_URL_RATE_LIMIT_MAX_REQUESTS` (default `300` per window).
  - Request body: `{ "paths": ["<userId>/<uuid>.jpg"] }` (`1..100` unique paths matching generated `<userId>/<uuid>.<ext>` image format; rejects paths outside `<userId>/` with `403 FORBIDDEN`).
  - Response: `{ expiresIn, expiresAt, urls: { "<path>": { signedUrl, expiresIn, expiresAt } } }` (TTL configured via `UPLOAD_SIGNED_URL_TTL_SECONDS`, default `300`).

## Security Controls Implemented

- **Strict TypeScript** (`strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`)
- **Validated Environment Variables** via Zod (`CORS_ORIGINS` required and wildcard `*` forbidden in `production`; secret values never printed in validation errors)
- **HTTP Security Headers** via Helmet (`X-Powered-By` disabled, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, strict API CSP, HSTS in production)
- **Explicit CORS Allowlist** blocking unlisted origins with `403 CORS_ORIGIN_DENIED`
- **Route-Policy Rate Limiting** via `express-rate-limit` (`RateLimit-*` standard headers, `429 RATE_LIMIT_EXCEEDED`)
- **Request Body Size Limits** (`express.json` and `express.urlencoded` bounded by `REQUEST_BODY_LIMIT`, returning `413 PAYLOAD_TOO_LARGE`)
- **Request Correlation & Structured Logging** via `X-Request-Id` sanitization and Pino with automatic redaction of authorization headers, cookies, tokens, and service keys
- **Centralized Error Handling** returning standardized JSON envelopes without leaking stack traces or internal details
- **Graceful Shutdown** handling `SIGTERM`, `SIGINT`, `uncaughtException`, and `unhandledRejection` with background job draining and configurable shutdown timeout

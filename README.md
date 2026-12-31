# BookNook API

REST API for **BookNook**, an online library where members browse a shared
catalog, add their own books, borrow copies, and return them.

Built with **Express 5**, **TypeScript**, **MongoDB Atlas**, and **Better Auth
JWT verification**.

- **Client repository:** https://github.com/atiqulhb/booknook-client
- **Live API:** https://booknook-server-s51y.onrender.com
- **Live client:** https://booknook-client-i3lq.vercel.app

---

## Features

- Public catalog with search, category filter, and newest-first sorting
- Authenticated book creation with server-derived ownership
- Owner-only book editing and deletion
- Active-borrow protection: books on loan cannot be deleted, and total copies
  cannot drop below the number of active borrows
- Atomic borrow and return operations using MongoDB `$inc`
- Duplicate-borrow protection through a unique partial index
- `GET /books?mine=true` for the "My Books" view
- JWT verification with Better Auth JWKS (no shared secret)
- Zod validation, strict request bodies, CORS, Helmet, and rate limiting
- Seed script with nine demo books and a repeatable API smoke test

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Runtime | Node.js 20+ |
| Language | TypeScript (ESM, NodeNext) |
| Framework | Express 5 |
| Database | MongoDB Atlas |
| Validation | Zod |
| Auth | Better Auth JWT via remote JWKS + `jose` |
| Security | Helmet, CORS, express-rate-limit |
| Dev tooling | `tsx`, `tsc` |

---

## Project structure

```text
src/
  config/env.ts          Environment validation
  db/mongo.ts            Connection, caching, indexes
  middleware/auth.ts     requireAuth / optionalAuth
  middleware/error.ts    404 and error handlers
  routes/books.ts        Book routes
  routes/borrows.ts      Borrow routes
  schemas/book.ts        Book validation schemas
  schemas/borrow.ts      Borrow validation schema
  services/books.ts      Book queries and mutations
  services/borrows.ts    Borrow queries and atomic updates
  scripts/seed.ts        Demo data seeder
  scripts/smoke.ts       Running-API smoke tests
  types/                 Auth and Express types
  utils/http.ts          Response envelope and AppError
  utils/regex.ts         Regex escaping for search
  app.ts                 Express app and middleware
  index.ts               Server bootstrap
```

---

## Getting started

### 1. Install

```bash
npm install
```

### 2. Create the environment file

```bash
cp .env.example .env
```

Fill in `MONGODB_URI` with your Atlas connection string. If your network blocks
SRV DNS lookups, use the non-SRV shard connection string from Atlas instead.

### 3. Seed demo books (optional)

```bash
npm run seed
```

The seed is idempotent. Re-running updates the same nine demo books and never
touches real user data.

### 4. Run in development

```bash
npm run dev
```

The API starts on `http://localhost:5001` by default.

### 5. Build and start

```bash
npm run build
npm start
```

---

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | no | `development` | `development`, `test`, or `production` |
| `PORT` | no | `5001` | HTTP port |
| `MONGODB_URI` | **yes** | — | MongoDB Atlas connection string |
| `MONGODB_DB` | no | `booknook` | Database name |
| `BETTER_AUTH_URL` | **yes** | — | Client origin that issues JWTs; used as issuer and audience |
| `CLIENT_ORIGIN` | no | `http://localhost:3000` | Allowed CORS origin |
| `BORROW_DAYS` | no | `7` | Borrow duration in days |

`BETTER_AUTH_URL` must match the Better Auth `baseURL` on the client. The API
verifies tokens against `${BETTER_AUTH_URL}/api/auth/jwks`.

---

## API reference

Base URL: `http://localhost:5001`

Every response uses one of these envelopes:

```json
{ "success": true, "data": {} }
```

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the book details and try again.",
    "details": []
  }
}
```

Error codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`CONFLICT`, `INTERNAL_ERROR`, `RATE_LIMITED`.

Authenticated routes expect:

```http
Authorization: Bearer <better-auth-jwt>
```

### Book object

```json
{
  "_id": "64b7f1a2c3d4e5f6a7b8c901",
  "title": "The Hobbit",
  "author": "J. R. R. Tolkien",
  "category": "Fiction",
  "imageUrl": "https://covers.openlibrary.org/b/isbn/9780547928227-L.jpg?default=false",
  "description": "A comfort-loving hobbit is swept into a quest across Middle-earth.",
  "totalCopies": 5,
  "availableCopies": 4,
  "addedBy": {
    "userId": "user_123",
    "name": "Atique",
    "email": "atique@example.com"
  },
  "createdAt": "2026-12-06T00:00:00.000Z",
  "updatedAt": "2026-12-06T00:00:00.000Z"
}
```

Categories: `Fiction`, `Science`, `History`, `Kids`, `Others`.

### Endpoints

| # | Method | Path | Auth | Description |
| --- | --- | --- | --- | --- |
| 1 | `GET` | `/books` | Public | List books; supports `limit`, `category`, `q`, `mine` |
| 2 | `GET` | `/books/:id` | Public | Get one book |
| 3 | `POST` | `/books` | Required | Create a book |
| 4 | `PATCH` | `/books/:id` | Owner | Update a book |
| 5 | `DELETE` | `/books/:id` | Owner | Delete a book with no active borrows |
| 6 | `POST` | `/borrows` | Required | Borrow one available copy |
| 7 | `GET` | `/borrows` | Required | List the caller's active borrows |
| 8 | `DELETE` | `/borrows/:id` | Borrower | Return a book |

---

### 1. `GET /books`

Query parameters:

| Name | Type | Notes |
| --- | --- | --- |
| `limit` | integer 1–100 | Optional |
| `category` | enum | One of the five categories |
| `q` | string ≤ 120 | Case-insensitive title/author search |
| `mine` | `true` / `false` | `true` requires authentication |

```http
GET /books?category=Fiction&limit=6
GET /books?mine=true
```

Responses: `200`, `400` on invalid query, `401` when `mine=true` without a
token.

---

### 2. `GET /books/:id`

Responses: `200`, `400` for a malformed id, `404` when missing.

---

### 3. `POST /books`

Requires authentication. `addedBy` is taken from the verified token and cannot
be supplied by the client. Unknown body fields are rejected.

```json
{
  "title": "The Hobbit",
  "author": "J. R. R. Tolkien",
  "category": "Fiction",
  "imageUrl": "https://example.com/cover.jpg",
  "description": "A comfort-loving hobbit is swept into a quest.",
  "totalCopies": 5
}
```

Field rules:

| Field | Rule |
| --- | --- |
| `title` | 1–160 chars |
| `author` | 1–120 chars |
| `category` | one of the five categories |
| `imageUrl` | valid URL, ≤ 2048 chars |
| `description` | 10–1200 chars |
| `totalCopies` | integer 1–99 |

`availableCopies` starts equal to `totalCopies`.

Responses: `201`, `400`, `401`.

---

### 4. `PATCH /books/:id`

Requires authentication; only the user who added the book may edit it. Send any
subset of the create fields. `addedBy`, `createdAt`, and `availableCopies`
cannot be set directly.

`availableCopies` is recalculated as `totalCopies - activeBorrows`. Reducing
`totalCopies` below the number of active borrows is rejected.

Responses: `200`, `400`, `401`, `403`, `404`, `409`.

---

### 5. `DELETE /books/:id`

Requires authentication and ownership. Deletion is blocked while any copy is on
loan.

Responses: `200`, `400`, `401`, `403`, `404`, `409`.

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "This book has 2 active borrow(s) and cannot be deleted until all copies are returned."
  }
}
```

---

### 6. `POST /borrows`

Borrow one copy of a book. The copy is claimed atomically and a unique partial
index prevents a user from holding two active borrows of the same book.

```json
{ "bookId": "64b7f1a2c3d4e5f6a7b8c901" }
```

Success (`201`):

```json
{
  "success": true,
  "data": {
    "borrow": {
      "_id": "64b7f1a2c3d4e5f6a7b8d001",
      "bookId": "64b7f1a2c3d4e5f6a7b8c901",
      "bookTitleSnapshot": "The Hobbit",
      "bookImageSnapshot": "https://covers.openlibrary.org/b/isbn/9780547928227-L.jpg?default=false",
      "userId": "user_123",
      "userNameSnapshot": "Atique",
      "userEmailSnapshot": "atique@example.com",
      "borrowedAt": "2026-12-06T00:00:00.000Z",
      "dueAt": "2026-12-13T00:00:00.000Z",
      "returnedAt": null,
      "status": "active"
    },
    "book": { "...": "updated book document" }
  }
}
```

The title/image and borrower name/email are stored as snapshots when the loan is
created. `dueAt` is the return date shown in the UI, and `returnedAt` is filled
in when the copy comes back.

Responses: `201`, `400`, `401`, `404` (book missing), `409` (already borrowed or
no copies available).

---

### 7. `GET /borrows`

Returns the caller's **active** borrows, newest first, each with its book.

Responses: `200`, `401`.

---

### 8. `DELETE /borrows/:id`

Returns a book. The transition is atomic, so a borrow can only be returned once.
`availableCopies` is incremented but never exceeds `totalCopies`. Another user's
borrow id returns `404`.

Responses: `200`, `400`, `401`, `404`, `409` (already returned).

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start with file watching via `tsx` |
| `npm run build` | Type-check and compile to `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Type-check without emitting |
| `npm run seed` | Insert or refresh the nine demo books |
| `npm run smoke` | Run 10 checks against a running API |

Run smoke tests against another host:

```bash
SMOKE_BASE_URL=https://your-api.onrender.com npm run smoke
```

```powershell
$env:SMOKE_BASE_URL = "https://your-api.onrender.com"; npm run smoke
```

---

## Security notes

- JWTs are verified against the Better Auth JWKS endpoint; no shared secret is
  stored on this server.
- Ownership is always derived from the token, never from the request body.
- Book update and delete bodies use strict Zod schemas, so `addedBy`,
  `createdAt`, and other protected fields cannot be mass-assigned.
- Search input is regex-escaped to prevent ReDoS and wildcard abuse.
- The global limiter allows 300 requests per 15 minutes; mutating requests are
  capped at 60 per 15 minutes.
- `availableCopies` is never trusted from the client. It changes only through
  borrow and return operations.

---

## Deployment

### MongoDB Atlas

1. Create a free cluster and a database user.
2. Allow your host's IP addresses (Render requires `0.0.0.0/0` on the free tier
   or the platform's outbound ranges).
3. Copy the connection string into the host's environment variables.

### Render / Railway

| Setting | Value |
| --- | --- |
| Build command | `npm install && npm run build` |
| Start command | `npm start` |
| Health path | `GET /books` |

Environment variables:

```text
NODE_ENV=production
MONGODB_URI=<atlas connection string>
MONGODB_DB=booknook
BETTER_AUTH_URL=https://booknook-client-i3lq.vercel.app
CLIENT_ORIGIN=https://booknook-client-i3lq.vercel.app
BORROW_DAYS=7
```

`BETTER_AUTH_URL` must be the deployed client origin so token issuer and
audience match, and `CLIENT_ORIGIN` must allow that same origin. Restart the API
after changing environment variables. If `/api/auth/jwks` (on the client)
returns `500`, the API cannot verify any tokens until the client's Better Auth
and MongoDB configuration is fixed.

---

## License

ISC

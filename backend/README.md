# AgroMart Backend

Backend API for **AgroMart**, a multi-vendor fertilizer marketplace.

## Project overview

AgroMart connects farmers with fertilizer shops. It has three kinds of users:

| Role            | What they do                                                        |
| --------------- | ------------------------------------------------------------------- |
| **Super Admin** | Manages the platform and approves shop registrations                |
| **Shop Owner**  | Registers a shop and manages fertilizers, inventory, prices, orders |
| **Farmer**      | Browses fertilizers and buys products from shops                    |

The backend is a **modular monolith**: one deployable application, with each business area
in its own folder under `src/modules/`. This keeps things simple today and makes it possible
to split a module into its own service later.

> **Current status: Step 4 (shop registration and management).** Authentication, shop
> applications, document metadata and Super Admin approval are in place. The product
> catalog, inventory, carts and orders are not built yet.

## Technology stack

| Tool                     | Purpose                                                    |
| ------------------------ | ---------------------------------------------------------- |
| Node.js (20+)            | Runtime                                                    |
| TypeScript (strict mode) | Type-safe JavaScript                                       |
| Express 5                | HTTP framework                                             |
| PostgreSQL               | Database                                                   |
| Prisma 7                 | ORM: schema, migrations and type-safe database client      |
| Zod                      | Validates environment variables and request bodies         |
| jsonwebtoken             | Signs and verifies JWT access tokens                       |
| bcryptjs                 | Hashes passwords                                           |
| dotenv                   | Loads variables from `.env`                                |
| ESLint + Prettier        | Linting and code formatting                                |
| tsx                      | Runs TypeScript directly in development, with auto-restart |

## Folder structure

```text
backend/
├── src/
│   ├── config/
│   │   ├── env.ts               # Loads and validates environment variables
│   │   └── prisma.ts            # The shared Prisma Client (database access)
│   ├── modules/                 # One folder per business area
│   │   ├── auth/
│   │   │   ├── auth.routes.ts       # URL -> middleware -> controller
│   │   │   ├── auth.controller.ts   # Reads the request, sends the response
│   │   │   ├── auth.service.ts      # Business logic and database calls
│   │   │   ├── auth.validation.ts   # Zod schemas for request bodies
│   │   │   ├── auth.types.ts        # TypeScript types for this module
│   │   │   └── role-demo.routes.ts  # TEMPORARY role-based access examples
│   │   ├── shops/
│   │   │   ├── shop.routes.ts            # Owner routes  (/api/shops)
│   │   │   ├── shop.controller.ts
│   │   │   ├── shop.service.ts           # Apply, view, update, documents
│   │   │   ├── shop.admin.routes.ts      # Super Admin routes (/api/admin/shops)
│   │   │   ├── shop.admin.controller.ts
│   │   │   ├── shop.admin.service.ts     # List, approve, reject, suspend, ...
│   │   │   ├── shop.rules.ts             # Status rules shared by both services
│   │   │   ├── shop.validation.ts        # Zod schemas
│   │   │   └── shop.types.ts
│   │   ├── users/               # (empty for now, like the folders below)
│   │   ├── products/
│   │   ├── inventory/
│   │   ├── cart/
│   │   ├── orders/
│   │   ├── payments/
│   │   └── notifications/
│   ├── middleware/
│   │   ├── authenticate.ts      # Checks the JWT, sets req.user
│   │   ├── authorize.ts         # Checks the user's role
│   │   ├── validate.ts          # Checks body, URL params and query with Zod
│   │   ├── requestLogger.ts     # Logs every request
│   │   ├── notFound.ts          # 404 for unknown routes
│   │   └── errorHandler.ts      # Turns errors into JSON responses
│   ├── utils/
│   │   ├── AppError.ts          # Error class carrying an HTTP status code
│   │   ├── commonSchemas.ts     # Shared Zod schemas (email, phone, PIN code, ID)
│   │   ├── getAuthUser.ts       # Reads req.user safely in controllers
│   │   ├── jwt.ts               # Sign and verify access tokens
│   │   └── password.ts          # Hash and verify passwords
│   ├── scripts/
│   │   └── createSuperAdmin.ts  # Creates the first Super Admin
│   ├── types/
│   │   └── express.d.ts         # Adds req.user to Express's types
│   ├── generated/prisma/        # Prisma Client, generated and git-ignored
│   ├── app.ts                   # Builds the Express app (middleware + routes)
│   └── server.ts                # Starts the HTTP server
├── prisma/
│   ├── schema.prisma            # Database models, enums and relations
│   └── migrations/              # SQL migrations (committed to Git)
├── prisma7.config.ts            # Prisma CLI configuration
├── eslint.config.mjs
├── .prettierrc.json
├── .prettierignore
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

The empty folders contain a `.gitkeep` file, because Git does not track empty folders.

## Installation

Prerequisites: **Node.js 20 or newer** and npm.

```bash
cd backend
npm install
cp .env.example .env
npm run db:generate
```

`db:generate` creates the Prisma Client in `src/generated/prisma`. That folder is git-ignored,
so run the command after every fresh clone and after every change to `schema.prisma`.
To create the database itself, see [Database setup](#database-setup).

## Environment variables

Configuration lives in a `.env` file, which is git-ignored and must never be committed.
`.env.example` lists every variable with a safe placeholder value.

| Variable         | Required | Default       | Description                                                 |
| ---------------- | -------- | ------------- | ----------------------------------------------------------- |
| `PORT`           | No       | `5000`        | Port the server listens on                                  |
| `NODE_ENV`       | No       | `development` | `development` or `production`                               |
| `DATABASE_URL`   | Yes      | none          | PostgreSQL connection string                                |
| `JWT_SECRET`     | Yes      | none          | Secret key for signing login tokens, at least 32 characters |
| `JWT_EXPIRES_IN` | No       | `1d`          | Token lifetime: a number plus `s`, `m`, `h` or `d`          |

The variables are validated with Zod in `src/config/env.ts` when the app starts. If one is
missing or invalid, the app prints what is wrong and exits. In application code, always
import `env` from `src/config/env` instead of reading `process.env` directly.

Generate a `JWT_SECRET` of your own and paste it into `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Anyone who knows this secret can create valid tokens for any user, so keep it out of Git and
use a different one in production. Changing it logs everyone out.

`DATABASE_URL` must be set. The app does not open a database connection until the first
query runs, so the server still starts with the placeholder from `.env.example`.

## Running the development server

```bash
npm run dev
```

The server starts on <http://localhost:5000> and restarts automatically when a file changes.
Check that it works:

```bash
curl http://localhost:5000/api/health
# {"success":true,"status":"ok","uptime":1.23,"timestamp":"..."}
```

## npm scripts

| Script                    | What it does                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`             | Runs the server from TypeScript with automatic restarts                               |
| `npm run build`           | Generates the Prisma Client, type-checks and compiles to `dist/`                      |
| `npm start`               | Runs the compiled server from `dist/` (run `build` first)                             |
| `npm run lint`            | Checks the code with ESLint                                                           |
| `npm run format`          | Formats all files with Prettier                                                       |
| `npm run db:generate`     | Generates the Prisma Client from `schema.prisma`                                      |
| `npm run db:validate`     | Checks `schema.prisma` for errors                                                     |
| `npm run db:migrate`      | Development: applies pending migrations and creates new ones                          |
| `npm run db:deploy`       | Production: applies pending migrations only                                           |
| `npm run db:status`       | Shows which migrations have been applied                                              |
| `npm run db:studio`       | Opens Prisma Studio, a browser UI for the data                                        |
| `npm run db:create-admin` | Creates a Super Admin account (see [Creating a Super Admin](#creating-a-super-admin)) |

## API

All responses are JSON with the same shape.

Success:

```json
{ "success": true, "message": "Login successful", "data": { "...": "..." } }
```

Error:

```json
{ "success": false, "message": "Invalid email or password" }
```

Validation errors (400) also list the problem with each field:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Enter a valid email address" }]
}
```

### Endpoints

| Method | Path                                             | Access                         | Description                     |
| ------ | ------------------------------------------------ | ------------------------------ | ------------------------------- |
| GET    | `/api/health`                                    | Public                         | Health check                    |
| POST   | `/api/auth/register`                             | Public                         | Create a farmer account         |
| POST   | `/api/auth/login`                                | Public                         | Log in and get an access token  |
| GET    | `/api/auth/me`                                   | Logged in                      | The current user's profile      |
| POST   | `/api/auth/logout`                               | Logged in                      | Log out (see limitation below)  |
| POST   | `/api/shops/register`                            | FARMER, SHOP_OWNER             | Apply to open a shop            |
| GET    | `/api/shops/my-shops`                            | FARMER, SHOP_OWNER             | Your shops and applications     |
| GET    | `/api/shops/:shopId`                             | Owner of the shop, SUPER_ADMIN | Shop details with documents     |
| PATCH  | `/api/shops/:shopId`                             | Owner of the shop              | Update shop details             |
| POST   | `/api/shops/:shopId/resubmit`                    | Owner of the shop              | Resubmit a rejected application |
| GET    | `/api/shops/:shopId/documents`                   | Owner of the shop, SUPER_ADMIN | List document metadata          |
| POST   | `/api/shops/:shopId/documents`                   | Owner of the shop              | Add a document                  |
| DELETE | `/api/shops/:shopId/documents/:documentId`       | Owner of the shop              | Remove a document               |
| GET    | `/api/admin/shops`                               | SUPER_ADMIN                    | List and search shops           |
| GET    | `/api/admin/shops/:shopId`                       | SUPER_ADMIN                    | Shop, owner and documents       |
| PATCH  | `/api/admin/shops/:shopId/review`                | SUPER_ADMIN                    | Mark as under review            |
| PATCH  | `/api/admin/shops/:shopId/approve`               | SUPER_ADMIN                    | Approve                         |
| PATCH  | `/api/admin/shops/:shopId/reject`                | SUPER_ADMIN                    | Reject with a reason            |
| PATCH  | `/api/admin/shops/:shopId/suspend`               | SUPER_ADMIN                    | Suspend with a reason           |
| PATCH  | `/api/admin/shops/:shopId/reactivate`            | SUPER_ADMIN                    | Reactivate a suspended shop     |
| PATCH  | `/api/admin/shops/:shopId/documents/:documentId` | SUPER_ADMIN                    | Verify or reject a document     |
| GET    | `/api/demo/admin`                                | SUPER_ADMIN                    | Temporary role example          |
| GET    | `/api/demo/shop-owner`                           | SHOP_OWNER                     | Temporary role example          |
| GET    | `/api/demo/farmer`                               | FARMER                         | Temporary role example          |
| GET    | `/api/demo/admin-or-shop-owner`                  | SUPER_ADMIN or SHOP_OWNER      | Temporary role example          |

Status codes used: `200` OK, `201` created, `400` invalid input, `401` not logged in or bad
token, `403` logged in but not allowed, `404` not found, `409` already exists or not possible in the
current state, `500` server error.

### Register

`POST /api/auth/register`

| Field      | Rules                                                           |
| ---------- | --------------------------------------------------------------- |
| `name`     | 2 to 100 characters                                             |
| `email`    | Valid email; stored in lowercase; must be unique                |
| `phone`    | 10-digit Indian mobile number starting with 6-9; must be unique |
| `password` | 8 to 72 characters, with at least one letter and one number     |

Every new account is a `FARMER`. A `role` field in the request is ignored, so nobody can
register as a Super Admin or Shop Owner. To become a Shop Owner, see [Shops](#shops).

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ravi Kumar","email":"ravi@example.com","phone":"9876543210","password":"farmer123"}'
```

Response `201`:

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "cc654f89-9280-4ea1-930c-bfd3e29d409c",
      "name": "Ravi Kumar",
      "email": "ravi@example.com",
      "phone": "9876543210",
      "role": "FARMER",
      "isActive": true,
      "createdAt": "2026-12-30T11:12:04.480Z"
    }
  }
}
```

Errors: `400` validation failed, `409` email or phone number already registered.

### Login

`POST /api/auth/login`

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ravi@example.com","password":"farmer123"}'
```

Response `200`:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "cc654f89-9280-4ea1-930c-bfd3e29d409c",
      "name": "Ravi Kumar",
      "email": "ravi@example.com",
      "phone": "9876543210",
      "role": "FARMER",
      "isActive": true,
      "createdAt": "2026-12-30T11:12:04.480Z"
    },
    "accessToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

Errors: `401` `Invalid email or password` (the same message whether the email is unknown or
the password is wrong), `403` account deactivated.

### Current user

`GET /api/auth/me` returns the same `user` object for whoever owns the token.

```bash
curl http://localhost:5000/api/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Logout

`POST /api/auth/logout`

```bash
curl -X POST http://localhost:5000/api/auth/logout \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

**Limitation:** access tokens are stateless. The server keeps no record of issued tokens, so
it cannot cancel one. This endpoint only confirms the request; the client must delete its
copy of the token. A token that was copied elsewhere keeps working until it expires
(`JWT_EXPIRES_IN`). True server-side logout needs a revocation mechanism, such as a token
blocklist or short-lived access tokens with stored refresh tokens. That is not implemented.

Deactivating a user (`isActive = false`) does take effect immediately, because every
authenticated request re-checks the user in the database.

## Authentication and authorization

### How JWT authentication works

1. The user logs in with email and password.
2. The server checks the password against the stored bcrypt hash.
3. The server creates a JWT containing the user's ID and role, signed with `JWT_SECRET`.
4. The client stores the token and sends it with every later request.
5. The `authenticate` middleware verifies the signature and expiry, then loads the user
   from the database and sets `req.user = { id, role }`.

The token is signed, not encrypted: anyone can read its contents, but nobody can change
them without the secret. Never put private data in a token.

### Passing the token

Send it in the `Authorization` header, with the word `Bearer` and a space before it:

```text
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

A missing, malformed, tampered or expired token gets a `401` response.

### Role-based authorization

Two separate middlewares, each with one job:

- **`authenticate`** answers "who are you?" (401 if it cannot tell).
- **`authorize(...roles)`** answers "are you allowed?" (403 if not).

```ts
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';

// Only Super Admins
router.get('/admin', authenticate, authorize(UserRole.SUPER_ADMIN), handler);

// Super Admins or Shop Owners
router.get('/reports', authenticate, authorize(UserRole.SUPER_ADMIN, UserRole.SHOP_OWNER), handler);
```

`UserRole` is the enum Prisma generates from `schema.prisma`, so roles are defined in one
place only. The role used for the check is read from the database on each request, never
from the request body, and not from the token either. A role change therefore applies at once.

The `/api/demo/*` routes exist only to demonstrate this; the shop routes are the real examples. Delete
`src/modules/auth/role-demo.routes.ts` and its line in `app.ts` once real modules exist.

### Creating a Super Admin

Super Admins cannot register through the API. Create one from the command line, after the
database tables exist:

```bash
ADMIN_NAME="Platform Admin" ADMIN_EMAIL="admin@example.com" \
ADMIN_PASSWORD="choose-a-strong-password" npm run db:create-admin
```

The password must be at least 12 characters. It is read from the environment, hashed, and
never written to a file.

### Security notes

- Passwords are hashed with bcrypt (cost 12). Plain-text passwords are never stored or logged.
- The password hash is never selected for API responses.
- Tokens are signed with HS256 only; tokens using any other algorithm are rejected.
- All database access goes through Prisma, which uses parameterized queries.
- Not included yet: rate limiting on login, refresh tokens, password reset and email
  verification. Add rate limiting before going to production.

## Shops

### Registration and approval workflow

1. A user registers and logs in. They are a `FARMER`.
2. They apply with `POST /api/shops/register`, sending shop details and document metadata.
   The application is saved with status `PENDING`. **Their role does not change.**
3. A Super Admin lists applications, optionally marks one `UNDER_REVIEW`, and may verify
   or reject individual documents.
4. The Super Admin approves or rejects:
   - **Approve**: status becomes `APPROVED`, `approvedAt` is recorded, and a `FARMER` owner
     becomes a `SHOP_OWNER`. Both changes happen in one database transaction.
   - **Reject**: a reason is required and stored. The owner's role is not changed.
5. After a rejection the owner can fix the details or documents and call
   `POST /api/shops/:shopId/resubmit`, which returns the application to `PENDING`.
6. A Super Admin can suspend an approved shop (reason required) and reactivate it later.

### Status lifecycle

```text
PENDING ──► UNDER_REVIEW ──► APPROVED ◄──► SUSPENDED
   │              │              │
   └──────────────┴──► REJECTED  └──► PENDING  (owner changed key details)
                          │
                          └──► PENDING  (owner resubmits)
```

| Status         | Meaning                                       | Can sell? | Owner can edit?                    |
| -------------- | --------------------------------------------- | --------- | ---------------------------------- |
| `PENDING`      | Waiting for a Super Admin                     | No        | Yes                                |
| `UNDER_REVIEW` | A Super Admin is looking at it                | No        | No                                 |
| `APPROVED`     | Live                                          | **Yes**   | Yes (key details need re-approval) |
| `REJECTED`     | Refused, see `rejectionReason`                | No        | Yes, then resubmit                 |
| `SUSPENDED`    | Blocked, see `suspensionReason`               | No        | No                                 |
| `INACTIVE`     | Reserved for owner-closed shops; not used yet | No        | No                                 |

Only `APPROVED` shops can sell. That rule lives in one function, `canShopSell()` in
`src/modules/shops/shop.rules.ts`, which the inventory and order modules must use.

### Business rules

- **One application at a time.** A user can have only one shop waiting for review
  (`PENDING` or `UNDER_REVIEW`). An existing `SHOP_OWNER` opens another shop the same way,
  by applying again; each shop is approved separately.
- **No duplicates.** An owner cannot have two live shops with the same name in the same
  PIN code, and a licence or registration number already used by another owner's shop is
  refused.
- **A fertilizer licence is required.** An application must include a `FERTILIZER_LICENSE`
  document with its number. A shop can be approved or reactivated only if its owner's
  account is active and it has a fertilizer licence document that has not been rejected.
- **Changing key details needs re-approval.** If the owner of an `APPROVED` shop changes
  `shopName`, `address`, `city`, `state` or `pincode`, the shop returns to `PENDING` and
  cannot sell until approved again. Changing `description`, `phone` or `email` does not.
- **Roles are granted, not requested.** The `SHOP_OWNER` role is given only by an approval.
  It is not removed when a shop is suspended; selling is controlled by the shop's status.
  Because the role is read from the database on every request, a newly approved owner does
  not need to log in again.

### Authorization rules

- Every shop route needs a valid token.
- `/api/admin/shops/*` is protected as a whole by `authenticate` and
  `authorize(SUPER_ADMIN)`, so owners cannot approve, reject, suspend or reactivate anything.
- Super Admins cannot apply for shops, and cannot edit shop details through the owner routes.
- The owner is always the logged-in user. `ownerId`, `status`, `approvedAt` and the reason
  fields are not accepted from the request; if sent, they are ignored.
- Ownership is checked in the service on every shop-specific request. Asking for someone
  else's shop returns `404 Shop not found`, the same as a shop that does not exist, so shop
  IDs cannot be probed.
- Documents (including their URLs) are returned only to the shop's owner and Super Admins.

### Documents

Only metadata is stored: the type, an optional number, a link to the file and the
verification status. The file itself must be uploaded to file storage separately; this API
does not accept file uploads.

| Field            | Rules                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `documentType`   | `BUSINESS_REGISTRATION`, `FERTILIZER_LICENSE`, `GST_CERTIFICATE`, `PAN_CARD`, `ADDRESS_PROOF` or `OTHER` |
| `documentNumber` | Optional, 3 to 50 characters, stored in uppercase                                                        |
| `documentUrl`    | An `http(s)` link to the uploaded file                                                                   |

New documents start with `verificationStatus: PENDING`. A Super Admin sets `VERIFIED` or
`REJECTED` (a note is required when rejecting). Owners can add documents at any time, up to
20 per shop, but can remove them only while the shop is `PENDING` or `REJECTED`.

### Owner API examples

Apply for a shop:

```bash
curl -X POST http://localhost:5000/api/shops/register \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "shopName": "Ravi Agro Store",
    "description": "Fertilizers and soil nutrients",
    "phone": "9876500000",
    "email": "store@example.com",
    "address": "12 Market Road",
    "city": "Pune",
    "state": "Maharashtra",
    "pincode": "411001",
    "documents": [
      {
        "documentType": "FERTILIZER_LICENSE",
        "documentNumber": "MH/FERT/123",
        "documentUrl": "https://files.example.com/licence.pdf"
      },
      {
        "documentType": "BUSINESS_REGISTRATION",
        "documentUrl": "https://files.example.com/registration.pdf"
      }
    ]
  }'
```

`description` and `email` are optional. Response `201`:

```json
{
  "success": true,
  "message": "Shop application submitted successfully. It is now awaiting review.",
  "data": {
    "shop": {
      "id": "61d6913f-5b56-4c13-91b0-87925760a81d",
      "ownerId": "55e1eecb-dbed-4229-aff4-4e0dab40d91c",
      "shopName": "Ravi Agro Store",
      "description": "Fertilizers and soil nutrients",
      "phone": "9876500000",
      "email": "store@example.com",
      "address": "12 Market Road",
      "city": "Pune",
      "state": "Maharashtra",
      "pincode": "411001",
      "status": "PENDING",
      "rejectionReason": null,
      "suspensionReason": null,
      "approvedAt": null,
      "createdAt": "2026-12-30T11:30:00.000Z",
      "updatedAt": "2026-12-30T11:30:00.000Z",
      "documents": [
        {
          "id": "6cd01a18-919b-4718-90c8-5124dc36a149",
          "shopId": "61d6913f-5b56-4c13-91b0-87925760a81d",
          "documentType": "FERTILIZER_LICENSE",
          "documentNumber": "MH/FERT/123",
          "documentUrl": "https://files.example.com/licence.pdf",
          "verificationStatus": "PENDING",
          "verificationNote": null,
          "verifiedAt": null,
          "uploadedAt": "2026-12-30T11:30:00.000Z"
        }
      ]
    }
  }
}
```

List your shops, and open one:

```bash
curl http://localhost:5000/api/shops/my-shops -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

curl http://localhost:5000/api/shops/SHOP_ID -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

Update details (send only the fields you want to change; `null` clears `description` or `email`):

```bash
curl -X PATCH http://localhost:5000/api/shops/SHOP_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"phone":"9876500001","description":"Open 9am to 7pm"}'
```

The response includes `requiresReapproval`, which is `true` when an approved shop went back
to `PENDING`:

```json
{
  "success": true,
  "message": "Shop updated. Because key details changed, it must be approved again before it can sell.",
  "data": { "shop": { "status": "PENDING", "...": "..." }, "requiresReapproval": true }
}
```

Resubmit after a rejection, and manage documents:

```bash
curl -X POST http://localhost:5000/api/shops/SHOP_ID/resubmit \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

curl -X POST http://localhost:5000/api/shops/SHOP_ID/documents \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"documentType":"GST_CERTIFICATE","documentNumber":"27ABCDE1234F1Z5","documentUrl":"https://files.example.com/gst.pdf"}'

curl -X DELETE http://localhost:5000/api/shops/SHOP_ID/documents/DOCUMENT_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Super Admin API examples

All of these need a Super Admin's token.

List shops. Every query parameter is optional:

| Parameter   | Default | Description                                                        |
| ----------- | ------- | ------------------------------------------------------------------ |
| `page`      | `1`     | Page number                                                        |
| `limit`     | `20`    | Shops per page, at most 100                                        |
| `status`    | all     | One of the shop statuses                                           |
| `search`    | none    | Matches shop name, shop phone, owner email or owner phone          |
| `sortOrder` | `desc`  | `desc` for newest first, `asc` for oldest first (by creation date) |

```bash
curl "http://localhost:5000/api/admin/shops?status=PENDING&search=ravi&page=1&limit=20" \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

```json
{
  "success": true,
  "message": "Shops fetched successfully",
  "data": {
    "shops": [
      {
        "id": "61d6913f-5b56-4c13-91b0-87925760a81d",
        "shopName": "Ravi Agro Store",
        "status": "PENDING",
        "...": "...",
        "owner": {
          "id": "55e1eecb-dbed-4229-aff4-4e0dab40d91c",
          "name": "Ravi Kumar",
          "email": "ravi@example.com",
          "phone": "9876543210",
          "role": "FARMER",
          "isActive": true
        },
        "_count": { "documents": 2 }
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
  }
}
```

Open one application (shop, owner, reviewer and documents), and mark it under review:

```bash
curl http://localhost:5000/api/admin/shops/SHOP_ID -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"

curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/review \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

Verify or reject a document:

```bash
curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/documents/DOCUMENT_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"verificationStatus":"VERIFIED"}'
```

Approve (allowed from `PENDING` or `UNDER_REVIEW`):

```bash
curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/approve \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

```json
{
  "success": true,
  "message": "Shop approved. The owner now has the SHOP_OWNER role.",
  "data": { "shop": { "status": "APPROVED", "...": "..." }, "ownerPromoted": true }
}
```

Reject (from `PENDING` or `UNDER_REVIEW`), suspend (from `APPROVED`) and reactivate (from
`SUSPENDED`). The reason must be 10 to 500 characters:

```bash
curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/reject \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Licence copy is unreadable"}'

curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/suspend \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Selling expired stock"}'

curl -X PATCH http://localhost:5000/api/admin/shops/SHOP_ID/reactivate \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

An action that does not fit the shop's current status returns `409`:

```json
{
  "success": false,
  "message": "Cannot suspend a shop with status PENDING. Allowed: APPROVED."
}
```

### Database change in this step

One column was added: `shops.suspensionReason`, so the reason for a suspension is kept
apart from the reason for a rejection. It comes with its own migration,
`20261230120000_add_shop_suspension_reason`. Apply it with `npm run db:migrate`
(development) or `npm run db:deploy` (production).

## Database architecture

All modules share one PostgreSQL database. The schema lives in `prisma/schema.prisma`.

```text
User ──< Shop ──< ShopDocument
 │        │
 │        └──< Inventory >── Product >── Category
 │                 │
 ├── Cart ──< CartItem (points at Inventory)
 │
 └──< Order ──< OrderItem (points at Shop and Product)
        │
        └── Payment
```

`A ──< B` means "one A has many B". `A ── B` means one-to-one.

### Entities

| Model          | Table            | What it stores                                                   |
| -------------- | ---------------- | ---------------------------------------------------------------- |
| `User`         | `users`          | Everyone who can log in, with a `role`                           |
| `Shop`         | `shops`          | A shop, its address and its approval `status`                    |
| `ShopDocument` | `shop_documents` | Licence and registration documents (metadata and file link only) |
| `Category`     | `categories`     | Groups of fertilizers                                            |
| `Product`      | `products`       | The central fertilizer catalog, managed by the Super Admin       |
| `Inventory`    | `inventory`      | One product on sale at one shop: that shop's price and stock     |
| `Cart`         | `carts`          | A farmer's cart (one per user)                                   |
| `CartItem`     | `cart_items`     | A line in a cart, pointing at an inventory row                   |
| `Order`        | `orders`         | One checkout by a farmer, with delivery details and total        |
| `OrderItem`    | `order_items`    | One product bought from one shop, with name and price snapshots  |
| `Payment`      | `payments`       | The payment for an order                                         |

### Important relationships

| Relationship                | Type         | On delete                                           |
| --------------------------- | ------------ | --------------------------------------------------- |
| User → Shops (owner)        | one-to-many  | Restrict: an owner with shops cannot be deleted     |
| User → Shops (reviewer)     | one-to-many  | Set null: the shop keeps its status                 |
| User → Cart                 | one-to-one   | Cascade                                             |
| User → Orders               | one-to-many  | Restrict: order history is never lost               |
| Shop → ShopDocuments        | one-to-many  | Cascade                                             |
| Shop → Inventory            | one-to-many  | Cascade                                             |
| Category → Products         | one-to-many  | Restrict                                            |
| Product → Inventory         | one-to-many  | Restrict                                            |
| Shop ↔ Product              | many-to-many | Through the `Inventory` join model                  |
| Cart → CartItems            | one-to-many  | Cascade                                             |
| Inventory → CartItems       | one-to-many  | Cascade: a removed listing leaves carts             |
| Order → OrderItems          | one-to-many  | Cascade                                             |
| Shop / Product → OrderItems | one-to-many  | Restrict: sold shops and products cannot be deleted |
| Order → Payment             | one-to-one   | Restrict                                            |

Because of the Restrict rules, users, shops and products are normally switched off
(`isActive = false`, or shop status `INACTIVE`) rather than deleted.

### Design decisions

- **UUID primary keys** on every table, so IDs cannot be guessed and never clash.
- **Money is `Decimal(10, 2)`**, never a floating-point number.
- **`passwordHash`, not `password`**: only a hash is ever stored.
- **Central catalog**: shops never create products. They add an `Inventory` row that links
  their shop to a catalog product. `(shopId, productId)` is unique, so a shop lists each
  product once.
- **Available stock is calculated, not stored**: `stockQuantity - reservedQuantity`.
- **Only approved shops sell**: listings are shown to farmers only when the shop's status
  is `APPROVED`. That filter belongs in the queries written in later steps.
- **Carts can mix shops**: a cart item points at an inventory row, which already identifies
  the shop. Carts do not copy prices, so they always show the current price.
- **Orders can mix shops**: every `OrderItem` records its shop and has its own `status`, so
  each shop fulfils its part independently. `Order.status` is the overall state.
- **Snapshots**: order items copy the product name, unit and price at checkout, and orders
  copy the delivery address. Old orders stay correct when the catalog changes.
- **One payment per order**: `Payment.orderId` is unique.
- **CHECK constraints**: Prisma cannot express rules such as "stock is never negative", so
  they are written by hand at the bottom of the first migration. PostgreSQL then rejects
  negative stock, reserving more than is in stock, quantities below 1, negative money, and
  an item subtotal that is not `unitPrice x quantity`.

## Database setup

### 1. Install PostgreSQL

On Ubuntu/Debian:

```bash
sudo apt update
sudo apt install postgresql
sudo systemctl enable --now postgresql
```

On macOS use `brew install postgresql@17`; on Windows use the installer from
<https://www.postgresql.org/download/>.

### 2. Create a user and a database

```bash
sudo -u postgres psql
```

Then, inside `psql` (choose your own password):

```sql
CREATE USER agromart WITH PASSWORD 'choose-a-password' CREATEDB;
CREATE DATABASE agromart OWNER agromart;
\q
```

`CREATEDB` is needed in development because `prisma migrate dev` creates a temporary
"shadow" database to check migrations.

### 3. Point the app at it

Edit `DATABASE_URL` in `.env` (not `.env.example`):

```text
DATABASE_URL="postgresql://agromart:choose-a-password@localhost:5432/agromart?schema=public"
```

### 4. Create the tables

```bash
npm run db:status     # lists the migrations that have not been applied yet
npm run db:migrate    # applies them and regenerates the Prisma Client
```

The migrations are already in `prisma/migrations/`, so `db:migrate` only applies them.

### Changing the schema later

1. Edit `prisma/schema.prisma`.
2. Run `npm run db:validate`.
3. Run `npm run db:migrate -- --name describe_your_change`.
4. Commit the new folder in `prisma/migrations/`.

Never edit a migration that has already been applied. In production, run
`npm run db:deploy` instead of `db:migrate`.

### Using the database in code

```ts
import { prisma } from './config/prisma';

const categories = await prisma.category.findMany();
```

## Configuration notes

- **`app.ts` vs `server.ts`**: `app.ts` only builds the Express app; `server.ts` starts it.
  Keeping them apart means the app can be created without opening a network port.
- **CommonJS output**: `package.json` uses `"type": "commonjs"`, so relative imports need no
  file extension (`import { env } from './config/env'`).
- **Prisma 7**: the Prisma CLI reads its settings from `prisma7.config.ts`, including the
  database URL. The client is generated into `src/generated/prisma` (git-ignored) and
  connects through the `@prisma/adapter-pg` driver adapter in `src/config/prisma.ts`.

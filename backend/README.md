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

> **Current status: Steps 1-10 complete, audited and hardened for a frontend.**
> Authentication, shop approval, the catalog, inventory, carts, multi-shop orders, Razorpay
> payments and notifications are in place. After the review, rate limiting, CORS, automatic
> refunds for cancelled paid orders and an accurate status for partly cancelled orders were
> added. What is still open is listed under
> [Before going to production](#before-going-to-production).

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
│   │   │   └── auth.types.ts        # TypeScript types for this module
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
│   │   ├── categories/
│   │   │   ├── category.routes.ts        # Public routes (/api/categories)
│   │   │   ├── category.admin.routes.ts  # Super Admin routes (/api/admin/categories)
│   │   │   ├── category.controller.ts
│   │   │   ├── category.service.ts
│   │   │   ├── category.validation.ts
│   │   │   └── category.types.ts
│   │   ├── products/
│   │   │   ├── product.routes.ts         # Public routes (/api/products)
│   │   │   ├── product.admin.routes.ts   # Super Admin routes (/api/admin/products)
│   │   │   ├── product.controller.ts
│   │   │   ├── product.service.ts
│   │   │   ├── product.validation.ts
│   │   │   └── product.types.ts
│   │   ├── cart/
│   │   │   ├── cart.routes.ts            # /api/cart (farmers only)
│   │   │   ├── cart.controller.ts
│   │   │   ├── cart.service.ts           # Totals, stock and price re-checks
│   │   │   ├── cart.validation.ts
│   │   │   └── cart.types.ts
│   │   ├── inventory/
│   │   │   ├── inventory.routes.ts       # /api/inventory
│   │   │   ├── inventory.availability.ts # "Can this be bought?" rule, shared with the cart
│   │   │   ├── inventory.stock.ts        # Reserve, release and deduct stock for orders
│   │   │   ├── inventory.controller.ts
│   │   │   ├── inventory.service.ts      # Stock rules, ownership checks, queries
│   │   │   ├── inventory.validation.ts
│   │   │   └── inventory.types.ts
│   │   ├── orders/
│   │   │   ├── order.routes.ts           # Farmer routes (/api/orders)
│   │   │   ├── order.controller.ts
│   │   │   ├── order.service.ts          # Checkout, my orders, cancel
│   │   │   ├── shop-order.routes.ts      # Shop owner routes (/api/shop-orders)
│   │   │   ├── shop-order.controller.ts
│   │   │   ├── shop-order.service.ts     # A shop's orders and fulfilment
│   │   │   ├── order.shared.ts           # Order lock, cancellation, stock moves
│   │   │   ├── order.rules.ts            # Status transitions and parent status
│   │   │   ├── order.validation.ts
│   │   │   └── order.types.ts
│   │   ├── users/               # (empty for now, like the folders below)
│   │   ├── inventory/
│   │   ├── cart/
│   │   ├── orders/
│   │   ├── payments/            # Razorpay payments, webhook, expiry, refunds
│   │   └── notifications/       # In-app notifications, email/SMS delivery
│   ├── middleware/
│   │   ├── authenticate.ts      # Checks the JWT, sets req.user
│   │   ├── authorize.ts         # Checks the user's role
│   │   ├── validate.ts          # Checks body, URL params and query with Zod
│   │   ├── requestLogger.ts     # Logs every request
│   │   ├── securityHeaders.ts   # Standard security headers on every response
│   │   ├── cors.ts              # Which websites may call the API from a browser
│   │   ├── rateLimit.ts         # Limits on login, registration and payment requests
│   │   ├── notFound.ts          # 404 for unknown routes
│   │   └── errorHandler.ts      # Turns errors into JSON responses
│   ├── utils/
│   │   ├── AppError.ts          # Error class carrying an HTTP status code
│   │   ├── commonSchemas.ts     # Shared Zod schemas (email, phone, PIN code, ID, URL)
│   │   ├── pagination.ts        # Shared page/limit handling for list endpoints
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

| Variable                       | Required     | Default       | Description                                                                        |
| ------------------------------ | ------------ | ------------- | ---------------------------------------------------------------------------------- |
| `PORT`                         | No           | `5000`        | Port the server listens on                                                         |
| `NODE_ENV`                     | No           | `development` | `development` or `production`                                                      |
| `DATABASE_URL`                 | Yes          | none          | PostgreSQL connection string                                                       |
| `JWT_SECRET`                   | Yes          | none          | Secret key for signing login tokens, at least 32 characters                        |
| `JWT_EXPIRES_IN`               | No           | `1d`          | Token lifetime: a number plus `s`, `m`, `h` or `d`                                 |
| `RAZORPAY_KEY_ID`              | For payments | none          | Razorpay API key ID (public)                                                       |
| `RAZORPAY_KEY_SECRET`          | For payments | none          | Razorpay API key secret. Server only                                               |
| `RAZORPAY_WEBHOOK_SECRET`      | For webhooks | none          | The secret you set for the webhook in the Razorpay dashboard                       |
| `PAYMENT_WINDOW_MINUTES`       | No           | `30`          | Minutes an order may stay unpaid before it expires                                 |
| `PAYMENT_EXPIRY_SWEEP_SECONDS` | No           | `60`          | How often overdue orders are expired; `0` turns the timer off                      |
| `CORS_ALLOWED_ORIGINS`         | For browsers | empty         | Websites allowed to call the API, comma-separated ([CORS](#cors))                  |
| `TRUST_PROXY`                  | Behind proxy | `0`           | Number of reverse proxies in front of the server ([Rate limiting](#rate-limiting)) |
| `RATE_LIMIT_WINDOW_MINUTES`    | No           | `15`          | Length of the counting window for every limit below                                |
| `RATE_LIMIT_LOGIN_MAX`         | No           | `10`          | Failed logins per email address per window                                         |
| `RATE_LIMIT_LOGIN_IP_MAX`      | No           | `50`          | Failed logins per IP address per window                                            |
| `RATE_LIMIT_REGISTER_MAX`      | No           | `20`          | Registrations per IP address per window                                            |
| `RATE_LIMIT_PAYMENT_MAX`       | No           | `30`          | Payment starts + confirmations per user per window                                 |
| `RATE_LIMIT_GENERAL_MAX`       | No           | `0` (off)     | All other requests per IP address per window                                       |

The variables are validated with Zod in `src/config/env.ts` when the app starts. If one is
missing or invalid, the app prints what is wrong and exits. In application code, always
import `env` from `src/config/env` instead of reading `process.env` directly.

Generate a `JWT_SECRET` of your own and paste it into `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Anyone who knows this secret can create valid tokens for any user, so keep it out of Git and
use a different one in production. Changing it logs everyone out.

Email and SMS notifications have their own optional variables (`EMAIL_PROVIDER`, `SMTP_*`,
`SMS_PROVIDER`, `TWILIO_*`); see [Email and SMS configuration](#email-and-sms-configuration).

The Razorpay variables are explained under [Payments](#payments). Without them the API
runs normally and only the payment endpoints answer `503`.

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
# {"success":true,"message":"AgroMart API is running","data":{"status":"ok","uptime":1.23,"timestamp":"..."}}
```

## npm scripts

| Script                    | What it does                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Runs the server from TypeScript with automatic restarts                                                                    |
| `npm run build`           | Generates the Prisma Client, type-checks and compiles to `dist/`                                                           |
| `npm start`               | Runs the compiled server from `dist/` (run `build` first)                                                                  |
| `npm run lint`            | Checks the code with ESLint                                                                                                |
| `npm run format`          | Formats all files with Prettier                                                                                            |
| `npm run format:check`    | Checks formatting without changing any file                                                                                |
| `npm run db:generate`     | Generates the Prisma Client from `schema.prisma`                                                                           |
| `npm run db:validate`     | Checks `schema.prisma` for errors                                                                                          |
| `npm run db:migrate`      | Development: applies pending migrations and creates new ones                                                               |
| `npm run db:deploy`       | Production: applies pending migrations only                                                                                |
| `npm run db:status`       | Shows which migrations have been applied                                                                                   |
| `npm run db:studio`       | Opens Prisma Studio, a browser UI for the data                                                                             |
| `npm run db:create-admin` | Creates a Super Admin account (see [Creating a Super Admin](#creating-a-super-admin))                                      |
| `npm run payments:expire` | Expires overdue unpaid orders and follows up pending refunds, once (see [Failure and expiration](#failure-and-expiration)) |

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

| Method     | Path                                             | Access                          | Description                                    |
| ---------- | ------------------------------------------------ | ------------------------------- | ---------------------------------------------- |
| GET        | `/api/health`                                    | Public                          | Health check                                   |
| POST       | `/api/auth/register`                             | Public                          | Create a farmer account                        |
| POST       | `/api/auth/login`                                | Public                          | Log in and get an access token                 |
| GET        | `/api/auth/me`                                   | Logged in                       | The current user's profile                     |
| POST       | `/api/auth/logout`                               | Logged in                       | Log out (see limitation below)                 |
| POST       | `/api/shops/register`                            | FARMER, SHOP_OWNER              | Apply to open a shop                           |
| GET        | `/api/shops/my-shops`                            | FARMER, SHOP_OWNER              | Your shops and applications                    |
| GET        | `/api/shops/:shopId`                             | Owner of the shop, SUPER_ADMIN  | Shop details with documents                    |
| PATCH      | `/api/shops/:shopId`                             | Owner of the shop               | Update shop details                            |
| POST       | `/api/shops/:shopId/resubmit`                    | Owner of the shop               | Resubmit a rejected application                |
| GET        | `/api/shops/:shopId/documents`                   | Owner of the shop, SUPER_ADMIN  | List document metadata                         |
| POST       | `/api/shops/:shopId/documents`                   | Owner of the shop               | Add a document                                 |
| DELETE     | `/api/shops/:shopId/documents/:documentId`       | Owner of the shop               | Remove a document                              |
| GET        | `/api/admin/shops`                               | SUPER_ADMIN                     | List and search shops                          |
| GET        | `/api/admin/shops/:shopId`                       | SUPER_ADMIN                     | Shop, owner and documents                      |
| PATCH      | `/api/admin/shops/:shopId/review`                | SUPER_ADMIN                     | Mark as under review                           |
| PATCH      | `/api/admin/shops/:shopId/approve`               | SUPER_ADMIN                     | Approve                                        |
| PATCH      | `/api/admin/shops/:shopId/reject`                | SUPER_ADMIN                     | Reject with a reason                           |
| PATCH      | `/api/admin/shops/:shopId/suspend`               | SUPER_ADMIN                     | Suspend with a reason                          |
| PATCH      | `/api/admin/shops/:shopId/reactivate`            | SUPER_ADMIN                     | Reactivate a suspended shop                    |
| PATCH      | `/api/admin/shops/:shopId/documents/:documentId` | SUPER_ADMIN                     | Verify or reject a document                    |
| GET        | `/api/categories`                                | Public                          | Browse active categories                       |
| GET        | `/api/categories/:categoryId`                    | Public                          | A category and its active products             |
| GET        | `/api/products`                                  | Public                          | Browse, search and filter active products      |
| GET        | `/api/products/:productId`                       | Public                          | Product details                                |
| GET        | `/api/admin/categories`                          | SUPER_ADMIN                     | All categories, including inactive             |
| POST       | `/api/admin/categories`                          | SUPER_ADMIN                     | Create a category                              |
| GET        | `/api/admin/categories/:categoryId`              | SUPER_ADMIN                     | Any category with its products                 |
| PATCH      | `/api/admin/categories/:categoryId`              | SUPER_ADMIN                     | Update, activate or deactivate a category      |
| DELETE     | `/api/admin/categories/:categoryId`              | SUPER_ADMIN                     | Delete an unused category                      |
| GET        | `/api/admin/products`                            | SUPER_ADMIN                     | All products, including inactive               |
| POST       | `/api/admin/products`                            | SUPER_ADMIN                     | Create a product                               |
| GET        | `/api/admin/products/:productId`                 | SUPER_ADMIN                     | Any product                                    |
| PATCH      | `/api/admin/products/:productId`                 | SUPER_ADMIN                     | Update a product                               |
| PATCH      | `/api/admin/products/:productId/deactivate`      | SUPER_ADMIN                     | Hide a product                                 |
| PATCH      | `/api/admin/products/:productId/activate`        | SUPER_ADMIN                     | Show a product again                           |
| GET        | `/api/inventory`                                 | Public                          | Browse what is on sale across all shops        |
| POST       | `/api/inventory`                                 | SHOP_OWNER (own approved shop)  | Add a catalog product to a shop                |
| GET        | `/api/inventory/shop/:shopId`                    | Owner of the shop, SUPER_ADMIN  | A shop's full inventory                        |
| GET        | `/api/inventory/shop/:shopId/low-stock`          | Owner of the shop, SUPER_ADMIN  | Items running low                              |
| GET        | `/api/inventory/:inventoryId`                    | Owner of the shop, SUPER_ADMIN  | One inventory item                             |
| PATCH      | `/api/inventory/:inventoryId`                    | Owner of the shop, SUPER_ADMIN  | Change price, stock, threshold or availability |
| DELETE     | `/api/inventory/:inventoryId`                    | Owner of the shop, SUPER_ADMIN  | Remove a listing                               |
| GET        | `/api/cart`                                      | FARMER                          | Your cart with current prices and stock        |
| POST       | `/api/cart/items`                                | FARMER                          | Add a listing to your cart                     |
| PATCH      | `/api/cart/items/:itemId`                        | FARMER                          | Change a line's quantity                       |
| DELETE     | `/api/cart/items/:itemId`                        | FARMER                          | Remove a line                                  |
| DELETE     | `/api/cart`                                      | FARMER                          | Empty your cart                                |
| POST       | `/api/orders/checkout`                           | FARMER                          | Turn the cart into an order                    |
| GET        | `/api/orders`                                    | FARMER, SHOP_OWNER (own orders) | Orders you placed                              |
| GET        | `/api/orders/:orderId`                           | FARMER, SHOP_OWNER (own orders) | One order with its shop orders and items       |
| PATCH      | `/api/orders/:orderId/cancel`                    | FARMER, SHOP_OWNER (own orders) | Cancel what has not shipped                    |
| GET        | `/api/shop-orders`                               | SHOP_OWNER (own shops)          | Orders your shops must fulfil                  |
| GET        | `/api/shop-orders/:shopOrderId`                  | SHOP_OWNER (own shops)          | One shop order                                 |
| PATCH      | `/api/shop-orders/:shopOrderId/status`           | SHOP_OWNER (own shops)          | Move a shop order to its next status           |
| POST       | `/api/payments/initiate`                         | FARMER (own orders)             | Start paying for an order                      |
| POST       | `/api/payments/verify`                           | FARMER (own orders)             | Confirm a payment made in Razorpay's form      |
| GET        | `/api/payments/order/:orderId`                   | FARMER, SHOP_OWNER (own orders) | Payment history of an order                    |
| POST       | `/api/payments/webhook`                          | Razorpay (signature, no login)  | Payment and refund events from Razorpay        |
| GET        | `/api/admin/payments`                            | SUPER_ADMIN                     | All payments; filter by status or order number |
| POST       | `/api/admin/payments/:paymentId/refunds`         | SUPER_ADMIN                     | Refund part or all of a payment                |
| GET        | `/api/notifications`                             | Any logged-in user              | Your notifications, newest first               |
| GET        | `/api/notifications/unread-count`                | Any logged-in user              | How many are unread                            |
| PATCH      | `/api/notifications/:notificationId/read`        | Any logged-in user              | Mark one as read                               |
| PATCH      | `/api/notifications/read-all`                    | Any logged-in user              | Mark all as read                               |
| DELETE     | `/api/notifications/:notificationId`             | Any logged-in user              | Remove one from your list                      |
| GET, PATCH | `/api/notifications/preferences`                 | Any logged-in user              | Email/SMS preferences                          |

Status codes used: `200` OK, `201` created, `400` invalid input, `401` not logged in or bad
token, `403` logged in but not allowed, `404` not found, `409` already exists or not possible in the
current state, `500` server error. Payments also use `202` (still processing), `402` (the
payment failed), `502` (Razorpay could not be reached or refused) and `503` (payments not
configured).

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

Every module's routes file shows this in use; `src/modules/shops/shop.admin.routes.ts` is a
short example. (The temporary `/api/demo/*` example routes from Step 3 have been removed.)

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
- The server refuses to start if `JWT_SECRET` is still the example value from
  `.env.example`: that value is public, so anyone could forge tokens with it.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and
  `Referrer-Policy: no-referrer`, and the `X-Powered-By` header is switched off.
- An unexpected error (`500`) always answers `"Internal server error"`. The details are
  written to the server's console only, in every environment.
- Login, registration and the payment endpoints are rate limited; see
  [Rate limiting](#rate-limiting).
- Browsers on other websites can only call the API if their origin is listed in
  `CORS_ALLOWED_ORIGINS`; see [CORS](#cors).
- Not included yet: refresh tokens, password reset and email verification. See
  [Before going to production](#before-going-to-production).

### Rate limiting

A rate limit is a ceiling on how often one caller may use a route within a time window
(`RATE_LIMIT_WINDOW_MINUTES`, 15 by default). It is done with
[`express-rate-limit`](https://www.npmjs.com/package/express-rate-limit) in
`src/middleware/rateLimit.ts`. Only the sensitive routes are limited:

| Route                                          | Counted per    | What counts           | Variable (default)             |
| ---------------------------------------------- | -------------- | --------------------- | ------------------------------ |
| `POST /api/auth/login`                         | email address  | failed attempts only  | `RATE_LIMIT_LOGIN_MAX` (10)    |
| `POST /api/auth/login`                         | IP address     | failed attempts only  | `RATE_LIMIT_LOGIN_IP_MAX` (50) |
| `POST /api/auth/register`                      | IP address     | every request         | `RATE_LIMIT_REGISTER_MAX` (20) |
| `POST /api/payments/initiate` and `/verify`    | logged-in user | every request, shared | `RATE_LIMIT_PAYMENT_MAX` (30)  |
| Everything else (not the webhook or `/health`) | IP address     | every request         | `RATE_LIMIT_GENERAL_MAX` (off) |

Setting a variable to `0` switches that limit off. Over the limit, the API answers `429`:

```json
{
  "success": false,
  "message": "Too many failed login attempts for this account. Please wait a few minutes and try again."
}
```

together with the headers `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` and
`Retry-After` (seconds to wait). A frontend should show the message and not retry before then.

Why these choices:

- **Browsing, the cart and orders are not limited by default.** Mobile networks put
  thousands of phones behind one public IP address, so a tight per-IP limit would lock out
  honest farmers. For the same reason the per-IP login limit is much higher than the
  per-email one, and successful logins are never counted.
- **The per-email login limit has a cost:** someone who knows a user's email can keep that
  user from logging in for one window by failing on purpose. Password guessing is the worse
  problem, and the window is short. Users who are already logged in are not affected.
- **Payments are counted per user**, after login, so farmers sharing an address never use up
  each other's allowance. A normal payment is two requests.

**Reverse proxies (`TRUST_PROXY`).** Per-IP limits need the caller's real address. Behind
nginx, a load balancer or a hosting platform, every request appears to come from the proxy,
and the real address is in the `X-Forwarded-For` header. Set `TRUST_PROXY` to the exact
number of proxies you run in front of the server (usually `1`). Leave it at `0` when clients
connect directly: with `0` the header is ignored, because anybody can send a fake one. Too
low a number makes all users share one limit; too high lets a client fake its address and
dodge the limits. If the header arrives while `TRUST_PROXY=0`, the limiter logs a warning.

**Limitation: the counters are kept in the server's memory.**

- They reset when the server restarts.
- Each running copy of the server counts on its own. With several copies behind a load
  balancer, a caller really gets up to "limit × number of copies".

That is fine for one server. Before running several, either move the limits to the reverse
proxy / load balancer, or give `express-rate-limit` a shared store (Redis, Memcached or a
database table). Neither is set up here.

### CORS

A browser only lets a page on one website call an API on another if the API says so. That
rule is CORS. It is handled in `src/middleware/cors.ts`, driven by one variable:

```bash
# Local development: the address your frontend dev server prints, exactly
CORS_ALLOWED_ORIGINS=http://localhost:5173

# Several origins: comma-separated
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Production: your real frontend address(es), with https
CORS_ALLOWED_ORIGINS=https://YOUR-FRONTEND-DOMAIN
```

An origin is scheme + host + port, with no path and no trailing slash.
`http://localhost:5173` and `http://127.0.0.1:5173` are different origins. The server
refuses to start if an entry is malformed or is `*`.

| Request                                                               | Result                                                     |
| --------------------------------------------------------------------- | ---------------------------------------------------------- |
| No `Origin` header (curl, Postman, mobile apps, the Razorpay webhook) | Handled normally; CORS does not apply                      |
| `Origin` on the list                                                  | Handled, with `Access-Control-Allow-Origin: <that origin>` |
| `Origin` is the API's own address                                     | Handled normally                                           |
| Any other `Origin`                                                    | `403`, the request is not processed                        |

- Allowed methods: `GET`, `POST`, `PATCH`, `DELETE`. Allowed request headers:
  `Authorization` and `Content-Type`. Preflight (`OPTIONS`) answers are cached by the
  browser for 10 minutes.
- Page scripts may read the `RateLimit-*` and `Retry-After` response headers.
- **No wildcard, no credentials.** Login uses an `Authorization: Bearer` header, not
  cookies, so `Access-Control-Allow-Credentials` is never sent and the frontend must not
  use `credentials: 'include'`.
- The default is empty: until you set the variable, no other website can call the API from
  a browser. The production domain is deliberately not pre-filled.
- CORS is enforced by browsers only. It is not a firewall; every route still checks the
  token and the role.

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
`src/modules/shops/shop.rules.ts`, which the inventory module uses and the order module must use.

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

## Product catalog

### Overview

AgroMart has one central catalog of fertilizers, managed by Super Admins. Shops do not
create products. In the next step, an approved shop will pick a product from this catalog
and add it to its inventory with its own price and stock.

- A **category** groups products, for example "Nitrogen" or "Organic".
- A **product** belongs to exactly one category; a category can hold many products.
- A product is identified by **name + brand + unit**. The unit describes the pack, such as
  `45 kg bag` or `1 litre bottle`, so the same fertilizer in two pack sizes is two products.

### Authorization rules

- **Browsing is public.** The `GET /api/categories` and `GET /api/products` routes need no
  token, so farmers, shop owners and visitors can all look at the catalog.
- **Managing is Super Admin only.** Everything under `/api/admin/categories` and
  `/api/admin/products` is protected by `authenticate` and `authorize(SUPER_ADMIN)`.
  Shop owners and farmers get `403`.
- **Hidden means hidden.** Public routes return a product only if it is active **and** its
  category is active. Anything else gets `404`, the same as if it did not exist. Public
  routes ignore an `isActive` query parameter.
- `id`, `isActive`, `createdAt` and `updatedAt` are never accepted when creating a product.

### Category management

| Field         | Rules                                                                        |
| ------------- | ---------------------------------------------------------------------------- |
| `name`        | 2 to 80 characters; unique, ignoring upper/lower case                        |
| `description` | Optional, up to 500 characters                                               |
| `isActive`    | Update only. `false` hides the category and all its products from the public |

```bash
# Create
curl -X POST http://localhost:5000/api/admin/categories \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Nitrogen","description":"Nitrogen fertilizers"}'
```

Response `201`:

```json
{
  "success": true,
  "message": "Category created successfully",
  "data": {
    "category": {
      "id": "71b04e15-46b7-447c-96b8-d99020e6b8d9",
      "name": "Nitrogen",
      "description": "Nitrogen fertilizers",
      "isActive": true,
      "createdAt": "2026-12-30T11:24:46.814Z",
      "updatedAt": "2026-12-30T11:24:46.814Z"
    }
  }
}
```

```bash
# Update (send only what changes), or deactivate
curl -X PATCH http://localhost:5000/api/admin/categories/CATEGORY_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"description":"Urea and other nitrogen fertilizers"}'

curl -X PATCH http://localhost:5000/api/admin/categories/CATEGORY_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"isActive":false}'

# Delete
curl -X DELETE http://localhost:5000/api/admin/categories/CATEGORY_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

A category that still has products, active or not, cannot be deleted. Products are never
deleted along with a category:

```json
{
  "success": false,
  "message": "This category cannot be deleted because 4 products use it. Move the products to another category, or set the category to inactive instead."
}
```

Browsing categories (public). `page`, `limit` and `search` are optional:

```bash
curl "http://localhost:5000/api/categories?search=nitro"

curl http://localhost:5000/api/categories/CATEGORY_ID
```

The list gives each category a `productCount`. The details response adds a `products`
array with up to 50 of the category's active products; use
`GET /api/products?categoryId=...` to page through all of them.

### Product management

| Field         | Rules                                                            |
| ------------- | ---------------------------------------------------------------- |
| `name`        | 2 to 150 characters                                              |
| `brand`       | 2 to 100 characters                                              |
| `unit`        | The pack, 1 to 30 characters, e.g. `45 kg bag`                   |
| `categoryId`  | Must be an existing, active category                             |
| `description` | Optional, up to 2000 characters                                  |
| `composition` | Optional, up to 200 characters, e.g. `46% N` or `NPK 10:26:26`   |
| `imageUrl`    | Optional `http(s)` link to a photo. Images are not uploaded here |

```bash
# Create
curl -X POST http://localhost:5000/api/admin/products \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Urea",
    "brand": "IFFCO",
    "composition": "46% N",
    "unit": "45 kg bag",
    "categoryId": "CATEGORY_ID",
    "imageUrl": "https://img.example.com/urea.jpg"
  }'
```

Response `201`:

```json
{
  "success": true,
  "message": "Product created successfully",
  "data": {
    "product": {
      "id": "9600cfff-a40d-456c-b1e5-b105aeae29ee",
      "name": "Urea",
      "brand": "IFFCO",
      "description": null,
      "composition": "46% N",
      "unit": "45 kg bag",
      "imageUrl": "https://img.example.com/urea.jpg",
      "isActive": true,
      "createdAt": "2026-12-30T11:24:46.999Z",
      "updatedAt": "2026-12-30T11:24:46.999Z",
      "category": {
        "id": "71b04e15-46b7-447c-96b8-d99020e6b8d9",
        "name": "Nitrogen",
        "isActive": true
      }
    }
  }
}
```

A second product with the same name, brand and unit (ignoring upper/lower case) is refused
with `409`.

```bash
# Update: send only what changes. null clears description, composition or imageUrl.
curl -X PATCH http://localhost:5000/api/admin/products/PRODUCT_ID \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"description":"Neem coated urea","imageUrl":null}'

# Deactivate and reactivate
curl -X PATCH http://localhost:5000/api/admin/products/PRODUCT_ID/deactivate \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"

curl -X PATCH http://localhost:5000/api/admin/products/PRODUCT_ID/activate \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

**Products are never deleted.** There is no delete endpoint, because shop inventory and
past orders point at products. Deactivating hides a product from the catalog and keeps all
history. A product can be reactivated only while its category is active.

Super Admins see everything, including inactive items, through the admin list routes:

```bash
curl "http://localhost:5000/api/admin/products?isActive=false" \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"
```

### Search, filtering and pagination

`GET /api/products` (and `GET /api/admin/products`) accept these optional query parameters:

| Parameter    | Default | Description                                              |
| ------------ | ------- | -------------------------------------------------------- |
| `search`     | none    | Matches product name or brand, ignoring upper/lower case |
| `categoryId` | all     | Only products in this category                           |
| `page`       | `1`     | Page number                                              |
| `limit`      | `20`    | Products per page, at most 100                           |
| `sortBy`     | `name`  | `name` or `createdAt`                                    |
| `sortOrder`  | `asc`   | `asc` or `desc`                                          |
| `isActive`   | all     | Admin route only: `true` or `false`                      |

```bash
# Everything, first page
curl http://localhost:5000/api/products

# Search by name or brand
curl "http://localhost:5000/api/products?search=urea"

# One category, 10 per page, second page
curl "http://localhost:5000/api/products?categoryId=CATEGORY_ID&page=2&limit=10"

# Newest first
curl "http://localhost:5000/api/products?sortBy=createdAt&sortOrder=desc"

# Combined
curl "http://localhost:5000/api/products?search=iffco&categoryId=CATEGORY_ID&sortBy=name&sortOrder=asc&page=1&limit=10"
```

Response:

```json
{
  "success": true,
  "message": "Products fetched successfully",
  "data": {
    "products": [{ "id": "...", "name": "Urea", "brand": "IFFCO", "...": "..." }],
    "pagination": { "page": 1, "limit": 10, "total": 3, "totalPages": 1 }
  }
}
```

`total` is the number of products matching the filters, across all pages. Invalid query
values (for example `limit=0` or `sortBy=price`) return `400` with the list of problems.

How it works: one request runs two queries together, a `COUNT` for the total and one page
of rows (`LIMIT`/`OFFSET`). Results are sorted by the chosen field and then by `id`, so
products with the same name keep a stable order between pages. The category filter and both
sort fields are indexed.

### Database changes in this step

Migration `20261230140000_catalog_image_and_category_status` adds:

- `products.imageUrl`: the optional photo link.
- `categories.isActive`: needed to tell active categories from hidden ones.
- Indexes on `products.name` and `products.createdAt` for sorting.

No models or relationships were replaced. Apply it with `npm run db:migrate` (development)
or `npm run db:deploy` (production).

## Inventory

### Overview

The catalog says which fertilizers exist. Inventory says **which shop sells which of them,
at what price, and how many it has**. One inventory item links one shop to one catalog
product:

```text
Shop "Ravi Agro"        ──┐
                          ├── Inventory: price 270.50, stock 100 ──► Product "Urea, IFFCO, 45 kg bag"
Shop "Sita Farm Store"  ──┤
                          └── Inventory: price 255.00, stock 40  ──► the same Product
```

- Each shop sets its own price, stock and low-stock threshold for a product.
- A shop can list each product only once (`shopId` + `productId` is unique in the database).
- Shop owners cannot change the product itself (name, brand, unit and so on). That belongs
  to the central catalog.

### Available stock

Three numbers describe an item's stock:

| Field               | Meaning                                    | Who sets it     |
| ------------------- | ------------------------------------------ | --------------- |
| `stockQuantity`     | Units physically in the shop               | The shop owner  |
| `reservedQuantity`  | Units promised to orders still in progress | Only the server |
| `availableQuantity` | What a farmer can still buy                | Calculated      |

```text
availableQuantity = stockQuantity - reservedQuantity
```

- `availableQuantity` is never stored and never accepted from a client. It is calculated
  every time.
- It can never be negative: stock cannot be set below the reserved quantity (`409`), and
  the database has `CHECK` constraints that refuse negative stock and
  `reservedQuantity > stockQuantity` no matter what the code does.
- `reservedQuantity` starts at 0 and cannot be set through the API. Only orders change it:
  see [Inventory stock handling](#inventory-stock-handling).

### When is a listing on sale?

A farmer can buy a listing only when **all four** of these are true:

1. `isAvailable` is `true` (the owner's on/off switch).
2. `availableQuantity` is greater than 0.
3. The shop is `APPROVED` and its owner's account is active.
4. The product and its category are active in the catalog.

The `isAvailable` flag alone is never enough. Manager responses include `isPurchasable`,
which is the result of this whole rule, so an owner can see at a glance whether farmers can
buy the item. Suspending a shop or deactivating a product hides the affected listings
immediately, without touching any inventory rows.

### Low-stock management

Each item has a `lowStockThreshold` (default 10). An item is low on stock when:

```text
availableQuantity <= lowStockThreshold
```

Manager responses include `isLowStock`, and `GET /api/inventory/shop/:shopId/low-stock`
returns just those items, emptiest first.

### Authorization rules

- **Browsing is public**: `GET /api/inventory` needs no token and returns only listings
  that are on sale.
- **Adding** is for `SHOP_OWNER`s, to shops they own, and only while the shop is `APPROVED`.
- **Viewing, updating and removing** are for the shop's owner and for Super Admins. An owner
  can update only while the shop is `APPROVED`; a Super Admin can correct inventory in any
  status.
- **Ownership is checked on the server for every request.** The `shopId` in a request is
  never trusted: the service looks the shop up and compares its owner with the logged-in
  user. Someone else's shop or item returns `404`, the same as one that does not exist.
- **The public never sees** `stockQuantity`, `reservedQuantity`, `lowStockThreshold` or any
  owner details. Only `availableQuantity` and the shop's name and location are shown.

### Add a product to a shop

`POST /api/inventory`

| Field               | Rules                                                                |
| ------------------- | -------------------------------------------------------------------- |
| `shopId`            | One of your shops; it must be `APPROVED`                             |
| `productId`         | An active catalog product                                            |
| `price`             | Greater than 0, at most 2 decimal places, e.g. `270.5` or `"270.50"` |
| `stockQuantity`     | Whole number, 0 or more                                              |
| `lowStockThreshold` | Optional whole number, 0 or more (default 10)                        |

`reservedQuantity`, `isAvailable` and `availableQuantity` are ignored if sent.

```bash
curl -X POST http://localhost:5000/api/inventory \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"shopId":"SHOP_ID","productId":"PRODUCT_ID","price":270.5,"stockQuantity":100,"lowStockThreshold":10}'
```

Response `201`:

```json
{
  "success": true,
  "message": "Inventory created successfully",
  "data": {
    "inventory": {
      "id": "8324c15e-81f1-4961-90c8-affe1f476fef",
      "shopId": "425dd178-e3aa-4f11-a60f-cd8b60f42236",
      "productId": "da3980c1-d000-4c23-a98a-5f752d32e84d",
      "price": "270.50",
      "stockQuantity": 100,
      "reservedQuantity": 0,
      "availableQuantity": 100,
      "lowStockThreshold": 10,
      "isLowStock": false,
      "isAvailable": true,
      "isPurchasable": true,
      "createdAt": "2026-12-30T11:40:00.000Z",
      "updatedAt": "2026-12-30T11:40:00.000Z",
      "product": {
        "id": "da3980c1-d000-4c23-a98a-5f752d32e84d",
        "name": "Urea",
        "brand": "IFFCO",
        "description": null,
        "composition": "46% N",
        "unit": "45 kg bag",
        "imageUrl": null,
        "isActive": true,
        "category": { "id": "43dc7d69-...", "name": "Nitrogen", "isActive": true }
      },
      "shop": {
        "id": "425dd178-e3aa-4f11-a60f-cd8b60f42236",
        "shopName": "Ravi Agro",
        "status": "APPROVED",
        "city": "Hyderabad",
        "state": "Telangana"
      }
    }
  }
}
```

Prices are returned as text with two decimals (`"270.50"`), which avoids floating-point
rounding.

Errors: `404` the shop is not yours, `409` the shop is not `APPROVED`, `400` the product
does not exist or is inactive, `409` the shop already lists this product.

### Manage a shop's inventory

List a shop's inventory. Every query parameter is optional:

| Parameter       | Description                                                         |
| --------------- | ------------------------------------------------------------------- |
| `page`, `limit` | Pagination (defaults 1 and 20, limit at most 100)                   |
| `search`        | Matches product name or brand                                       |
| `categoryId`    | Only products in this category                                      |
| `available`     | `true` for items farmers can buy now, `false` for items they cannot |

```bash
curl "http://localhost:5000/api/inventory/shop/SHOP_ID?search=urea&available=true" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# Items running low
curl http://localhost:5000/api/inventory/shop/SHOP_ID/low-stock \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# One item
curl http://localhost:5000/api/inventory/INVENTORY_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

Lists return `{ "inventory": [...], "pagination": {...} }`, with each item in the shape
shown above.

Update an item. Send only what changes; `price`, `stockQuantity`, `lowStockThreshold` and
`isAvailable` are accepted:

```bash
curl -X PATCH http://localhost:5000/api/inventory/INVENTORY_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"stockQuantity":150,"price":"275.00"}'

# Take a listing off sale without removing it
curl -X PATCH http://localhost:5000/api/inventory/INVENTORY_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"isAvailable":false}'
```

Setting stock below what is reserved is refused:

```json
{
  "success": false,
  "message": "Stock cannot be set below 30, because 30 unit(s) are reserved for orders in progress"
}
```

Remove a listing:

```bash
curl -X DELETE http://localhost:5000/api/inventory/INVENTORY_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

What happens depends on the item's history:

| Situation                                 | Result                                                           |
| ----------------------------------------- | ---------------------------------------------------------------- |
| Units are reserved for orders in progress | `409`, nothing changes                                           |
| The shop has sold this product before     | Kept and switched off (`isAvailable: false`), `"deleted": false` |
| Neither                                   | Deleted, `"deleted": true`                                       |

Past orders are never affected: each order item keeps its own copy of the product name,
unit and price.

### Browse what is on sale (public)

`GET /api/inventory` needs no token. Every query parameter is optional:

| Parameter    | Default     | Description                                  |
| ------------ | ----------- | -------------------------------------------- |
| `search`     | none        | Matches product name or brand, ignoring case |
| `categoryId` | all         | Only products in this category               |
| `city`       | all         | Shops in this city, ignoring case            |
| `shopId`     | all         | Only this shop's listings                    |
| `minPrice`   | none        | Lowest price                                 |
| `maxPrice`   | none        | Highest price                                |
| `page`       | `1`         | Page number                                  |
| `limit`      | `20`        | Listings per page, at most 100               |
| `sortBy`     | `createdAt` | `price` or `createdAt`                       |
| `sortOrder`  | `desc`      | `asc` or `desc`                              |

```bash
# Everything on sale, newest first
curl http://localhost:5000/api/inventory

# Urea in Hyderabad between 250 and 350 rupees
curl "http://localhost:5000/api/inventory?search=urea&city=Hyderabad&minPrice=250&maxPrice=350&page=1&limit=10"

# Cheapest first, in one category
curl "http://localhost:5000/api/inventory?categoryId=CATEGORY_ID&sortBy=price&sortOrder=asc"

# Everything one shop sells
curl "http://localhost:5000/api/inventory?shopId=SHOP_ID"
```

Response:

```json
{
  "success": true,
  "message": "Listings fetched successfully",
  "data": {
    "listings": [
      {
        "id": "8324c15e-81f1-4961-90c8-affe1f476fef",
        "price": "270.50",
        "availableQuantity": 100,
        "product": {
          "id": "da3980c1-d000-4c23-a98a-5f752d32e84d",
          "name": "Urea",
          "brand": "IFFCO",
          "description": null,
          "composition": "46% N",
          "unit": "45 kg bag",
          "imageUrl": null,
          "category": { "id": "43dc7d69-...", "name": "Nitrogen" }
        },
        "shop": {
          "id": "425dd178-e3aa-4f11-a60f-cd8b60f42236",
          "shopName": "Ravi Agro",
          "address": "12 Market Road",
          "city": "Hyderabad",
          "state": "Telangana",
          "pincode": "500001"
        },
        "createdAt": "2026-12-30T11:40:00.000Z"
      }
    ],
    "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
  }
}
```

### Database changes in this step

The `Inventory` model from Step 2 already had everything needed, including the unique
`(shopId, productId)` constraint, a `Decimal` price and integer quantities. Migration
`20261230160000_inventory_listing_indexes` only adds two indexes for the public listing
page: `(isAvailable, price)` and `createdAt`. Apply it with `npm run db:migrate`
(development) or `npm run db:deploy` (production).

## Cart

### Overview

A farmer collects what they want to buy in a cart before ordering. Only users with the
`FARMER` role have a cart; Shop Owners and Super Admins get `403` on every cart route.

- **One cart per farmer.** It is created automatically the first time they add something.
  There is no cart ID in any URL: the cart is always the logged-in farmer's own, taken from
  the login token.
- **A cart line points at an inventory item**, which is one product at one shop. It does
  not point at a product.
- **A cart stores only two things per line:** which inventory item, and how many. It stores
  no prices and reserves no stock.

### Workflow

1. The farmer browses `GET /api/inventory` and picks a listing (`id`).
2. `POST /api/cart/items` with that `inventoryId` and a `quantity`.
3. `GET /api/cart` shows every line with today's price, a subtotal, and the cart total.
4. `PATCH` changes a quantity, `DELETE` removes a line or empties the cart.
5. Checkout checks prices and stock once more before creating an order. See [Orders](#orders).

### Multi-shop carts

One cart can hold items from any number of shops:

```text
Cart of Ravi
├── Urea    from Shop A   x 5   @ 270.50
├── Urea    from Shop B   x 4   @ 255.00   <- same product, different shop: a separate line
├── DAP     from Shop B   x 2   @ 1350.25
└── Potash  from Shop C   x 1   @ 900.00
```

Because a line points at an inventory item, the shop is always known, and the same catalog
product from two shops is two lines with two prices. Each line in the response carries its
own `shop`, and `shopCount` says how many shops the cart spans.

### Quantity rules

- Quantity must be a whole number from 1 to 10,000.
- **Adding** a listing that is already in the cart **adds to** its quantity (2 in the cart
  plus 3 requested gives 5). A second line is never created; the database enforces this
  with a unique `(cartId, inventoryId)` constraint.
- **Updating** a line **replaces** its quantity with the number sent.
- The resulting quantity can never exceed the available stock. If it would, the request is
  refused with `409` and the message says how many are available.

### Price and stock rules

- **Prices are never accepted from the client** and never stored in the cart. `unitPrice`
  is the shop's price at the moment the cart is read. If a shop changes its price, the cart
  shows the new price next time.
- **A cart is not a reservation.** Adding to a cart does not change `reservedQuantity`, so
  the same last bag can be in several farmers' carts. Stock is committed only when an order
  is placed.
- **Every read re-checks every line** against the live inventory, using the same rule that
  decides what is on sale (see [When is a listing on sale?](#when-is-a-listing-on-sale)).
  Each line gets a `status`:

| `status`             | Meaning                                            | `issue`                                                        |
| -------------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| `AVAILABLE`          | Can be bought in this quantity                     | `null`                                                         |
| `INSUFFICIENT_STOCK` | On sale, but fewer are left than the cart asks for | `Only 3 available, but your cart has 8`                        |
| `UNAVAILABLE`        | Cannot be bought right now                         | Out of stock, off sale, product withdrawn, or shop not selling |

- **Quantities are never changed silently.** If stock drops below what is in the cart, the
  line keeps its quantity and is flagged; the farmer decides what to do. `hasIssues` is
  `true` when any line is not `AVAILABLE`.
- An `UNAVAILABLE` line cannot be updated, only removed. Adding an unavailable listing is
  refused with `409`.
- If a shop deletes a listing, it disappears from all carts.
- `totalAmount` adds up every line at today's prices, including lines that currently have
  an issue. `orderableAmount` adds up only the `AVAILABLE` lines; the two are equal when
  `hasIssues` is `false`. Both are estimates, not a final order price.

### Get my cart

```bash
curl http://localhost:5000/api/cart -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

```json
{
  "success": true,
  "message": "Cart retrieved successfully",
  "data": {
    "items": [
      {
        "id": "b2f7c1de-1111-4a6e-9a51-0c9b1c8d2e10",
        "inventoryId": "8cf929df-ed49-4636-a7b5-8b5f4c8661d6",
        "productName": "Urea",
        "shopName": "Shop A",
        "quantity": 5,
        "unitPrice": "270.50",
        "subtotal": "1352.50",
        "availableQuantity": 10,
        "status": "AVAILABLE",
        "issue": null,
        "product": {
          "id": "da3980c1-d000-4c23-a98a-5f752d32e84d",
          "name": "Urea",
          "brand": "IFFCO",
          "unit": "45 kg bag",
          "imageUrl": null,
          "category": { "id": "43dc7d69-...", "name": "Nitrogen" }
        },
        "shop": {
          "id": "425dd178-e3aa-4f11-a60f-cd8b60f42236",
          "shopName": "Shop A",
          "city": "Hyderabad",
          "state": "Telangana"
        },
        "addedAt": "2026-12-30T11:50:00.000Z"
      }
    ],
    "itemCount": 1,
    "totalItems": 5,
    "shopCount": 1,
    "totalAmount": "1352.50",
    "orderableAmount": "1352.50",
    "hasIssues": false
  }
}
```

- `id` is the cart line's ID; use it as `:itemId` when updating or removing.
- `itemCount` is the number of lines; `totalItems` is the number of units across them.
- A farmer who has never added anything gets the same shape with an empty `items` array
  and `"totalAmount": "0.00"`.

Every cart endpoint returns this same cart object in `data`, already recalculated, so a
client can redraw the cart after any action.

### Add an item

`POST /api/cart/items` accepts only `inventoryId` and `quantity`. Anything else, such as
`price`, `productId`, `shopId` or a user ID, is ignored.

```bash
curl -X POST http://localhost:5000/api/cart/items \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"inventoryId":"INVENTORY_ID","quantity":2}'
```

- `201` with `"Item added to cart successfully"` when a new line is created.
- `200` with `"Item is already in your cart, so its quantity was increased"` when the
  listing was already there.

Errors:

| Status | When                                                                                    |
| ------ | --------------------------------------------------------------------------------------- |
| `400`  | Invalid `inventoryId` or `quantity`                                                     |
| `404`  | The inventory item does not exist                                                       |
| `409`  | The item cannot be bought (shop not selling, product withdrawn, off sale, out of stock) |
| `409`  | Not enough stock for the resulting quantity                                             |

```json
{
  "success": false,
  "message": "Only 10 available. You already have 5 in your cart, so you can add at most 5 more."
}
```

### Update, remove, clear

```bash
# Set a line's quantity to 3
curl -X PATCH http://localhost:5000/api/cart/items/ITEM_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"quantity":3}'

# Remove one line
curl -X DELETE http://localhost:5000/api/cart/items/ITEM_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# Empty the cart
curl -X DELETE http://localhost:5000/api/cart \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

A line that is not in your cart returns `404 Cart item not found`, whether it belongs to
another farmer or does not exist. Clearing removes only your own lines.

### Database

No schema change was needed. The `Cart` and `CartItem` models from Step 2 already provide
one cart per user (`userId` is unique), one line per listing per cart
(`(cartId, inventoryId)` is unique), a `CHECK` that quantity is at least 1, and cascading
deletes from cart and inventory to cart lines.

## Orders

### Architecture

A farmer can buy from several shops in one checkout. One checkout creates three levels of
records:

```text
Order                    one checkout: order number, total, delivery address
├── ShopOrder (Shop A)   the part Shop A must fulfil: its subtotal and its own status
│   ├── OrderItem        Fertilizer A x 2
│   └── OrderItem        Fertilizer C x 3
└── ShopOrder (Shop B)   the part Shop B must fulfil
    └── OrderItem        Fertilizer B x 1
```

So a cart with three items from two shops becomes **1 Order, 2 ShopOrders, 3 OrderItems**.

- **Each shop works independently.** A shop sees and updates only its own ShopOrder. It
  never sees the other shops' items or the order's overall total.
- **Orders are snapshots.** Every OrderItem stores its own copy of the product name, brand,
  unit and unit price, and every ShopOrder stores the shop's name, city and state. Changing
  the catalog, a price or a shop later does not change any existing order.
- **Order history is never deleted.** There is no delete endpoint; cancelling changes a
  status. Shops and products that appear in orders cannot be deleted from the database.
- **Order numbers** look like `AGM-20261230-7K3QXD` and are unique.

### Checkout

`POST /api/orders/checkout` (FARMER only)

The request says only where to deliver. What is bought comes from the cart, and every
price and total is calculated on the server. Items, prices, totals, shop IDs or product
names in the request are ignored.

| Field             | Rules                                                           |
| ----------------- | --------------------------------------------------------------- |
| `deliveryAddress` | Required, 5 to 255 characters                                   |
| `deliveryCity`    | Required                                                        |
| `deliveryState`   | Required                                                        |
| `deliveryPincode` | Required, 6-digit PIN code                                      |
| `deliveryName`    | Optional; defaults to the name on your account                  |
| `deliveryPhone`   | Optional 10-digit mobile; defaults to the phone on your account |

```bash
curl -X POST http://localhost:5000/api/orders/checkout \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "deliveryAddress": "Plot 5, Green Farm",
    "deliveryCity": "Warangal",
    "deliveryState": "Telangana",
    "deliveryPincode": "506001"
  }'
```

Response `201`:

```json
{
  "success": true,
  "message": "Order placed successfully",
  "data": {
    "order": {
      "id": "0d3f6c1e-7a52-4c0e-9d0b-2f3a1b6c9e11",
      "orderNumber": "AGM-20261230-7K3QXD",
      "status": "PENDING",
      "totalAmount": "4591.25",
      "delivery": {
        "name": "Ravi Kumar",
        "phone": "9876543212",
        "address": "Plot 5, Green Farm",
        "city": "Warangal",
        "state": "Telangana",
        "pincode": "506001"
      },
      "createdAt": "2026-12-30T12:00:00.000Z",
      "updatedAt": "2026-12-30T12:00:00.000Z",
      "shopOrders": [
        {
          "id": "5b8e2f0a-1c4d-4e6f-8a9b-0c1d2e3f4a5b",
          "status": "PLACED",
          "subtotal": "3241.00",
          "shop": {
            "id": "425dd178-...",
            "shopName": "Shop A",
            "city": "Hyderabad",
            "state": "Telangana"
          },
          "cancellationReason": null,
          "cancelledAt": null,
          "createdAt": "2026-12-30T12:00:00.000Z",
          "updatedAt": "2026-12-30T12:00:00.000Z",
          "items": [
            {
              "id": "9a1b2c3d-...",
              "productId": "da3980c1-...",
              "productName": "Potash",
              "productBrand": "IPL",
              "unit": "50 kg bag",
              "quantity": 3,
              "unitPrice": "900.00",
              "subtotal": "2700.00"
            },
            {
              "id": "7e6d5c4b-...",
              "productId": "c2fa5346-...",
              "productName": "Urea",
              "productBrand": "IFFCO",
              "unit": "45 kg bag",
              "quantity": 2,
              "unitPrice": "270.50",
              "subtotal": "541.00"
            }
          ]
        },
        {
          "id": "3c2b1a09-...",
          "status": "PLACED",
          "subtotal": "1350.25",
          "shop": {
            "id": "106ceb37-...",
            "shopName": "Shop B",
            "city": "Pune",
            "state": "Telangana"
          },
          "cancellationReason": null,
          "cancelledAt": null,
          "createdAt": "2026-12-30T12:00:00.000Z",
          "updatedAt": "2026-12-30T12:00:00.000Z",
          "items": [
            {
              "id": "1f2e3d4c-...",
              "productId": "d98bfae3-...",
              "productName": "DAP",
              "productBrand": "IFFCO",
              "unit": "50 kg bag",
              "quantity": 1,
              "unitPrice": "1350.25",
              "subtotal": "1350.25"
            }
          ]
        }
      ]
    }
  }
}
```

What the server does, all inside **one database transaction**:

1. Locks the farmer's cart, so a double click cannot create two orders.
2. Reads the cart together with the current state of every listing, product, category and
   shop.
3. Checks every line with the same rule as the cart: shop approved, product and category
   active, listing switched on, enough stock.
4. Reserves the stock for each line with an atomic update, and takes the latest price from
   that same statement.
5. Groups the lines by shop and calculates subtotals and the total.
6. Creates the Order, its ShopOrders and their OrderItems.
7. Empties the cart.

If anything fails, the whole transaction is rolled back: no order, no reserved stock, and
the cart is left exactly as it was. There is never a partial order.

Errors:

| Status | When                                                                           |
| ------ | ------------------------------------------------------------------------------ |
| `400`  | The cart is empty, or the delivery details are invalid                         |
| `409`  | One or more lines cannot be ordered; `errors` lists every problem              |
| `409`  | An item was sold to someone else at the same moment; review the cart and retry |

```json
{
  "success": false,
  "message": "Some items in your cart cannot be ordered. Update your cart and try again.",
  "errors": [
    {
      "field": "items.30e86d0c-824b-4122-90f9-c83f4df6f099",
      "message": "Urea (Shop A): Only 2 available, but your cart has 3"
    },
    {
      "field": "items.ee69d03b-ef3e-4b10-85a0-f3763db721c5",
      "message": "DAP (Shop B): The shop has taken this item off sale"
    }
  ]
}
```

The ID after `items.` is the cart line's ID.

### Inventory stock handling

**Stock is reserved at checkout and deducted when the order ships.** This follows the
inventory design from Step 6, where `reservedQuantity` means "units promised to orders
still in progress".

| Event                          | `stockQuantity` | `reservedQuantity` | `availableQuantity` |
| ------------------------------ | --------------- | ------------------ | ------------------- |
| Checkout of `n` units          | unchanged       | `+ n`              | `- n`               |
| Shop marks the order `SHIPPED` | `- n`           | `- n`              | unchanged           |
| Cancelled before shipping      | unchanged       | `- n`              | `+ n`               |

- `stockQuantity` always matches what is physically in the shop: it only goes down when
  goods actually leave.
- From the moment of checkout the units are no longer available to other farmers.
- A shop owner cannot set stock below the reserved amount, and cannot delete a listing
  that has reserved units, so a reservation cannot be lost.

**Preventing overselling.** Each stock movement is one SQL statement that checks and
changes the numbers together, for example for a reservation:

```sql
UPDATE inventory
SET "reservedQuantity" = "reservedQuantity" + 4
WHERE id = '...' AND "isAvailable" = true
  AND "stockQuantity" - "reservedQuantity" >= 4
RETURNING price;
```

If two farmers check out the last 4 units at the same moment, PostgreSQL locks the row for
the first update; the second waits, then sees that nothing is left, matches no row, and
that checkout is refused with `409`. Stock is never updated from a number read earlier, and
the `CHECK` constraints from Step 2 remain as a final guard against negative stock.
The code is in `src/modules/inventory/inventory.stock.ts`.

### Farmer order endpoints

```bash
# My orders, newest first. Optional: page, limit, status
curl "http://localhost:5000/api/orders?status=PENDING&page=1&limit=10" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# One order
curl http://localhost:5000/api/orders/ORDER_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

The list returns `{ "orders": [...], "pagination": {...} }`; each order has the shape shown
under [Checkout](#checkout). `status` filters on the order's overall status. You can only
see orders you placed: someone else's order returns `404 Order not found`.

A farmer who later becomes a `SHOP_OWNER` can still view and cancel the orders they placed
earlier, but only farmers can check out.

### Shop owner order endpoints

A shop owner works with **shop orders**: the part of each order that belongs to one of
their shops.

```bash
# All shop orders of my shops, newest first. Optional: shopId, status, page, limit
curl "http://localhost:5000/api/shop-orders?shopId=SHOP_ID&status=PLACED" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# One shop order
curl http://localhost:5000/api/shop-orders/SHOP_ORDER_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"

# Move it to the next status
curl -X PATCH http://localhost:5000/api/shop-orders/SHOP_ORDER_ID/status \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"CONFIRMED"}'

# Cancel (a reason is required)
curl -X PATCH http://localhost:5000/api/shop-orders/SHOP_ORDER_ID/status \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"CANCELLED","reason":"Stock damaged in storage"}'
```

A shop order looks like this:

```json
{
  "success": true,
  "message": "Order status changed to CONFIRMED",
  "data": {
    "shopOrder": {
      "id": "5b8e2f0a-1c4d-4e6f-8a9b-0c1d2e3f4a5b",
      "orderId": "0d3f6c1e-7a52-4c0e-9d0b-2f3a1b6c9e11",
      "orderNumber": "AGM-20261230-7K3QXD",
      "status": "CONFIRMED",
      "allowedNextStatuses": ["PROCESSING", "CANCELLED"],
      "subtotal": "3241.00",
      "shop": { "id": "425dd178-...", "shopName": "Shop A" },
      "delivery": {
        "name": "Ravi Kumar",
        "phone": "9876543212",
        "address": "Plot 5, Green Farm",
        "city": "Warangal",
        "state": "Telangana",
        "pincode": "506001"
      },
      "cancellationReason": null,
      "cancelledAt": null,
      "placedAt": "2026-12-30T12:00:00.000Z",
      "updatedAt": "2026-12-30T12:05:00.000Z",
      "items": [
        {
          "id": "9a1b2c3d-...",
          "productId": "da3980c1-...",
          "productName": "Potash",
          "productBrand": "IPL",
          "unit": "50 kg bag",
          "quantity": 3,
          "unitPrice": "900.00",
          "subtotal": "2700.00"
        }
      ]
    }
  }
}
```

`allowedNextStatuses` tells a client which buttons to show. Ownership is checked in the
service on every request: a shop order of someone else's shop returns
`404 Shop order not found`, and filtering the list by a shop you do not own returns an
empty list. Owners can keep fulfilling existing orders even if their shop is later
suspended, so farmers still receive what they paid for.

### Status transitions

A shop order moves one step at a time:

```text
PLACED ─► CONFIRMED ─► PROCESSING ─► READY_FOR_DISPATCH ─► SHIPPED ─► DELIVERED
   │           │            │                 │
   └───────────┴────────────┴─────────────────┴──► CANCELLED
```

| From                 | Allowed next                      | Stock effect of the move                |
| -------------------- | --------------------------------- | --------------------------------------- |
| `PLACED`             | `CONFIRMED`, `CANCELLED`          |                                         |
| `CONFIRMED`          | `PROCESSING`, `CANCELLED`         |                                         |
| `PROCESSING`         | `READY_FOR_DISPATCH`, `CANCELLED` |                                         |
| `READY_FOR_DISPATCH` | `SHIPPED`, `CANCELLED`            | `SHIPPED` deducts the stock             |
| `SHIPPED`            | `DELIVERED`                       |                                         |
| `DELIVERED`          | none (final)                      |                                         |
| `CANCELLED`          | none (final)                      | Entering it releases the reserved stock |

Since Step 9 a shop can only move an order forward once it is **paid**; an unpaid order can
only be cancelled. `allowedNextStatuses` on a shop order already takes this into account.
See [Order and payment states](#order-and-payment-states).

Steps cannot be skipped or reversed, and a shipped order cannot be cancelled. Anything
else returns `409`:

```json
{
  "success": false,
  "message": "An order cannot go from PLACED to SHIPPED. Allowed next: CONFIRMED, CANCELLED."
}
```

**The parent order's status is never set directly.** It is recalculated from its shop
orders, in the same transaction as every shop order change:

| Shop orders                                             | Order status          |
| ------------------------------------------------------- | --------------------- |
| All cancelled                                           | `CANCELLED`           |
| All `DELIVERED`, none cancelled                         | `DELIVERED`           |
| Some cancelled, **all the others** `DELIVERED`          | `PARTIALLY_COMPLETED` |
| The ones not cancelled are all `SHIPPED` or `DELIVERED` | `SHIPPED`             |
| The ones not cancelled are all `PLACED`                 | `PENDING`             |
| The ones not cancelled are all `CONFIRMED`              | `CONFIRMED`           |
| Anything else (in progress, or at different stages)     | `PROCESSING`          |

- An order is `DELIVERED` only if the farmer received **everything**. Shop A `DELIVERED` and
  Shop B `CANCELLED` gives `PARTIALLY_COMPLETED`, whichever happened first.
- `PARTIALLY_COMPLETED` is a final status, like `DELIVERED` and `CANCELLED`.
- While an order is still in progress, its status describes the parts that are still coming
  (Shop A `SHIPPED`, Shop B `CANCELLED` gives `SHIPPED`). So that a cancelled part is not
  missed, every order in the API carries `cancelledShopOrders`, the number of cancelled
  parts; `0` means nothing was cancelled. The details are in `shopOrders`.
- The shop order statuses and their transitions are unchanged.

The name `PARTIALLY_COMPLETED` was chosen over `PARTIALLY_CANCELLED` because the status only
applies once the order is finished; "partially cancelled" would also describe orders that
are still on their way, which keep their progress status.

### Cancellation policy

`PATCH /api/orders/:orderId/cancel` (the user who placed the order). The body is optional
and may contain a `reason`.

```bash
curl -X PATCH http://localhost:5000/api/orders/ORDER_ID/cancel \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason":"Ordered by mistake"}'
```

**Policy: cancelling an order cancels every shop order that has not shipped yet.**

- Shop orders in `PLACED`, `CONFIRMED`, `PROCESSING` or `READY_FOR_DISPATCH` are cancelled,
  and their reserved stock is released back to the shop.
- Shop orders that are `SHIPPED` or `DELIVERED` are **not touched**. They are reported in
  `notCancelled`, and the message says so, so nothing is cancelled or kept silently.
- If nothing can be cancelled, the request fails with `409`: either
  `This order has already been cancelled`, or
  `This order can no longer be cancelled because it has already been shipped or delivered`.

Response when one shop had already shipped:

```json
{
  "success": true,
  "message": "The parts of your order that had not shipped were cancelled. The parts already shipped or delivered were not.",
  "data": {
    "order": { "status": "SHIPPED", "...": "..." },
    "cancelledShopOrderIds": ["3c2b1a09-..."],
    "notCancelled": [{ "shopOrderId": "5b8e2f0a-...", "shopName": "Shop A", "status": "SHIPPED" }]
  }
}
```

When everything was cancelled, the message is `Order cancelled successfully`, the order's
status is `CANCELLED`, and `notCancelled` is empty.

**Stock is restored exactly once.** Cancelling a shop order is an update that only matches
while the shop order is still in the status that was read. If two cancellations arrive
together, or the farmer cancels at the moment the shop ships, only one of them matches; the
other gets `409` and changes nothing. The status change and the stock release are in the
same transaction, so one cannot happen without the other. A shop cancelling through
`PATCH /api/shop-orders/:shopOrderId/status` uses the same code.

**Money.** What a cancellation means for money depends only on whether the order was paid:

| The order is… | Cancelling a part…                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `UNPAID`      | releases its stock. Nothing was paid, nothing is refunded. The amount due shrinks.                |
| `PAID`        | releases its stock **and refunds the value of that part automatically**, to the original payment. |

The same rule applies whoever cancels (farmer or shop). When the farmer cancels a paid
order, the response carries the refund under `refund` (`null` for an unpaid order):

```json
"refund": { "refundReference": "RFD-20261230-7K3QXD9A", "amount": "1620.75", "status": "PROCESSED", "...": "..." }
```

See [Refunds](#refunds) for how the refund is made safe.

No stock is restored and nothing is refunded for shipped or delivered goods; returns are
not implemented.

### Database changes in this step

Migration `20261230180000_shop_orders`:

- Adds the `shop_orders` table and the `ShopOrderStatus` enum.
- `order_items` now belongs to a shop order (`shopOrderId`) instead of directly to an
  order, gains `productBrand` and an optional `inventoryId`, and loses `orderId`, `shopId`
  and its own `status`.
- `orders` is unchanged. The order's `status` keeps the existing `OrderStatus` enum.

The migration expects `order_items` to be empty, which is true for any database that has
not had checkout before. Apply it with `npm run db:migrate` (development) or
`npm run db:deploy` (production).

**Later change (hardening):** migration `20261230230000_order_partial_completion`

- Adds the value `PARTIALLY_COMPLETED` to the `OrderStatus` enum. Existing rows are not
  touched and no table is rewritten. An enum value cannot be removed again without
  recreating the type, so treat this as one-way.
- Changes the foreign keys `shop_orders.orderId` and `order_items.shopOrderId` from
  `ON DELETE CASCADE` to `ON DELETE RESTRICT`. Deleting an order used to delete its shop
  orders and items silently; now the database refuses. The application never deletes orders.
- No data is changed. On a database that already has orders from before this change, an
  order that is finished with a cancelled part still reads `DELIVERED` until one of its parts
  changes again. To correct such rows once, run this **after** the migration (it cannot be
  part of it: PostgreSQL does not allow a new enum value to be used in the transaction that
  adds it):

  ```sql
  UPDATE "orders" o SET "status" = 'PARTIALLY_COMPLETED'
  WHERE o."status" = 'DELIVERED'
    AND EXISTS (SELECT 1 FROM "shop_orders" s WHERE s."orderId" = o."id" AND s."status" = 'CANCELLED');
  ```

  On a new database there is nothing to correct.

## Payments

### Architecture

Farmers pay online through **Razorpay**. One payment covers the **whole order** (all its
shops), because the farmer checks out once.

```text
Order ──< Payment ──< Refund          payment_webhook_events (handled webhook IDs)
```

Three different statuses are involved. They are deliberately kept apart:

| Status                  | Answers                         | Values                                         |
| ----------------------- | ------------------------------- | ---------------------------------------------- |
| `Payment.paymentStatus` | What happened to one _attempt_? | see [Payment statuses](#payment-statuses)      |
| `Order.paymentStatus`   | Is the _order_ paid for?        | `UNPAID`, `PAID`, `EXPIRED`                    |
| `ShopOrder.status`      | Has the _shop_ delivered?       | `PLACED` … `DELIVERED` (see [Orders](#orders)) |

Paying changes only the first two. It never confirms, ships or delivers anything; that is
still the shop's job. A failed payment does not cancel the order either: the farmer can
try again until the payment window closes.

The code is in `src/modules/payments/`:

| File                                                                                                                 | Responsibility                                                           |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `payment.gateway.ts`                                                                                                 | **The only file that knows Razorpay.** SDK calls and signature checks    |
| `payment.service.ts`                                                                                                 | Start a payment, confirm it, payment history                             |
| `payment.reconcile.ts`                                                                                               | The one place where a payment is accepted (used by verify _and_ webhook) |
| `payment.webhook.ts`                                                                                                 | The webhook route: raw body, signature, duplicate detection              |
| `payment.expiry.ts`                                                                                                  | Expires unpaid orders and releases their stock                           |
| `payment.refund.ts`                                                                                                  | Refunds                                                                  |
| `payment.rules.ts`                                                                                                   | Shared helpers (payment row lock, rupees ↔ paise)                        |
| `payment.routes.ts`, `payment.admin.routes.ts`, `payment.controller.ts`, `payment.validation.ts`, `payment.types.ts` | Routing and input checks                                                 |

To use another provider later, implement the `PaymentGateway` interface in
`payment.gateway.ts` a second time. Order and payment logic do not change.

**What is never stored or seen:** card numbers, CVVs, UPI PINs. The farmer types them into
Razorpay's own form, and they go from the browser straight to Razorpay. This server only
stores identifiers, amounts and statuses.

### Razorpay configuration

1. Create an account at <https://razorpay.com> and stay in **Test Mode** while developing.
2. Dashboard → **Account & Settings → API Keys → Generate Test Key**. You get a _Key ID_
   (starts with `rzp_test_`) and a _Key Secret_ (shown once).
3. Put both in `.env` (never in source code, never in Git):

   ```bash
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxx
   RAZORPAY_KEY_SECRET=your_key_secret
   ```

4. Set up the webhook (next section) and add `RAZORPAY_WEBHOOK_SECRET`.
5. Restart the server.

| Variable                       | Secret?                  | Used for                                                     |
| ------------------------------ | ------------------------ | ------------------------------------------------------------ |
| `RAZORPAY_KEY_ID`              | No. Sent to the frontend | Opening Razorpay's checkout form                             |
| `RAZORPAY_KEY_SECRET`          | **Yes. Server only**     | Calling Razorpay's API; checking the checkout signature      |
| `RAZORPAY_WEBHOOK_SECRET`      | **Yes. Server only**     | Checking that a webhook really came from Razorpay            |
| `PAYMENT_WINDOW_MINUTES`       | No                       | How long an order may stay unpaid (default 30)               |
| `PAYMENT_EXPIRY_SWEEP_SECONDS` | No                       | How often overdue orders are expired (default 60, `0` = off) |

Without the two keys the API still starts; the payment endpoints answer `503 Online
payments are not configured on this server`.

The npm package `razorpay` (Razorpay's official Node SDK) is used for API calls.

> **Recommended dashboard setting:** Account & Settings → Payment Capture → **Automatic
> capture**. The server also captures an authorised payment itself when it confirms one, so
> either setting works, but automatic capture means money is collected even if the farmer's
> browser closes early.

### Webhook configuration

A webhook is Razorpay calling _your_ server to say "this payment succeeded". It is the
safety net for the case where the farmer pays and then closes the browser before the
frontend can call `/api/payments/verify`.

1. Dashboard → **Account & Settings → Webhooks → Add New Webhook**.
2. **Webhook URL:** `https://YOUR_DOMAIN/api/payments/webhook`
   Razorpay must be able to reach it from the internet, so `localhost` does not work. For
   local testing, expose your machine with a tunnel (for example `ngrok http 5000`) and use
   the HTTPS address it gives you.
3. **Secret:** invent a long random string and type it in. Put the same value in `.env` as
   `RAZORPAY_WEBHOOK_SECRET`. This is _not_ the API key secret.

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

4. **Active Events:** tick exactly these:

   | Event                | What the server does                                             |
   | -------------------- | ---------------------------------------------------------------- |
   | `payment.authorized` | Checks with Razorpay, collects the money, marks the order paid   |
   | `payment.captured`   | Checks with Razorpay, marks the order paid                       |
   | `order.paid`         | Same check (whichever of the three arrives first does the work)  |
   | `payment.failed`     | Records the failed attempt; the order stays unpaid and retryable |
   | `refund.processed`   | Marks the refund done and adds it to the amount refunded         |
   | `refund.failed`      | Marks the refund failed                                          |

   Any other event is acknowledged and ignored.

5. Save. Test and Live mode have **separate** webhooks and secrets.

How the endpoint protects itself:

- **No login.** Razorpay cannot send a JWT. The signature is the proof instead.
- **Raw body.** Razorpay signs the request body byte for byte (HMAC-SHA256 with the webhook
  secret, sent in `X-Razorpay-Signature`). The route is mounted _before_ `express.json()`
  and reads the untouched bytes with `express.raw()`; see `src/app.ts`. A missing or wrong
  signature gets `400` and nothing in the body is read.
- **Duplicates.** Razorpay may deliver the same event more than once. Each delivery carries
  `X-Razorpay-Event-Id`; handled IDs are saved in `payment_webhook_events` and a repeat is
  answered `200` without doing anything. On top of that the handlers themselves are safe to
  repeat.
- **Retries.** If Razorpay or the database cannot be reached while handling an event, the
  server answers `5xx` and does _not_ save the event ID, so Razorpay delivers it again later.

### Payment flow

```text
 Frontend                         AgroMart API                         Razorpay
    │  POST /orders/checkout          │                                    │
    │────────────────────────────────►│ order created, stock reserved      │
    │  POST /payments/initiate        │                                    │
    │────────────────────────────────►│── create order (amount from DB) ──►│
    │◄─ keyId, gatewayOrderId, amount─│◄──────────── order_xxx ────────────│
    │  open Razorpay checkout form ──────────────────────────────────────►│
    │◄─ razorpay_order_id, razorpay_payment_id, razorpay_signature ────────│
    │  POST /payments/verify          │                                    │
    │────────────────────────────────►│ 1. check signature                 │
    │                                 │── 2. fetch payment ───────────────►│
    │                                 │ 3. compare order, amount, currency │
    │◄──────── order is PAID ─────────│ 4. mark payment + order (1 txn)    │
    │                                 │◄──── webhook payment.captured ─────│
    │                                 │ same check; already done → no-op   │
```

### Start a payment

`POST /api/payments/initiate` (FARMER). Send only the order ID. The amount is always worked
out on the server from the stored order: the subtotals of its shop orders that are **not
cancelled**. An `amount` in the request is ignored. (If a shop cancelled its part before
the farmer paid, that part is therefore not charged, and the amount is less than the
order's `totalAmount`.)

```bash
curl -X POST http://localhost:5000/api/payments/initiate \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"orderId":"ORDER_ID"}'
```

```json
{
  "success": true,
  "message": "Payment started. Complete it in the payment window.",
  "data": {
    "payment": {
      "id": "3982ceb9-…",
      "orderId": "e0481dcd-…",
      "paymentReference": "PAY-20261230-BQXBUV4A",
      "status": "CREATED",
      "amount": "1891.25",
      "currency": "INR",
      "amountRefunded": "0.00",
      "paymentMethod": "ONLINE",
      "method": null,
      "failureReason": null,
      "createdAt": "2026-12-30T12:33:52.426Z",
      "paidAt": null,
      "refunds": []
    },
    "checkout": {
      "keyId": "rzp_test_xxxxxxxxxxxxxx",
      "gatewayOrderId": "order_Ab12Cd34Ef56Gh",
      "amount": 189125,
      "currency": "INR",
      "orderNumber": "AGM-20261230-7EDDA3",
      "expiresAt": "2026-12-30T13:03:52.000Z"
    }
  }
}
```

`checkout.amount` is in **paise** (189125 = ₹1891.25), which is what Razorpay expects.
The frontend passes the `checkout` values to Razorpay's form:

```js
new Razorpay({
  key: checkout.keyId,
  order_id: checkout.gatewayOrderId,
  amount: checkout.amount,
  currency: checkout.currency,
  handler: (response) => {
    // POST response.razorpay_order_id, razorpay_payment_id and razorpay_signature
    // to /api/payments/verify
  },
}).open();
```

| Situation                                   | Response                                                   |
| ------------------------------------------- | ---------------------------------------------------------- |
| First call                                  | `201`, a new attempt                                       |
| Called again while an attempt is unfinished | `200`, the **same** attempt and gateway order              |
| Previous attempt failed                     | `201`, a new attempt (the failed one stays in the history) |
| Order already paid                          | `409`                                                      |
| Order cancelled                             | `409`                                                      |
| Payment window closed                       | `409`; the order is expired on the spot                    |
| Someone else's order, or no such order      | `404`                                                      |
| Razorpay unreachable                        | `502`                                                      |

The order row is locked while this runs, so two simultaneous calls cannot create two
gateway orders.

### Confirm a payment

`POST /api/payments/verify` (FARMER). Send the three values Razorpay's form returned,
unchanged:

```bash
curl -X POST http://localhost:5000/api/payments/verify \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "razorpay_order_id": "order_Ab12Cd34Ef56Gh",
    "razorpay_payment_id": "pay_Zz98Yy76Xx54Ww",
    "razorpay_signature": "9ef4dffbfd84f1318f6739a3ce19f9d85851857ae648f114332d8401e0949a3d"
  }'
```

What the browser sends is treated as a claim, not as proof. The server:

1. finds its own payment attempt for that gateway order, and checks the order belongs to
   the logged-in farmer (otherwise `404`);
2. checks the signature with the key secret (otherwise `400`);
3. **asks Razorpay's API** for the payment, and checks that it belongs to that gateway
   order and that amount and currency match what we asked for;
4. collects ("captures") the money if Razorpay has only authorised it;
5. in one database transaction, holding a lock on the order, marks the payment `SUCCESS`
   and the order `PAID`.

| Result                                   | Status | `data.payment.status`         | `data.order.paymentStatus` |
| ---------------------------------------- | ------ | ----------------------------- | -------------------------- |
| Paid                                     | `200`  | `SUCCESS`                     | `PAID`                     |
| Same verification sent again             | `200`  | `SUCCESS`                     | `PAID` (nothing changes)   |
| Razorpay has no final answer yet         | `202`  | `PENDING`                     | `UNPAID`                   |
| The payment failed                       | `402`  | `FAILED`                      | `UNPAID` (retry allowed)   |
| Amount or currency does not match        | `409`  | unchanged                     | unchanged                  |
| Payment belongs to another gateway order | `400`  | unchanged                     | unchanged                  |
| Order no longer payable, money not taken | `409`  | `FAILED` / `EXPIRED`          | unchanged                  |
| Order no longer payable, money was taken | `409`  | `REFUND_PENDING` → `REFUNDED` | unchanged                  |

The webhook goes through exactly the same steps 3 to 5, so it does not matter which arrives
first, or whether both do: the second finds the payment already settled and changes nothing.

### Payment history

`GET /api/payments/order/:orderId` (FARMER, or a SHOP_OWNER for orders they placed
themselves). Every attempt for the order, newest first.

```bash
curl http://localhost:5000/api/payments/order/ORDER_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

```json
{
  "success": true,
  "message": "Payment history fetched successfully",
  "data": {
    "order": {
      "id": "e0481dcd-…",
      "orderNumber": "AGM-20261230-7EDDA3",
      "status": "CONFIRMED",
      "paymentStatus": "PAID",
      "totalAmount": "1891.25",
      "paidAt": "2026-12-30T12:33:52.557Z",
      "amountDue": null,
      "paymentDueBy": null
    },
    "payments": [
      {
        "paymentReference": "PAY-20261230-BQXBUV4A",
        "status": "SUCCESS",
        "amount": "1891.25",
        "currency": "INR",
        "amountRefunded": "0.00",
        "paymentMethod": "ONLINE",
        "method": "upi",
        "failureReason": null,
        "createdAt": "2026-12-30T12:33:52.426Z",
        "paidAt": "2026-12-30T12:33:52.557Z",
        "refunds": []
      },
      {
        "paymentReference": "PAY-20261230-K7M8H843",
        "status": "FAILED",
        "amount": "1891.25",
        "failureReason": "Payment was declined by the bank",
        "paidAt": null
      }
    ]
  }
}
```

(Shortened: every payment also has `id` and `orderId`.) Someone else's order returns `404`.
Gateway IDs, signatures and keys are never included. Orders themselves now also show
`payment: { status, paidAt, amountDue, dueBy }`, and shop orders show `paymentStatus`.
`amountDue` is what `initiate` will ask for; it and `dueBy` are `null` once the order is
paid, expired or cancelled.

### Payment statuses

One row in `payments` is one attempt:

| Status               | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `CREATED`            | Gateway order exists; the farmer has not paid yet                  |
| `PENDING`            | Razorpay knows of a payment, but the money is not collected yet    |
| `SUCCESS`            | Money collected                                                    |
| `FAILED`             | The attempt failed. Kept as history; a retry creates a new attempt |
| `EXPIRED`            | Never completed before the order's payment window closed           |
| `REFUND_PENDING`     | A refund has been requested and is not finished                    |
| `PARTIALLY_REFUNDED` | Part of the money has been returned                                |
| `REFUNDED`           | All of the money has been returned                                 |

```text
CREATED ──► PENDING ──► SUCCESS ──► REFUND_PENDING ──► PARTIALLY_REFUNDED ──► REFUNDED
   │           │           ▲               │                                     ▲
   ├───────────┴──► FAILED ┘ (a retry in   └─────────────────────────────────────┘
   │                          the same form can still succeed)
   └──► EXPIRED
```

### Order and payment states

| Event                                  | `Order.paymentStatus` | `Order.status` / shop orders | Stock          |
| -------------------------------------- | --------------------- | ---------------------------- | -------------- |
| Checkout                               | `UNPAID`              | `PENDING` / `PLACED`         | Reserved       |
| Payment attempt fails                  | `UNPAID`              | unchanged                    | Stays reserved |
| Payment verified                       | `PAID`                | unchanged                    | Stays reserved |
| Shop ships (only possible once `PAID`) | `PAID`                | `SHIPPED`                    | Deducted       |
| Farmer or shop cancels before shipping | unchanged             | `CANCELLED`                  | Released       |
| Payment window closes while `UNPAID`   | `EXPIRED`             | `CANCELLED`                  | Released       |

Rules that follow from the code:

- **A paid order cannot be paid again.** `initiate` refuses, and a second captured payment
  is refunded automatically (see below).
- **A cancelled or expired order cannot be paid.** `initiate` refuses.
- **Shops can only work on paid orders.** While an order is `UNPAID`, a shop owner can
  cancel their part but cannot confirm, process or ship it. (_This is a change to Step 8,_
  made so that goods are never shipped for an order that then expires unpaid.)
- **"Paid" and "stock released" exclude each other.** Paying, expiring, cancelling (by the
  farmer or a shop) and every shop status change all start by locking the order row, so no
  two of them can run at the same time for one order; whichever goes second sees what the
  first did. Locks are always taken in the same sequence (order, then shop orders, then
  inventory listings sorted by ID), so two requests cannot block each other for ever.
- **Only what is still wanted is charged.** The amount is the value of the shop orders that
  are not cancelled, checked again under the order lock at the moment the money is
  recorded.

**Late or duplicate payments.** Money can arrive for an order that can no longer accept it:
the order expired or was cancelled a moment earlier, or it was already paid through another
attempt. The system never pretends such an order is paid:

- If Razorpay has only **authorised** the payment, the server does not collect it. The
  attempt is recorded as not collected and the bank releases the hold.
- If the money was already **captured**, the payment is recorded truthfully as collected and
  a **full refund is opened in the same database transaction**, then sent to Razorpay. The
  order stays `EXPIRED`/`CANCELLED` and no stock is touched.

**Paid too much.** A farmer can start a payment, and a shop can then cancel its part before
the money is collected. If the farmer completes that older, larger payment, the order is
marked paid and the difference is refunded automatically in the same way (the refund's
reason says "Part of the order was cancelled before this payment was collected").

### Failure and expiration

- A failed attempt is stored with Razorpay's explanation in `failureReason`. The order
  stays `UNPAID`, its stock stays reserved, and the farmer can call `initiate` again.
- An order may stay unpaid for `PAYMENT_WINDOW_MINUTES` (default 30) after checkout.
  `payment.dueBy` on the order shows the deadline.
- After that it **expires**: every shop order not yet cancelled is cancelled with the
  reason "Payment was not received in time", the reserved stock is released through the
  same function ordinary cancellation uses, `Order.paymentStatus` becomes `EXPIRED`, and
  unfinished attempts become `EXPIRED`.
- Before expiring an order the server asks Razorpay one last time whether a payment for it
  went through. If so the order is marked paid instead. If Razorpay cannot be reached, the
  order is left for the next run.
- Stock is released **exactly once**: the order row is locked first, the order is expired
  only if it is still `UNPAID`, and each shop order is cancelled only if it is still in the
  status that was read.

How expiry is triggered (all three use the same function, `expireUnpaidOrders()`):

| Trigger        | When                                                                        |
| -------------- | --------------------------------------------------------------------------- |
| Built-in timer | Every `PAYMENT_EXPIRY_SWEEP_SECONDS` (default 60) **while the server runs** |
| On demand      | `POST /payments/initiate` on an overdue order expires it immediately        |
| Script         | `npm run payments:expire`, by hand or from cron                             |

The built-in timer is an ordinary in-process timer, not a job queue. If the server is
stopped, nothing expires until it starts again (the first run then handles everything
overdue). If you run several server instances, each has its own timer; that is safe, just
redundant. To schedule it yourself instead, set `PAYMENT_EXPIRY_SWEEP_SECONDS=0` and add a
cron entry:

```text
0-59/5 * * * * cd /path/to/backend && npm run --silent payments:expire
```

### Refunds

A refund returns money from a successful payment. Refunds are recorded in the `refunds`
table; a payment can have several partial ones.

**Refund policy**

| Situation                                                                | What happens                                         |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| An unpaid order (or part of it) is cancelled or expires                  | Nothing to refund; the stock is released             |
| A **paid** part is cancelled before it ships (by the farmer or the shop) | Its value is refunded automatically, in full         |
| A payment arrives for more than the order now costs                      | The difference is refunded automatically (see above) |
| A late or duplicate payment arrives                                      | It is refunded automatically, in full (see above)    |
| Goods already shipped or delivered                                       | Not refundable; returns are not implemented          |

There are no cancellation fees. Every refund goes back to the payment it came from.

**Automatic refund on cancellation.** Every cancellation goes through one function
(`cancelShopOrders`). If the order is `PAID`, it writes the refund row **in the same
database transaction** as the cancellation and the stock release, so "cancelled" and
"refund on record" happen together or not at all. After the transaction commits, the refund
is sent to Razorpay. If Razorpay cannot be reached, the cancellation still succeeds, the
refund stays `PENDING` and it is sent again automatically (see below). If Razorpay rejects
it, the refund becomes `FAILED`, the farmer is told it is delayed and every Super Admin is
notified, so a person can refund it by hand.

The amount is the value of the parts just cancelled, and never more than what is really
held: the payment, minus refunds already made or in progress, minus the parts still going
to be delivered.

**Manual:** a Super Admin can also ask for a refund. This is for the exceptions, mainly
refunding again after an automatic refund `FAILED` (use a **new** `idempotencyKey`; the
failed refund stays in the history).

```bash
# Find payments (optional: status, page, limit)
curl "http://localhost:5000/api/admin/payments?status=SUCCESS" \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN"

# Refund. Leave "amount" out to refund everything that is refundable.
curl -X POST http://localhost:5000/api/admin/payments/PAYMENT_ID/refunds \
  -H "Authorization: Bearer ADMIN_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount":"350.25","reason":"Shop B cancelled its part","idempotencyKey":"refund-AGM-7EDDA3-1"}'
```

Checks, made while the payment row is locked:

- The payment was really captured.
- The amount fits into **what is left of the payment** (captured, minus refunds already
  processed or in progress).
- The payment must keep covering the shop orders that are **not cancelled**. So at most
  "amount paid, minus the value of the parts not cancelled, minus refunds already made" can
  go back. For a payment of the full order total that is the value of the cancelled shop
  orders. Goods that are still going to be delivered cannot be refunded here.
- **Idempotency:** `idempotencyKey` is any text you choose per intended refund. Sending the
  same key again returns the first refund (`200`) instead of paying out twice. The same key
  with a different amount is refused.

| Razorpay's answer   | Refund      | Payment                                               |
| ------------------- | ----------- | ----------------------------------------------------- |
| Processed           | `PROCESSED` | `PARTIALLY_REFUNDED` or `REFUNDED`                    |
| Accepted, pending   | `PENDING`   | `REFUND_PENDING` until the `refund.processed` webhook |
| Rejected            | `FAILED`    | back to what it was                                   |
| Unreachable (`502`) | `PENDING`   | `REFUND_PENDING`; **send the same request again**     |

**Refunds that stay `PENDING` are followed up automatically.** After each expiry run (the
built-in timer, or `npm run payments:expire`), refunds that have been `PENDING` for more
than two minutes are sent to Razorpay again: this covers an automatic refund that could not
be sent because Razorpay was unreachable, and a `refund.processed` webhook that never
arrived. The repeat-safe check below applies, so nothing is refunded twice.

When a request is repeated, the server first asks Razorpay whether a refund with our
reference already exists, so a lost reply never becomes a second refund. `amountRefunded`
only grows when Razorpay confirms a refund as processed, directly or by webhook. A refund
issued by hand in the Razorpay dashboard is picked up from its webhook and recorded too.

To find the payment of an order, filter by its order number:
`GET /api/admin/payments?orderNumber=AGM-20261230-7EDDA3`.

**Protection against paying a refund twice**

- **One sender at a time.** "Ask Razorpay whether it has this refund; create it if not" is
  two steps. While they run, the refund's row is locked in the database. A second request
  for the same refund (an admin clicking twice, or a retry racing the background timer)
  finds the row locked, does not wait and does not contact Razorpay; it simply returns the
  refund as it stands.
- **Never created twice.** Once Razorpay has given a refund an ID, it is never created
  again, even if a later listing does not show it.
- **Amounts are checked, not trusted.** Before money is recorded as refunded, Razorpay's
  amount must equal ours exactly, and the total refunded may not exceed what the payment
  collected (the database enforces that as well). If either check fails, nothing is booked,
  the refund is marked `FAILED` with the reason, and the Super Admins are notified.
- **History is kept.** Refund rows are never deleted or reused; a failed one stays, and a
  retry is a new row.

Sending a refund holds one database connection while Razorpay answers (normally well under
a second, at most 30 seconds).

> **Still not implemented:** refunds after delivery (returns), cancellation fees, and
> letting farmers request a refund themselves.

### Local setup for payments

1. Complete [Database setup](#database-setup) (the payments migration is one of the
   pending migrations).
2. Add the Razorpay **test** keys and a webhook secret to `.env` as described above.
3. `npm run dev`
4. Register a farmer, add to cart, check out, then call `POST /api/payments/initiate`.
5. Open Razorpay's checkout with the returned values (a frontend, or Razorpay's test
   checkout page) and pay with one of
   [Razorpay's test cards or test UPI IDs](https://razorpay.com/docs/payments/payments/test-card-details/).
6. Call `POST /api/payments/verify` with the three returned values.
7. For webhooks on your own machine, run a tunnel and register its URL in the dashboard.

### Database changes in this step

Migration `20261230200000_payments`:

- `orders`: new `paymentStatus` (`UNPAID` / `PAID` / `EXPIRED`) and `paidAt`.
- `payments`: an order can now have many rows (one per attempt), so the unique index on
  `orderId` is gone. New columns: `paymentReference`, `gateway`, `gatewayOrderId`,
  `currency`, `amountRefunded`, `gatewayMethod`, `failureReason`. `transactionId` is renamed
  `gatewayPaymentId`. `PaymentStatus` gains `CREATED`, `EXPIRED`, `REFUND_PENDING` and
  `PARTIALLY_REFUNDED`.
- New tables `refunds` and `payment_webhook_events`.
- CHECK constraints: a payment's refunded amount stays between 0 and its amount; a refund's
  amount is positive.

## Notifications

### Architecture

Users are told about things that happen to their shops, orders, payments and stock.

| Channel  | Status                                                                      |
| -------- | --------------------------------------------------------------------------- |
| `IN_APP` | **Always on.** Stored in the database and read through `/api/notifications` |
| `EMAIL`  | Built, **off until configured** (`EMAIL_PROVIDER=smtp`)                     |
| `SMS`    | Built, **off until configured** (`SMS_PROVIDER=twilio`)                     |

With the default settings no email or SMS is attempted, and nothing is recorded as sent.

```text
order / payment / shop / inventory code
        │  one line, e.g. notifyOrderPlaced(tx, orderId)
        ▼
notification.events.ts     who is told what, in which words
        ▼
notification.service.ts    inserts rows IN THE CALLER'S TRANSACTION
        ├── notifications              the in-app notification (always)
        └── notification_deliveries    one row per email / SMS still to send
                    │   (after the transaction has committed)
                    ▼
notification.delivery.ts   picks up PENDING rows, calls the provider
        ├── notification.email.ts      EmailProvider  (SMTP)
        └── notification.sms.ts        SmsProvider    (Twilio)
```

| File                                                                      | Responsibility                                         |
| ------------------------------------------------------------------------- | ------------------------------------------------------ |
| `notification.events.ts`                                                  | One function per business event: recipients and text   |
| `notification.service.ts`                                                 | Creating, listing, marking read, deleting, preferences |
| `notification.delivery.ts`                                                | Sending queued emails and SMS, with retries            |
| `notification.email.ts`, `notification.sms.ts`                            | Provider interfaces and implementations                |
| `notification.routes.ts`, `.controller.ts`, `.validation.ts`, `.types.ts` | The API                                                |

Three rules the design guarantees:

- **No notification for something that did not happen.** The rows are written in the same
  database transaction as the order, payment or status change. If that is rolled back, so
  are they. Email and SMS are sent from rows read back from the database, so they can only
  exist for committed work.
- **A notification problem never undoes business work.** Creation runs inside a database
  _savepoint_: if it fails, only the notification is undone and the failure is logged; the
  order or payment carries on. Sending happens later and outside the transaction, so a slow
  or broken provider cannot delay or fail a checkout.
- **Business code stays clean.** Controllers and services never build titles, pick
  recipients or call providers. They call one function in `notification.events.ts`.

This "write a row now, send it afterwards" approach is known as an _outbox_. It was chosen
over sending directly from the request because it is the only simple way to get both rules
above without a message queue. It costs one small table and a timer.

### Notification types and triggers

| Type                         | Sent to                   | When                                                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHOP_APPLICATION_SUBMITTED` | Applicant                 | Application submitted, resubmitted, or sent back for re-approval after a key detail changed                                                                                                                                                                                |
| `SHOP_REVIEW_REQUIRED`       | Every active Super Admin  | The same three moments                                                                                                                                                                                                                                                     |
| `SHOP_APPROVED`              | Shop owner                | Super Admin approves                                                                                                                                                                                                                                                       |
| `SHOP_REJECTED`              | Shop owner                | Super Admin rejects (reason included)                                                                                                                                                                                                                                      |
| `SHOP_SUSPENDED`             | Shop owner                | Super Admin suspends (reason included)                                                                                                                                                                                                                                     |
| `SHOP_REACTIVATED`           | Shop owner                | Super Admin reactivates                                                                                                                                                                                                                                                    |
| `ORDER_PLACED`               | Farmer                    | Checkout succeeds                                                                                                                                                                                                                                                          |
| `NEW_SHOP_ORDER`             | Each shop's owner         | Checkout succeeds (their own shop order only)                                                                                                                                                                                                                              |
| `ORDER_CONFIRMED`            | Farmer                    | A shop confirms its part                                                                                                                                                                                                                                                   |
| `ORDER_PROCESSING`           | Farmer                    | A shop starts preparing its part                                                                                                                                                                                                                                           |
| `ORDER_SHIPPED`              | Farmer                    | A shop ships its part                                                                                                                                                                                                                                                      |
| `ORDER_DELIVERED`            | Farmer                    | A shop marks its part delivered                                                                                                                                                                                                                                            |
| `ORDER_CANCELLED`            | Farmer and/or shop owner  | A shop order is cancelled. Everyone involved **except whoever cancelled** is told: the shop if the farmer cancelled, the farmer if the shop did, both if it expired unpaid. If the order was already **paid**, the farmer's message also says the amount will be refunded. |
| `PAYMENT_SUCCESS`            | Farmer; each shop's owner | The order is marked `PAID`                                                                                                                                                                                                                                                 |
| `PAYMENT_FAILED`             | Farmer                    | Razorpay reports a failed attempt                                                                                                                                                                                                                                          |
| `PAYMENT_REFUNDED`           | Farmer                    | Razorpay confirms a refund as processed                                                                                                                                                                                                                                    |
| `PAYMENT_REFUND_FAILED`      | Farmer; Super Admins      | Razorpay rejects or fails a refund                                                                                                                                                                                                                                         |
| `LOW_STOCK_ALERT`            | Shop owner                | Available stock falls to the listing's `lowStockThreshold`                                                                                                                                                                                                                 |

`READY_FOR_DISPATCH` is an internal step of the shop and is not announced.

**Multi-shop orders.** A shop owner is only ever told about their own shop order: its
order number, their shop's name and their subtotal. The other shops and the order's total
never appear in their notifications.

**Payments.** `PAYMENT_SUCCESS` is created in exactly one place: inside the transaction in
`payment.reconcile.ts` that marks the order paid, which runs only after Razorpay's API has
confirmed the payment. Nothing the browser sends can create it. `PAYMENT_FAILED` likewise
only follows what Razorpay reported (its API or a verified webhook).

Each notification carries a `reference` (`SHOP`, `ORDER`, `SHOP_ORDER`, `PAYMENT`,
`INVENTORY` plus an ID) so a frontend can open the right page. Only short text and that
pointer are stored: no addresses, phone numbers or payment identifiers.

### Deduplication

`notifications` has a unique index on `(userId, dedupeKey)`, and rows are inserted with
`ON CONFLICT DO NOTHING`. The key names the business event, so however often a request or
webhook is repeated, the second insert does nothing. The database enforces this, not
application memory, so it holds across restarts and several server instances.

| Event                          | Key                                   | Effect                                          |
| ------------------------------ | ------------------------------------- | ----------------------------------------------- |
| Order placed                   | `ORDER_PLACED:ORDER:<orderId>`        | Once per order                                  |
| New shop order, shop cancelled | `<TYPE>:SHOP_ORDER:<shopOrderId>`     | Once per shop order                             |
| Confirmed / shipped / …        | `<TYPE>:SHOP_ORDER:<shopOrderId>`     | Once per status per shop order                  |
| Payment success                | `PAYMENT_SUCCESS:ORDER:<orderId>`     | Once per order, whatever verify and webhooks do |
| Payment failed                 | `PAYMENT_FAILED:<gateway payment id>` | Once per failed attempt                         |
| Refund processed / failed      | `<TYPE>:REFUND:<refundId>`            | Once per refund                                 |
| Shop decisions, low stock      | a fresh key each time                 | These can legitimately repeat; see below        |

Shop decisions can happen more than once (a shop can be suspended twice), so they get a
fresh key. Repeats are already impossible there because the status check refuses the second
identical action with `409`.

**Low stock** uses a flag instead: `inventory.lowStockNotifiedAt`. When available stock is
at or below the threshold and the flag is empty, one `UPDATE … WHERE` sets it and one alert
is sent. While it is set, nothing more is sent, however many orders or edits follow. When
stock rises above the threshold (restock or cancellation) the flag is cleared, so the next
dip alerts again. The result is **one alert per dip**.

**Deleting** a notification hides it (`deletedAt`) rather than erasing the row. History is
kept, and the same event cannot reappear as a new notification.

**Email and SMS** cannot be duplicated either: there is at most one delivery row per
notification and channel, and a row is claimed (`PENDING → SENDING`) with a conditional
update before it is sent.

### In-app notification endpoints

All require a login and work for every role. A user only ever reaches their own
notifications; someone else's ID returns `404`.

| Method | Path                                      | Purpose                        |
| ------ | ----------------------------------------- | ------------------------------ |
| GET    | `/api/notifications`                      | List, newest first             |
| GET    | `/api/notifications/unread-count`         | Number of unread notifications |
| PATCH  | `/api/notifications/:notificationId/read` | Mark one as read               |
| PATCH  | `/api/notifications/read-all`             | Mark all as read               |
| DELETE | `/api/notifications/:notificationId`      | Remove one from your list      |
| GET    | `/api/notifications/preferences`          | Your email/SMS preferences     |
| PATCH  | `/api/notifications/preferences`          | Change them                    |

```bash
# Optional: page, limit (max 100), isRead=true|false, type=ORDER_SHIPPED
curl "http://localhost:5000/api/notifications?isRead=false&limit=2" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

```json
{
  "success": true,
  "message": "Notifications fetched successfully",
  "data": {
    "notifications": [
      {
        "id": "e87502ff-9c4c-4a7c-a4cb-d8fc9d1e579f",
        "type": "PAYMENT_SUCCESS",
        "title": "Payment received",
        "message": "We received your payment of Rs 2161.75 for order AGM-20261230-3UNHBG.",
        "reference": { "type": "ORDER", "id": "fb2159d2-e54b-4399-9807-2c52e8d07828" },
        "isRead": false,
        "readAt": null,
        "createdAt": "2026-12-30T12:33:52.557Z"
      },
      {
        "id": "c5e0ab9f-0d33-4adf-8ee8-9a870ed905a4",
        "type": "ORDER_PLACED",
        "title": "Order placed",
        "message": "Your order AGM-20261230-3UNHBG for Rs 2161.75 has been placed. Complete the payment to confirm it.",
        "reference": { "type": "ORDER", "id": "fb2159d2-e54b-4399-9807-2c52e8d07828" },
        "isRead": false,
        "readAt": null,
        "createdAt": "2026-12-30T12:31:10.102Z"
      }
    ],
    "unreadCount": 2,
    "pagination": { "page": 1, "limit": 2, "total": 2, "totalPages": 1 }
  }
}
```

```bash
curl http://localhost:5000/api/notifications/unread-count \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
# {"success":true,"message":"Unread count fetched successfully","data":{"unreadCount":2}}

curl -X PATCH http://localhost:5000/api/notifications/NOTIFICATION_ID/read \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
# {"success":true,"message":"Notification marked as read","data":{"notification":{...,"isRead":true}}}

curl -X PATCH http://localhost:5000/api/notifications/read-all \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
# {"success":true,"message":"All notifications marked as read","data":{"updatedCount":2}}

curl -X DELETE http://localhost:5000/api/notifications/NOTIFICATION_ID \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
# {"success":true,"message":"Notification deleted","data":null}
```

### Preferences

```bash
curl -X PATCH http://localhost:5000/api/notifications/preferences \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"smsEnabled":false}'
```

| Preference       | Default | Effect                                                                                                                              |
| ---------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `emailEnabled`   | `true`  | Receive emails at all                                                                                                               |
| `smsEnabled`     | `true`  | Receive SMS at all                                                                                                                  |
| `orderUpdates`   | `true`  | Email/SMS about orders                                                                                                              |
| `paymentUpdates` | `true`  | Email/SMS about payments and refunds                                                                                                |
| `promotional`    | `false` | Marketing. **Nothing promotional is sent by this system yet**; the switch is stored so that it is off by default when that is built |

Preferences control email and SMS only. In-app notifications are always recorded, and
shop, account and low-stock messages are not affected by `orderUpdates` / `paymentUpdates`.

### Email and SMS configuration

Both are optional and independent. Until configured, only in-app notifications exist.

**Email: any SMTP server.** SMTP is the standard every mail service speaks, so this works
with your hosting provider's mail server, Gmail (with an app password), Amazon SES, Brevo,
Mailgun and others, without tying the project to one of them. It uses the `nodemailer`
package.

```bash
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.example.com
SMTP_PORT=587                # 587 = STARTTLS, 465 = TLS
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
EMAIL_FROM="AgroMart <no-reply@yourdomain.com>"
```

**SMS: Twilio**, called through its HTTP API with Node's built-in `fetch` (no extra
package). Twilio is a paid service; leave `SMS_PROVIDER=none` if you do not want it.

```bash
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_FROM_NUMBER=+15005550006
SMS_COUNTRY_CODE=+91          # put in front of users' 10-digit numbers
```

> Sending SMS to Indian numbers commercially requires DLT registration of the sender and of
> each message template with the telecom operators, whichever provider is used. That is an
> account and compliance step, not something this code can do.

| Variable                                                        | Needed when             |
| --------------------------------------------------------------- | ----------------------- |
| `EMAIL_PROVIDER` (`none` / `smtp`)                              | Always (default `none`) |
| `SMTP_HOST`, `EMAIL_FROM`                                       | `EMAIL_PROVIDER=smtp`   |
| `SMTP_PORT` (default 587), `SMTP_USER`, `SMTP_PASSWORD`         | As your server requires |
| `SMS_PROVIDER` (`none` / `twilio`)                              | Always (default `none`) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | `SMS_PROVIDER=twilio`   |
| `SMS_COUNTRY_CODE` (default `+91`)                              | Optional                |

If a provider is chosen but a required setting is missing, the server refuses to start and
says which one.

How sending behaves:

- **What is sent.** Every notification is emailed. SMS costs money per message, so only
  these are texted: shop approved / rejected / suspended, order placed, new shop order,
  shipped, delivered, cancelled, payment received, refund processed. A user without a
  phone number gets no SMS.
- **When.** About 1.5 seconds after the notification is created, and again by a sweep once
  a minute while the server runs.
- **Failures.** A failed send is retried, three attempts in total: the second no sooner
  than 1 minute after the first failure, the third no sooner than 5 minutes after the
  second. Then it is marked `FAILED` with a short reason in `notification_deliveries.lastError`. Failures are
  logged without the recipient or the message text. The in-app notification is unaffected.
- **Crash while sending.** A delivery interrupted mid-send is marked `FAILED`, not retried:
  it is impossible to know whether the provider received it, and a missing email is better
  than a duplicate.
- **Another provider.** Implement `EmailProvider` or `SmsProvider` (one `send` function)
  and add a case to `getEmailProvider()` / `getSmsProvider()`.

### Database changes in this step

Migration `20261230220000_notifications` only adds things:

- New tables `notifications`, `notification_deliveries`, `notification_preferences`.
- New enums `NotificationType`, `NotificationReferenceType`, `NotificationChannel`,
  `NotificationDeliveryStatus`.
- `inventory.lowStockNotifiedAt` (nullable).

## Database architecture

All modules share one PostgreSQL database. The schema lives in `prisma/schema.prisma`.

```text
User ──< Shop ──< ShopDocument
 │        │
 │        └──< Inventory >── Product >── Category
 │                 │
 ├── Cart ──< CartItem (points at Inventory)
 │
 └──< Order ──< ShopOrder ──< OrderItem (points at Product and Inventory)
        │           (points at Shop)
        └──< Payment ──< Refund

User ──< Notification ──< NotificationDelivery
User ──  NotificationPreference
```

`A ──< B` means "one A has many B". `A ── B` means one-to-one.

### Entities

| Model                    | Table                      | What it stores                                                    |
| ------------------------ | -------------------------- | ----------------------------------------------------------------- |
| `User`                   | `users`                    | Everyone who can log in, with a `role`                            |
| `Shop`                   | `shops`                    | A shop, its address and its approval `status`                     |
| `ShopDocument`           | `shop_documents`           | Licence and registration documents (metadata and file link only)  |
| `Category`               | `categories`               | Groups of fertilizers; hidden when `isActive` is false            |
| `Product`                | `products`                 | The central fertilizer catalog, managed by the Super Admin        |
| `Inventory`              | `inventory`                | One product on sale at one shop: that shop's price and stock      |
| `Cart`                   | `carts`                    | A farmer's cart (one per user)                                    |
| `CartItem`               | `cart_items`               | A line in a cart, pointing at an inventory row                    |
| `Order`                  | `orders`                   | One checkout by a farmer, with delivery details and total         |
| `ShopOrder`              | `shop_orders`              | The part of an order one shop must fulfil, with its own status    |
| `OrderItem`              | `order_items`              | One product in a shop order, with name, brand and price snapshots |
| `Payment`                | `payments`                 | One attempt to pay for an order (an order can have several)       |
| `Refund`                 | `refunds`                  | Money returned from a successful payment                          |
| `PaymentWebhookEvent`    | `payment_webhook_events`   | IDs of webhook events already handled                             |
| `Notification`           | `notifications`            | One in-app message for one user about one event                   |
| `NotificationDelivery`   | `notification_deliveries`  | Email/SMS sending state of a notification                         |
| `NotificationPreference` | `notification_preferences` | A user's email/SMS switches                                       |

### Important relationships

| Relationship            | Type         | On delete                                       |
| ----------------------- | ------------ | ----------------------------------------------- |
| User → Shops (owner)    | one-to-many  | Restrict: an owner with shops cannot be deleted |
| User → Shops (reviewer) | one-to-many  | Set null: the shop keeps its status             |
| User → Cart             | one-to-one   | Cascade                                         |
| User → Orders           | one-to-many  | Restrict: order history is never lost           |
| Shop → ShopDocuments    | one-to-many  | Cascade                                         |
| Shop → Inventory        | one-to-many  | Cascade                                         |
| Category → Products     | one-to-many  | Restrict                                        |
| Product → Inventory     | one-to-many  | Restrict                                        |
| Shop ↔ Product          | many-to-many | Through the `Inventory` join model              |
| Cart → CartItems        | one-to-many  | Cascade                                         |
| Inventory → CartItems   | one-to-many  | Cascade: a removed listing leaves carts         |
| Order → ShopOrders      | one-to-many  | Restrict: order history cannot be deleted       |
| ShopOrder → OrderItems  | one-to-many  | Restrict                                        |
| Shop → ShopOrders       | one-to-many  | Restrict: a shop with orders cannot be deleted  |
| Product → OrderItems    | one-to-many  | Restrict: a sold product cannot be deleted      |
| Inventory → OrderItems  | one-to-many  | Set null: the order keeps its snapshots         |
| Order → Payments        | one-to-many  | Restrict                                        |
| Payment → Refunds       | one-to-many  | Restrict                                        |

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
  the shop. Carts do not copy prices, so they always show the current price. See [Cart](#cart).
- **Orders can mix shops**: an order is split into one `ShopOrder` per shop, each with its
  own status, so every shop fulfils its part independently. `Order.status` is a summary
  calculated from them. See [Orders](#orders).
- **Snapshots**: order items copy the product name, unit and price at checkout, and orders
  copy the delivery address. Old orders stay correct when the catalog changes.
- **One paid flag per order, many attempts**: `Order.paymentStatus` says whether the order
  is paid; `payments` keeps every attempt. An order is marked paid under a row lock, so two
  payments can never both count. See [Payments](#payments).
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

## Before going to production

A review of the whole backend was done after Step 10, followed by a hardening pass (rate
limiting, CORS, automatic refunds, order status). These points are known and still open,
because each needs a decision, a new feature or real infrastructure rather than a fix:

| Area         | What is missing or undecided                                                                                                                                                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security     | Rate-limit counters are in memory: per server copy, reset on restart. Use the proxy or a shared store before running several copies ([Rate limiting](#rate-limiting)).                                                                                                                                    |
| Security     | `CORS_ALLOWED_ORIGINS` and `TRUST_PROXY` must be set for the real deployment; both default to the closed setting.                                                                                                                                                                                         |
| Security     | No refresh tokens, password reset, email/phone verification or token revocation. A stolen token works until it expires (`JWT_EXPIRES_IN`). Logout is done by the client discarding the token.                                                                                                             |
| Accounts     | There is no API to deactivate a user or to manage users; `isActive` can only be changed in the database.                                                                                                                                                                                                  |
| Refunds      | No returns after delivery, no cancellation fees, no refund requests by farmers. A `FAILED` automatic refund needs a Super Admin to refund again by hand.                                                                                                                                                  |
| Payments     | Online payment only: `CASH_ON_DELIVERY` exists in the schema but no code path uses it. Starting a payment or sending a refund holds one database connection while Razorpay is called.                                                                                                                     |
| Shops        | `ShopStatus.INACTIVE` exists in the schema but nothing sets it.                                                                                                                                                                                                                                           |
| Catalog      | Category names are unique only with exact capitalisation in the database ("Urea" and "urea" can both exist if created at the same instant; the service checks case-insensitively first).                                                                                                                  |
| Cart         | Two "add to cart" requests for the same item at the same instant can together put more in the cart than is in stock. Checkout checks stock again, so nothing can be over-ordered.                                                                                                                         |
| Database     | `orders` is indexed by `userId` and by `createdAt` separately; a combined index would serve "my orders, newest first" better on a large table. Not changed, as it is a tuning matter.                                                                                                                     |
| Operations   | Expiry, refund follow-up and email/SMS sending run on in-process timers. They are safe on several instances but stop while no server is running. Logs go to the console only.                                                                                                                             |
| Dependencies | `npm audit` reports issues inside Prisma 7's own tooling dependencies. The offered fix is a major Prisma upgrade, which was deliberately not done.                                                                                                                                                        |
| Verification | Nothing here has run against a real PostgreSQL server, real Razorpay keys or a real SMTP/SMS provider yet. Do that first: apply the migrations to a fresh database, then walk through checkout, payment (test keys), webhook, expiry, cancellation of a paid order and refund, with two requests at once. |

## Configuration notes

- **`app.ts` vs `server.ts`**: `app.ts` only builds the Express app; `server.ts` starts it.
  Keeping them apart means the app can be created without opening a network port.
- **CommonJS output**: `package.json` uses `"type": "commonjs"`, so relative imports need no
  file extension (`import { env } from './config/env'`).
- **Prisma 7**: the Prisma CLI reads its settings from `prisma7.config.ts`, including the
  database URL. The client is generated into `src/generated/prisma` (git-ignored) and
  connects through the `@prisma/adapter-pg` driver adapter in `src/config/prisma.ts`.

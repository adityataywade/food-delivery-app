# CraveCart — Full-Stack Food Delivery Application (MERN)

CraveCart is a production-oriented Zomato-style food delivery platform built with MongoDB, Express.js, React 19, Vite, Tailwind CSS, and Redux Toolkit (JavaScript/JSX).

---

## Architecture Overview

- **Backend (`backend/`)**: Node.js + Express 5 REST API using ES modules, Mongoose ODM, JWT authentication stored in `HttpOnly` cookies, Helmet security headers, express-rate-limit, Firebase Admin SDK (server-side Google ID token verification), Nodemailer OTP delivery, and Razorpay Node SDK integration.
- **Frontend (`frontend/`)**: React 19 + Vite SPA with route-level `React.lazy()` / `Suspense` code splitting, Tailwind CSS v4, Redux Toolkit (`userSlice`, `cartSlice`), centralized Axios client (`withCredentials: true`), and React Router v7.
- **Database**: MongoDB with schema-level snapshots on orders, partial unique indexes for single active delivery enforcement, unique per-order review indexes, and MongoDB aggregation pipelines for owner analytics and restaurant rating distributions.

---

## Roles & Account Provisioning

CraveCart enforces strict role separation across three roles (`user`, `owner`, `deliveryPerson`):

| Role | Provisioning Method | Portal Route |
|---|---|---|
| `user` (Customer) | Public `/signup` or Google Auth on `/signin` (all public signups are forced to `user`) | `/`, `/cart`, `/checkout`, `/orders`, `/reviews`, `/addresses`, `/profile` |
| `owner` (Restaurant Owner) | Operator CLI: `cd backend && node scripts/provisionOwner.js --email <email>` | `/owner`, `/owner/restaurant`, `/owner/menu`, `/owner/orders`, `/owner/reviews`, `/owner/analytics` |
| `deliveryPerson` (Delivery Partner) | Operator CLI: `cd backend && node scripts/provisionDeliveryPartner.js --email <email> [--vehicleType bike] [--vehicleNumber PLATE]` | `/delivery`, `/delivery/available`, `/delivery/active`, `/delivery/order/:orderId`, `/delivery/history`, `/delivery/earnings`, `/delivery/profile` |

---

## Features by Module

1. **Module 1 — Security & Configuration Foundation**: Environment validation (`validateEnv`), fail-fast DB startup, Helmet, CORS with credentials, global/auth/OTP rate limiters, `isAuth` + `requireRole`, centralized `errorHandler`/`notFoundHandler`, centralized Axios client, and backend/frontend test suites.
2. **Module 2 — Authentication & Profile Hardening**: Server-verified Firebase Google Auth ID tokens, `crypto.randomInt` hashed OTPs with TTL + attempt lockout + single-use reset tokens, anti-enumeration OTP responses, role lock on public signup, and `GET/PATCH /api/user/profile`.
3. **Module 3 — Restaurant & Menu Discovery**: Server-side restaurant search (`q`, `cuisine`, `minRating`, `isOpen`, `sort`, pagination) and menu filtering (`q`, `category`, `isVeg`, `sort`, pagination) with escaped regex, NoSQL injection prevention, and responsive UI discovery/details views.
4. **Module 4 — Persistent Cart & Saved Delivery Addresses**: MongoDB-backed single-restaurant cart with atomic conflict detection (`409 DIFFERENT_RESTAURANT` + confirmation dialog), logout isolation, and multi-address CRUD with Indian PIN/mobile validation and automatic default-address management.
5. **Module 5 — Orders, Checkout & Razorpay Test Integration**: Server-calculated bills, order/item/address historical snapshots, `idempotencyKey` deduplication, COD checkout, Razorpay order creation + timing-safe HMAC-SHA256 payment & raw-body webhook verification, customer order tracking, and cancellation eligibility.
6. **Module 6 — Restaurant Owner Portal**: Ownership-scoped `attachOwnerRestaurant` middleware, restaurant profile & open/close toggle, full menu CRUD, order lifecycle (`placed -> confirmed -> preparing -> ready`) + rejection reasons, and MongoDB aggregation sales analytics.
7. **Module 7 — Delivery Partner Portal**: `isAvailable` duty status toggle (default `false`), PII-masked ready-order queue, atomic single-active-delivery assignment backed by MongoDB partial unique index, `ready -> picked_up -> delivered` transitions, explicit COD cash confirmation, configurable flat rider payout (`DELIVERY_PARTNER_PAYOUT`), and earnings/history dashboards.
8. **Module 8 — Verified Reviews & Owner Replies**: One review per delivered order (`user` role only), 1–5 integer rating + optional comment (max 1000 chars), edit/delete preserving existing owner replies, server-side aggregation of restaurant `rating` + `reviewCount` + 1–5 distribution, customer `/reviews` page, and owner `/owner/reviews` reply workflow.

---

## Environment Variables

### Backend (`backend/.env` — see [backend/.env.example](file:///E:/Projects/7.Food%20Delivery%20App/backend/.env.example))

| Variable | Required | Description |
|---|---|---|
| `PORT` | Optional (default `5000`) | Express HTTP listen port |
| `NODE_ENV` | Optional (`development` / `production` / `test`) | Controls cookie security, secret length enforcement, and logging |
| `MONGODB_URL` | **Required** | MongoDB connection string |
| `JWT_SECRET` | **Required** (>= 32 chars in production) | HMAC secret for signing session cookies |
| `CLIENT_URL` | Optional (default `http://localhost:5173`) | Allowed CORS origin |
| `EMAIL` / `PASS` | Conditional | SMTP credentials for forgot-password OTP emails (both required if mail is enabled) |
| `FIREBASE_PROJECT_ID` | Required for Google Auth | Firebase project ID matching frontend Firebase config |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Optional | Service account JSON string for Firebase Admin token revocation checks |
| `RAZORPAY_KEY_ID` | Required for Razorpay | Razorpay test/live Key ID |
| `RAZORPAY_KEY_SECRET` | Required for Razorpay | Razorpay secret for order creation & HMAC payment signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Required for webhooks | Razorpay webhook secret for raw-body `x-razorpay-signature` checks |
| `DELIVERY_FEE`, `FREE_DELIVERY_THRESHOLD`, `PLATFORM_FEE`, `GST_RATE`, `COD_MAX_AMOUNT`, `DELIVERY_PARTNER_PAYOUT` | Optional | Configurable INR pricing and rider payout defaults |

### Frontend (`frontend/.env` — see [frontend/.env.example](file:///E:/Projects/7.Food%20Delivery%20App/frontend/.env.example))

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend base URL (defaults to `http://localhost:8000`) |
| `VITE_FIREBASE_API` | Firebase Web API key for Google sign-in |

---

## API Endpoints

### Health & Public Discovery
- `GET /api/health` — Service health status
- `GET /api/restaurant/all` — Paginated, searchable, filterable restaurant discovery
- `GET /api/restaurant/:id` — Single restaurant details
- `GET /api/food/restaurant/:restaurantId` — Paginated, filterable available menu items
- `GET /api/reviews/restaurant/:restaurantId` — Public restaurant reviews, summary & distribution
- `GET /api/reviews/restaurant/:restaurantId/summary` — Rating average, count & 1–5 breakdown

### Authentication (`/api/auth`)
- `POST /api/auth/signup` — Public customer (`user`) registration
- `POST /api/auth/signin` — Email/password login (sets `HttpOnly` JWT cookie)
- `GET /api/auth/signout` — Clears session cookie
- `POST /api/auth/google-auth` — Firebase ID token login/registration
- `POST /api/auth/send-otp` — Rate-limited password reset OTP dispatch
- `POST /api/auth/verify-otp` — OTP verification returning single-use reset token
- `POST /api/auth/reset-password` — Password reset via verified reset token

### Customer Profile, Addresses, Cart, Orders & Reviews
- `GET /api/user/current`, `GET /api/user/profile`, `PATCH /api/user/profile`
- `GET /api/user/addresses`, `POST /api/user/addresses`, `PATCH /api/user/addresses/:addressId`, `DELETE /api/user/addresses/:addressId`, `PATCH /api/user/addresses/:addressId/default`
- `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:foodId`, `DELETE /api/cart/items/:foodId`, `DELETE /api/cart`
- `GET /api/orders/checkout-summary`, `POST /api/orders/checkout`, `GET /api/orders`, `GET /api/orders/:orderId`, `POST /api/orders/:orderId/verify-payment`, `POST /api/orders/:orderId/payment-failed`, `POST /api/orders/:orderId/cancel`
- `POST /api/orders/webhook/razorpay` — Raw-body HMAC-verified webhook handler
- `POST /api/reviews`, `GET /api/reviews/my`, `GET /api/reviews/order/:orderId`, `PATCH /api/reviews/:reviewId`, `DELETE /api/reviews/:reviewId`

### Restaurant Owner Portal (`/api/owner`, `role === "owner"`)
- `GET /api/owner/restaurant`, `POST /api/owner/restaurant`, `PATCH /api/owner/restaurant`, `PATCH /api/owner/restaurant/status`
- `GET /api/owner/foods`, `POST /api/owner/foods`, `PATCH /api/owner/foods/:foodId`, `PATCH /api/owner/foods/:foodId/availability`, `DELETE /api/owner/foods/:foodId`
- `GET /api/owner/orders`, `GET /api/owner/orders/:orderId`, `PATCH /api/owner/orders/:orderId/status`, `GET /api/owner/analytics`
- `GET /api/owner/reviews`, `PATCH /api/owner/reviews/:reviewId/reply`

### Delivery Partner Portal (`/api/delivery`, `role === "deliveryPerson"`)
- `GET /api/delivery/dashboard`, `GET /api/delivery/orders/available`, `GET /api/delivery/orders/assigned`, `GET /api/delivery/orders/:orderId`
- `POST /api/delivery/orders/:orderId/accept`, `PATCH /api/delivery/orders/:orderId/pickup`, `PATCH /api/delivery/orders/:orderId/deliver`
- `GET /api/delivery/history`, `GET /api/delivery/earnings`, `GET /api/delivery/profile`, `PATCH /api/delivery/profile`

---

## Setup & Commands

```bash
# Install dependencies
cd backend && npm install
cd ../frontend && npm install

# Start backend (development / production)
cd backend
npm run dev     # nodemon
npm start       # node index.js

# Start frontend
cd frontend
npm run dev

# Verification commands
cd backend && npm test          # Node.js native test runner (node --test)
cd frontend && npm test         # Vitest + React Testing Library
cd frontend && npm run lint     # ESLint
cd frontend && npm run build    # Vite production bundle
```

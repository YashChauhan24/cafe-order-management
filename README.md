# Cafe Order Management

A cafe ordering and operations platform built with Next.js, TypeScript, MongoDB, and Redis.

## Requirements

- Node.js 22.18 or newer
- npm
- Docker with Docker Compose

## Local development

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create the local environment file:

   ```sh
   cp .env.example .env.local
   ```

3. Start MongoDB (configured as a single-node replica set for transactions) and Redis:

   ```sh
   docker compose up -d
   ```

   The `mongo-init` service initializes the replica set. Check service status with
   `docker compose ps`; `mongo-init` should finish with exit code 0.

4. Start the app:

   ```sh
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

Stop local services with `docker compose down`. To also remove local database
data, run `docker compose down -v`.

## Owner access

Owner and manager sign-in uses an email/password followed by a verification
code sent to the registered email through Resend. Set `AUTH_JWT_SECRET` to at
least 32 random bytes; it is also used for customer sessions and
verification-token hashing. Configure `RESEND_API_KEY` and
`RESEND_FROM_EMAIL` in `.env.local` with a verified sender.
Owner passwords are verified against Argon2 hashes. Production authentication
requests require HTTPS; local development may use localhost over HTTP.
Owner and manager email addresses must be unique across cafes. The owner login
resolves the cafe from the registered email and does not ask for a Cafe ID.
Resolve any existing duplicate owner/manager emails before deploying the
unique email index.
The browser encrypts the password and email verification code with AES-GCM,
wrapping the per-request key with RSA-OAEP; the server decrypts them using
`OWNER_LOGIN_PRIVATE_KEY_BASE64`. This does not hide values from the browser
itself or replace HTTPS.

Generate a 3072-bit RSA private key locally and copy the base64 output into
`OWNER_LOGIN_PRIVATE_KEY_BASE64` in `.env.local` (never commit or share it):

```sh
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 | base64 | tr -d '\n'
```

To create the first tenant, its main outlet, and its owner account:

1. Fill in the temporary `BOOTSTRAP_TENANT_NAME`, `BOOTSTRAP_OWNER_NAME`,
   `BOOTSTRAP_OWNER_EMAIL`, and `BOOTSTRAP_OWNER_PASSWORD` values in
   `.env.local`. Use a valid owner email address and a password of at least 12
   characters.
2. Run `npm run bootstrap:owner`.
3. Remove the `BOOTSTRAP_*` values from `.env.local`.

The backend generates a unique, URL-safe Cafe ID from the cafe name and appends
a number if that slug is already taken. It prints the generated ID after
creation for operational use. This Cafe ID is a stable slug, not a MongoDB
ObjectId; owner login resolves the cafe from the globally unique owner email.
ObjectIds remain internal database identifiers. The bootstrap command reads
`.env.local`, not `.env.example`.

The protected owner workspace is at `/console/owner`.

Keep actual connection strings, owner emails, phone numbers, and passwords in
the ignored `.env.local` file, never in `.env.example`. The example file only
documents variable names and safe setup guidance.

Owner sign-in codes expire after five minutes. Owner sign-in fails closed when
Redis or email delivery is unavailable.

## Menu management

Owners can manage tenant-wide categories and menu items at
`/console/owner/menu`. Archiving a category or item hides it from public menus
without deleting historical references. Managers can view the menu and update
availability or a price override only for their assigned outlets. Tenant and
outlet IDs are derived or checked on the server and are never trusted from
client-supplied tenant scope.

Owners and managers can create tables and print table-specific QR codes at
`/console/owner/tables`. Archiving a table disables its QR link; rotating a
code immediately invalidates the previously printed link.

Item prices are stored in integer minor units. Menu updates are available
through the owner menu console; the public QR menu remains available at
`GET /api/public/menu/{qrToken}`.

Guests can browse the QR menu and place pay-at-counter orders without creating
an account. Order requests use server-recalculated prices and an
`Idempotency-Key`; guests receive an unguessable status-tracking link. Online
payments are not implemented yet. Owners and managers can review active orders
at `/console/orders` and advance each order through its valid service statuses;
managers only see their assigned outlets. The guest tracking page reflects
those updates automatically.

## Customer accounts

Customers can sign in or create an account with Google, or use email and
password. New Google accounts are created on the first verified Google sign-in.
Email/password accounts must verify their email before signing in; passwords
are hashed with Argon2.

For Google sign-in, configure a Google OAuth web client and add the exact
callback URL from `GOOGLE_OAUTH_REDIRECT_URI` to its authorized redirect URIs.
For email verification, configure a Resend API key and a verified sender
address. Set `APP_BASE_URL` to the app's origin; use HTTPS in production.

Customer profiles are global and never ask for a cafe ID. Cafe/outlet context
comes from the cafe menu or QR code, not from customer login. Password reset is
not included yet.

## Quality checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Project structure

- `src/app/` — Next.js App Router application
- `src/app/globals.css` — shared color and typography tokens for light and dark themes
- `src/lib/models/` — tenant, outlet, table, menu, and outlet-availability schemas
- `src/lib/repositories/` — tenant-scoped data access and public QR menu reads
- `src/lib/auth/` — owner/manager session, OTP, and authorization helpers
- `src/lib/models/customer.ts` — global customer profiles (not cafe-scoped)
- `src/lib/models/customer-email-verification.ts` — one-time email verification tokens
- `scripts/bootstrap-owner.ts` — one-time first tenant and owner setup
- `src/lib/mongodb.ts` — cached Mongoose connection
- `src/lib/redis.ts` — shared Redis connection for server-side work
- `docker-compose.yml` — local MongoDB replica set and Redis

The app follows the operating system color preference by default. Set
`data-theme="light"` or `data-theme="dark"` on the root `<html>` element to
override it. Components should use the mapped Tailwind color utilities rather
than hard-coded color values.

Public QR menu data is available at `GET /api/public/menu/{qrToken}`.

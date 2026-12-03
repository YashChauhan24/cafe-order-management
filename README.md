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

Owner and manager sign-in uses an email/password followed by a WhatsApp
verification code. Set `AUTH_JWT_SECRET` to at least 32 random bytes; it is
also used for customer sessions and verification-token hashing. Configure the
WhatsApp Cloud API and approved OTP template values in `.env.local`.

To create the first tenant, its main outlet, and its owner account:

1. Fill in the temporary `BOOTSTRAP_*` values in `.env.local`. Use a unique
   tenant slug, a valid E.164 phone number, and a password of at least 12
   characters.
2. Run `npm run bootstrap:owner`.
3. Remove the `BOOTSTRAP_*` values from `.env.local`.

The script will not overwrite an existing tenant or owner. Visit
`/console/login` to sign in; the protected owner workspace is at
`/console/owner`.

The WhatsApp OTP template must include one text parameter in its body for the
six-digit code. Owner sign-in fails closed when Redis or WhatsApp configuration
is unavailable.

## Menu management

Owners can manage tenant-wide categories and menu items at
`/console/owner/menu`. Archiving a category or item hides it from public menus
without deleting historical references. Managers can view the menu and update
availability or a price override only for their assigned outlets. Tenant and
outlet IDs are derived or checked on the server and are never trusted from
client-supplied tenant scope.

Item prices are stored in integer minor units. Menu updates are available
through the owner menu console; the public QR menu remains available at
`GET /api/public/menu/{qrToken}`.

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

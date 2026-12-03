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

## Quality checks

```sh
npm run lint
npm run typecheck
npm run build
```

## Project structure

- `src/app/` — Next.js App Router application
- `src/app/globals.css` — shared color and typography tokens for light and dark themes
- `src/lib/mongodb.ts` — cached Mongoose connection
- `src/lib/redis.ts` — shared Redis connection for server-side work
- `docker-compose.yml` — local MongoDB replica set and Redis

The app follows the operating system color preference by default. Set
`data-theme="light"` or `data-theme="dark"` on the root `<html>` element to
override it. Components should use the mapped Tailwind color utilities rather
than hard-coded color values.

Business models and workflows will be added in the next development phase.

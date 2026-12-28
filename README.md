# URL Shortener

**Live URL:** [https://saraff13-url-shortner.up.railway.app/](https://saraff13-url-shortner.up.railway.app/) — currently disabled, so it will not respond. Contact the owner to enable it.

A short-link service with redirects, Redis caching, PostgreSQL storage, and rate limiting. There is no login, public delete API, or click tracking. Links expire after at most 7 days.

## Features

- Create short links with an optional custom alias and expiry (default and maximum 7 days)
- HTTPS target URLs only
- Redis read-through cache backed by PostgreSQL
- Rate limiting: 5 link creations per IP per minute
- Idempotent creation via an optional `Idempotency-Key` header — retries with the same key and details return the original link

## Stack

- Backend: Node.js, Express, TypeScript, `pg`, `ioredis`
- Web: React, Vite, TanStack Query
- Infrastructure: PostgreSQL 16 and Redis 7 (Docker Compose locally, Railway in production)

## Local setup

Requires Node.js 20+ and Docker Desktop running.

Create a `.env` file in the repo root (never commit it):

```env
POSTGRES_USER=<user>
POSTGRES_PASSWORD=<password>
POSTGRES_DB=<db>
POSTGRES_PORT=5432
REDIS_PORT=6379

DATABASE_URL=postgres://<user>:<password>@localhost:5432/<db>
REDIS_URL=redis://localhost:6379
PORT=3001
BASE_URL=http://localhost:3001
```

Install dependencies (first time only):

```bash
npm install
npm install --prefix backend
npm install --prefix web
```

Start everything with one command from the repo root:

```bash
npm run dev
```

This starts Postgres and Redis, applies database migrations, then runs the API on [http://localhost:3001](http://localhost:3001) and the UI on [http://localhost:5173](http://localhost:5173) together. Press `Ctrl+C` to stop the apps; run `npm run services:down` to also stop Postgres and Redis.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/links` | Create a short link. Optional `customAlias`, `expiresAt` (future, within 7 days), and `Idempotency-Key` header. |
| `GET` | `/:code` | `302` redirect to the original URL. `404` if missing, `410` if expired. |
| `GET` | `/health` | PostgreSQL and Redis health check. |

## Deployment

Deployed on Railway at the URL above, but the deployment is currently disabled (offline). Redeploy the `url-shortner` service on Railway to bring it back online at the same URL. One web service serves the UI, the API, and short-link redirects, with PostgreSQL and Redis as separate services in the same project. Set `DATABASE_URL`, `REDIS_URL`, and `BASE_URL` on the web service. The start command applies migrations before launching the server.

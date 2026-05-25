# IncisorAI

IncisorAI is a dark-mode-first incident intelligence MVP that correlates Sentry, GitHub, PagerDuty, Datadog, and Slack evidence through Coral MCP-style SQL joins, then generates an AI RCA report.

## Architecture Decisions

- **Monorepo with pnpm workspaces** keeps the Next.js app, Express API, and shared TypeScript types versioned together.
- **CoralService abstraction** is the query boundary. In production it can call `CORAL_SQL_ENDPOINT`; locally it falls back to SQLite seeded data so demos work without secrets.
- **SQLite + Drizzle schema first** gives a fast local database path while preserving a typed relational model for later migration.
- **In-memory cache behind a tiny interface** keeps hackathon latency low and leaves a Redis swap straightforward.
- **Streaming RCA** uses Claude Sonnet when `ANTHROPIC_API_KEY` is set and a local markdown RCA fallback when it is not.
- **Safe SQL playground** only allows `SELECT`/`WITH`, blocks destructive/admin SQL, dedupes cached queries, and applies backend timeouts.

## Structure

```txt
apps/
  web/      Next.js 14 App Router, Tailwind, TanStack Query, Framer Motion
  server/   Express TypeScript API, Coral integration, Claude streaming
packages/
  shared/   validation and SQL guard helpers
  types/    shared product contracts
  ui/       shared UI utilities
infra/      deployment config
```

## Quickstart

```bash
cd /Users/prii/Desktop/IncisorAI
corepack enable
pnpm install
cp .env.example .env
pnpm dev
```

Open:

- Web: http://localhost:3000
- API health: http://localhost:4000/api/health

## Environment

```bash
ANTHROPIC_API_KEY=          # enables Claude Sonnet RCA streaming
CORAL_SQL_ENDPOINT=         # optional Coral MCP SQL bridge
CORAL_API_KEY=              # optional Coral bearer token
DATABASE_URL=file:./incisor.db
WEB_ORIGIN=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
```

No keys are required for the local MVP. Seeded SQLite data exercises the same API and UI flows.

## API

- `GET /api/incidents` returns active incident summaries.
- `GET /api/incidents/:id/correlate` joins commits, alerts, Slack messages, metrics, and source health.
- `POST /api/rca/generate` streams markdown RCA output.
- `POST /api/sql/query` executes safe read-only SQL.
- `GET /api/sql/schema` returns schema explorer metadata.

## Deployment

### Frontend on Vercel

Set `NEXT_PUBLIC_API_URL` to the Railway API URL, then deploy `apps/web` with the included `vercel.json`.

### Backend on Railway

Create a Railway service from the repo and use `infra/railway.json` or the `apps/server/Dockerfile`. Set:

```bash
NODE_ENV=production
WEB_ORIGIN=https://your-vercel-domain.vercel.app
ANTHROPIC_API_KEY=...
CORAL_SQL_ENDPOINT=...
CORAL_API_KEY=...
```

## Docker

```bash
cp .env.example .env
docker compose up --build
```

## Notes

The UI intentionally follows a dense command-center pattern rather than a marketing layout: compact tables, source evidence panels, animated transitions, fast filters, and direct investigation actions.

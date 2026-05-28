<p align="center">
  <h1 align="center">🦷 IncisorAI</h1>
  <p align="center"><strong>Autonomous AI SRE Agent — Incident Intelligence, Powered by Coral</strong></p>
  <p align="center">
    <em>Built for the Coral Hackathon · Track 1: Build an Enterprise Agent</em>
  </p>
</p>

---

## 🧠 What is IncisorAI?

IncisorAI is an **Autonomous AI Site Reliability Engineering (SRE) Agent** that unifies your entire incident management stack into a single intelligent command mesh.

When a production incident hits, engineers waste the first 30 minutes context-switching between Sentry, GitHub, Kubernetes, Slack, PagerDuty, and Datadog. IncisorAI eliminates that by correlating data from **all of these sources in real time** through **Coral**, performing instant Root Cause Analysis, and taking autonomous remediation actions — all from a single chat interface.

**Zero external AI API costs.** IncisorAI runs a fully offline, custom-built NLP engine for SQL generation and RCA — no LLM round-trips, no API keys burned.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        IncisorAI Monorepo                          │
├─────────────────────────┬───────────────────────────────────────────┤
│   apps/web              │   apps/server                            │
│   Next.js 14 Frontend   │   Express + TypeScript Backend           │
│   ├─ Dashboard          │   ├─ REST API (incidents, sql, rca, chat)│
│   ├─ Incident Detail    │   ├─ CoralService (CLI + Remote bridge)  │
│   ├─ SQL Playground     │   ├─ NlpEngine (offline NLP→SQL + RCA)  │
│   └─ Agent Chat         │   ├─ ChatNlpService (intent classifier)  │
│                         │   ├─ KubernetesService (k8s integration) │
│                         │   ├─ SentryService (stack trace fetching)│
│                         │   ├─ PineconeService (vector memory)     │
│                         │   ├─ LinearService (ticket creation)     │
│                         │   ├─ AnomalyWatcherService (SSE)         │
│                         │   └─ SQLite + MemoryCache                │
├─────────────────────────┴───────────────────────────────────────────┤
│   packages/                                                        │
│   ├─ types/    Shared TypeScript contracts                         │
│   ├─ shared/   SQL guard, validation helpers                       │
│   └─ ui/       Shared UI utilities                                 │
├─────────────────────────────────────────────────────────────────────┤
│   External Data Sources (via Coral CLI)                            │
│   GitHub · Slack · PagerDuty · Sentry · Datadog · Buildkite        │
└─────────────────────────────────────────────────────────────────────┘
```

---

## ✨ Features

### 🤖 AI Agent Chat (10+ Autonomous Actions)

The agent chat interface classifies user intent and dispatches to specialized handlers — no prompt engineering needed. Just type naturally.

| Prompt | What It Does |
|--------|-------------|
| `"What's the current incident status?"` | Returns a severity breakdown with open/investigating/mitigated/resolved counts |
| `"Run root cause analysis on the latest incident"` | Cross-correlates commits, alerts, Slack messages, and metrics to produce a full RCA report |
| `"Scan for bad deploys and anomalies"` | Proactively finds high-risk commits correlated with active critical alerts |
| `"Fetch the latest stack trace"` | Pulls the latest unresolved exception from Sentry with full stack trace and code context |
| `"Search memory: Have we seen this before?"` | Queries Pinecone vector database for similar historical incidents with resolution notes |
| `"File a ticket for this incident"` | Auto-drafts a Linear ticket with incident context and RCA summary |
| `"Declare a war room"` | Creates a Slack incident channel and posts the RCA summary |
| `"Show me recent commits from GitHub"` | Queries live GitHub data through Coral CLI |
| `"Show kubernetes pod status"` | Lists pods with status, restart counts, and namespace from a live or mock K8s cluster |
| `"Check source health"` | Reports latency and connectivity status for all integrated data sources |

### 📊 Live Dashboard

- **Real-time incident table** with auto-refresh (25s polling)
- **Search & filter** by title, service, or owner
- **KPI cards**: critical incident count, total occurrences, median API latency
- **Alert velocity chart** (Recharts AreaChart, 15-min bucket grouping)
- **Pinned widgets** — save custom SQL queries as dashboard cards

### 🔍 Incident Detail & Correlation

- **Multi-source correlation graph** — visual hub-and-spoke diagram connecting GitHub, Sentry, PagerDuty, Datadog, and Slack
- **Dynamic SVG bezier curves** — computed from real DOM positions via `useLayoutEffect` + `ResizeObserver`
- **Confidence scoring** — `riskScore × 0.55 + sourceCoverage × 0.45`
- **Suspected commits** — with SHA, message, author, repo, deploy time, and risk percentage
- **Alert timeline** — chronological timeline with source badges
- **Slack context** — related Slack messages with sentiment analysis
- **Metric anomalies** — observed vs. baseline with units
- **AI RCA generation** — streaming Markdown output with copy-to-clipboard and download as `.md`

### 🗄️ SQL Playground

- **CodeMirror SQL editor** with syntax highlighting, line numbers, and auto-completion
- **NLP-to-SQL copilot** — type natural language, get safe SQL (fully offline, zero cost)
- **Smart query routing** — `github.*`, `slack.*`, `pagerduty.*` queries route to Coral CLI; local tables route to SQLite
- **Schema explorer** — expandable sidebar showing all tables (local + Coral virtual) with column types
- **Expandable row details** — click any row to see all fields in a searchable card grid
- **Query history** — stores last 6 queries for quick re-execution
- **Loading animation** — spinner on the Run button and results area during query execution
- **Read-only enforcement** — only `SELECT`/`WITH` allowed; destructive SQL blocked server-side

### 🧠 NLP Engine (Fully Offline, Zero Cost)

- **Natural language → SQL compilation** — parses tables from dynamic schemas, extracts columns, builds WHERE/ORDER/LIMIT clauses
- **Smart table matching** — fuzzy-matches table names with namespace boosting (e.g., "github commits" → `github.commits`)
- **Automatic column selection** — selects essential columns for GitHub tables instead of dumping 128+ raw API fields
- **Filter generation** — parses `>`, `<`, `=`, `is`, `equals`, `greater than`, `less than` into WHERE conditions
- **Dynamic owner/repo defaults** — auto-supplies `owner` and `repo` filters for GitHub queries
- **SRE heuristics** — maps severity keywords (critical/high/medium/low) directly to WHERE clauses
- **Streaming RCA** — generates structured Markdown RCA from correlation data — fully template-driven

### 🐚 Coral CLI Integration

- **Dynamic path resolution** — searches multiple candidate paths for `coral.exe`
- **`execFile` (not `exec`)** — handles paths with spaces, prevents shell injection
- **JSON output parsing** — runs `coral sql --format json <query>` and parses stdout
- **AbortController timeout** — per-query timeout support
- **Virtual table schema discovery** — queries `information_schema.columns` for all Coral sources
- **Graceful fallback** — if Coral CLI is unavailable, falls back to local SQLite silently

### 🔌 Integrations

| Integration | Capability |
|-------------|-----------|
| **Coral CLI** | SQL queries against GitHub, Slack, PagerDuty, Sentry, Datadog, Buildkite |
| **Kubernetes** | List pods, restart pods (live cluster or mock) |
| **Sentry** | Fetch latest unresolved issues with full stack traces; auto-bootstrap test errors |
| **Pinecone** | Vector similarity search for historical incident resolution patterns |
| **Linear** | Auto-create bug tickets with RCA context |
| **Slack** | Create incident war room channels and post RCA summaries |
| **GitHub** | Revert commits via automated PR creation (live GitHub API) |

### 🔒 Security

- **SQL injection prevention** — `assertSafeSql()` blocks all non-SELECT/WITH queries
- **Destructive SQL blocking** — regex blocks INSERT, UPDATE, DELETE, DROP, ALTER, TRUNCATE, CREATE, REPLACE, ATTACH, DETACH, VACUUM, PRAGMA, GRANT, REVOKE
- **Multi-statement blocking** — only one SQL statement per execution
- **Comment stripping** — removes `--` comments before validation
- **Input validation** — Zod schemas validate all API inputs
- **Incident ID sanitization** — regex-restricted to `[a-zA-Z0-9-_:.]`
- **Rate limiting** — configurable request rate limiting via `express-rate-limit`
- **Helmet** — HTTP security headers

---

## 🛠️ Tech Stack

### Frontend (`apps/web`)

| Technology | Purpose |
|-----------|---------|
| Next.js 14 (App Router) | React framework with SSR |
| Tailwind CSS | Utility-first styling |
| TanStack Query | Server state management with auto-refresh |
| Framer Motion | Page transitions, animations, pulsing rings |
| Recharts | Dashboard charts (AreaChart, BarChart) |
| CodeMirror | SQL editor with syntax highlighting |
| Lucide React | Icon system |
| Sonner | Toast notifications |
| React Markdown | RCA report rendering |
| Sentry React SDK | Error monitoring |

### Backend (`apps/server`)

| Technology | Purpose |
|-----------|---------|
| Express | HTTP API framework |
| TypeScript | End-to-end type safety |
| SQLite (LibSQL) | Local incident database |
| Zod | Runtime schema validation |
| `@kubernetes/client-node` | Kubernetes API integration |
| `@pinecone-database/pinecone` | Vector database SDK |
| Coral CLI | Unified data source querying |
| Nanoid | ID generation |
| Helmet | Security headers |
| express-rate-limit | Request rate limiting |

### Shared (`packages/`)

| Package | Purpose |
|---------|---------|
| `@incisor/types` | Shared TypeScript contracts (Incident, CorrelationData, SqlResult, etc.) |
| `@incisor/shared` | SQL guard helpers (`assertSafeSql`), validation utilities |
| `@incisor/ui` | Shared UI utilities |

---

## 🗂️ Project Structure

```
IncisorAI/
├── apps/
│   ├── web/                    # Next.js 14 frontend
│   │   ├── app/                # App Router pages
│   │   ├── components/
│   │   │   ├── chat/           # Agent chat interface (ChatPage.tsx)
│   │   │   ├── sql/            # SQL Playground (SqlPlayground.tsx)
│   │   │   ├── dashboard/      # Dashboard components
│   │   │   └── incidents/      # Incident detail & correlation views
│   │   └── lib/                # API client, utilities
│   └── server/                 # Express TypeScript backend
│       └── src/
│           ├── config/         # Environment config (env.ts)
│           ├── db/             # SQLite client & seed data
│           ├── routes/         # API route handlers
│           │   ├── chat.ts     # Chat, actions, SSE events
│           │   ├── rca.ts      # RCA generation
│           │   └── sql.ts      # SQL playground endpoints
│           └── services/
│               ├── ai/         # NlpEngine, ChatNlpService, AnomalyWatcher
│               ├── cache/      # In-memory cache with deduplication
│               ├── coral/      # CoralService, CoralSyncService
│               ├── integrations/ # Sentry, Pinecone, Linear services
│               └── k8s/        # Kubernetes service
├── packages/
│   ├── types/                  # Shared TypeScript types
│   ├── shared/                 # SQL guard & validation helpers
│   └── ui/                     # Shared UI utilities
├── infra/                      # Deployment configs
├── docker-compose.yml          # Two-service Docker deployment
├── .env.example                # Environment variable template
└── package.json                # pnpm workspace root
```

---

## 🚀 Quickstart

### Prerequisites

- **Node.js** ≥ 18
- **pnpm** ≥ 9 (via `corepack enable`)
- **Coral CLI** (`coral.exe`) — place in the project root for live data source queries (optional)

### Setup

```bash
# Clone the repository
git clone https://github.com/harshhhuu/Incisor-AI.git
cd Incisor-AI

# Enable pnpm
corepack enable

# Install dependencies
pnpm install

# Copy environment config
cp .env.example .env

# Start development servers (frontend + backend)
pnpm dev
```

### Access

| Service | URL |
|---------|-----|
| **Web App** | http://localhost:3000 |
| **API Server** | http://localhost:4000 |
| **Health Check** | http://localhost:4000/api/health |

> **No API keys are required for the local demo.** The seeded SQLite database exercises all API and UI flows. Add real keys in `.env` to connect to live services.

---

## ⚙️ Environment Variables

```bash
# Core
NODE_ENV=development
PORT=4000
WEB_ORIGIN=http://localhost:3000
DATABASE_URL=file:./incisor.db

# Coral Integration (optional)
CORAL_SQL_ENDPOINT=              # Remote Coral MCP SQL bridge
CORAL_API_KEY=                   # Coral bearer token

# Live Integrations (optional — all fall back to mock mode)
GITHUB_PAT=                      # GitHub Personal Access Token (for revert PRs)
SLACK_BOT_TOKEN=                 # Slack Bot Token (for war room channels)
LINEAR_API_KEY=                  # Linear API Key (for ticket creation)
SENTRY_API_KEY=                  # Sentry Auth Token (for stack trace fetching)
PINECONE_API_KEY=                # Pinecone API Key (for vector memory search)

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=120

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:4000
```

---

## 📡 API Reference

### Incidents

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/incidents` | List all active incidents (severity, status, occurrences) |
| `GET` | `/api/incidents/:id/correlate` | Deep correlation: commits, alerts, Slack messages, metrics, source health |

### RCA

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/rca/generate` | Stream a Markdown Root Cause Analysis report |

### SQL Playground

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/sql/query` | Execute safe read-only SQL (auto-routes to Coral CLI or SQLite) |
| `GET` | `/api/sql/schema` | Schema explorer metadata (local + Coral virtual tables) |
| `POST` | `/api/sql/copilot` | NLP-to-SQL generation (offline, zero cost) |

### Agent Chat

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Send a message — returns text + optional generative UI card |

### Actions

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/actions/declare-incident` | Create a Slack war room channel |
| `POST` | `/api/actions/revert-commit` | Create a GitHub revert PR |
| `POST` | `/api/actions/k8s/restart-pod` | Restart a Kubernetes pod |
| `POST` | `/api/actions/linear/create-ticket` | Create a Linear bug ticket |
| `POST` | `/api/actions/pin-widget` | Pin a SQL query as a dashboard widget |
| `DELETE` | `/api/actions/unpin-widget/:id` | Remove a pinned widget |
| `GET` | `/api/actions/widgets` | List all pinned widgets |

### Events (SSE)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/events/anomalies` | Server-Sent Events stream for real-time anomaly alerts |

---

## 🗄️ SQL Playground — Example Queries

### NLP-to-SQL (type in the "Create" bar)

| Natural Language | Generated SQL |
|-----------------|---------------|
| `show me all critical incidents` | `SELECT * FROM incidents WHERE severity = 'critical';` |
| `show me github repos` | `SELECT id, name, full_name, description, ... FROM github.repositories WHERE owner__login = 'harshhhuu' LIMIT 5;` |
| `show me recent commits from github` | `SELECT sha, commit__message, author__login, commit__author__date FROM github.commits WHERE owner = 'harshhhuu' AND repo = 'Incisor-AI' ORDER BY commit__author__date DESC LIMIT 5;` |
| `list high severity incidents` | `SELECT * FROM incidents WHERE severity = 'high';` |

### Direct SQL (paste in editor)

```sql
-- Cross-source incident correlation
SELECT i.id, i.title, i.severity, i.service, c.sha, c.risk_score
FROM incidents i
LEFT JOIN commits c ON c.incident_id = i.id
ORDER BY i.last_seen DESC;

-- All open incidents
SELECT * FROM incidents WHERE status = 'open';

-- Live GitHub repos (via Coral CLI)
SELECT id, name, full_name, description, stargazers_count, language
FROM github.repositories
WHERE owner__login = 'harshhhuu' LIMIT 5;
```

---

## 🐳 Docker

```bash
cp .env.example .env
docker compose up --build
```

This starts two services:
- **server** (Express API) on port `4000`
- **web** (Next.js) on port `3000`

SQLite data is persisted via a Docker volume.

---

## ☁️ Deployment

### Frontend → Vercel

Set `NEXT_PUBLIC_API_URL` to your backend URL, then deploy `apps/web` with the included `vercel.json`.

### Backend → Railway

Create a Railway service from the repo using `infra/railway.json` or `apps/server/Dockerfile`. Set:

```bash
NODE_ENV=production
WEB_ORIGIN=https://your-vercel-domain.vercel.app
CORAL_SQL_ENDPOINT=...
CORAL_API_KEY=...
```

---

## 🎨 Design Philosophy

The UI follows a **dense command-center aesthetic** — not a marketing landing page. It features:

- **Glassmorphism sidebar** with accent glow and Coral status indicator
- **Mesh gradient background** (green/purple radial gradient)
- **Framer Motion animations** — page entrances, hover effects, pulsing rings
- **Color-coded severity badges** — critical (rose), high (amber), medium (emerald), low (slate)
- **Sonner toast notifications** for all async operations
- **Dark mode first** — designed for the war-room engineer mindset

---

## 📊 Summary

| Metric | Value |
|--------|-------|
| **Pages** | 4 (Dashboard, Incident Detail, SQL Playground, Agent Chat) |
| **API Endpoints** | 13 |
| **Agent Chat Actions** | 10+ (RCA, anomaly scan, war room, stack trace, memory search, tickets, pod restart, query, status, source health) |
| **Data Sources** | 7+ (GitHub, Sentry, Slack, PagerDuty, Datadog, Kubernetes, Pinecone) |
| **Coral Virtual Tables** | 12 (github.commits/issues/pulls/repos/repositories/user_repos, slack.channels/messages/users, pagerduty.incidents, sentry.issues, buildkite.builds) |
| **External AI API Cost** | **$0** — fully offline NLP engine |

---

## 👥 Team

Built for the **Coral Hackathon** by team IncisorAI.

---

## 📄 License

This project was built for the Coral Hackathon and is provided as-is for demonstration purposes.

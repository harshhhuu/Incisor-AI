# IncisorAI — Complete Feature Inventory

## Architecture Overview

```mermaid
graph LR
    subgraph Frontend["Next.js Frontend :3000"]
        D[Dashboard]
        ID[Incident Detail]
        SQL[SQL Playground]
    end

    subgraph Backend["Express Backend :4000"]
        API[REST API]
        CS[CoralService]
        AI[ClaudeService / NLP Engine]
        MC[MemoryCache]
        DB[(SQLite / LibSQL)]
    end

    subgraph External["Coral CLI"]
        GH[GitHub]
        SL[Slack]
        PD[PagerDuty]
        SE[Sentry]
        DD[Datadog]
        BK[Buildkite]
    end

    D --> API
    ID --> API
    SQL --> API
    API --> CS
    API --> AI
    CS --> MC
    CS --> DB
    CS --> External
```

---

## 🏠 1. Live Dashboard (`/`)

| Feature | Detail |
|---|---|
| **Real-time incident table** | Fetches incidents from API, auto-refreshes every 25 seconds |
| **Search/filter** | Instant client-side filter by title, service, or owner |
| **Refresh button** | Manual refetch with animated spinner |
| **Critical incidents counter** | Live count derived from `severity === "critical"` |
| **Total occurrences counter** | Live sum of all incident occurrences |
| **Median API latency card** | Tracks real `performance.now()` on every fetch, computes rolling median of last 20 calls |
| **Alert velocity chart** | Recharts `AreaChart` — groups incidents by `lastSeen` timestamps into 15-min buckets, fully live |
| **Navigate to investigate** | Each row links to `/incidents/:id` for deep investigation |

---

## 🔍 2. Incident Detail & Correlation (`/incidents/:id`)

| Feature | Detail |
|---|---|
| **Multi-source correlation graph** | Visual hub-and-spoke diagram: GitHub, Sentry, PagerDuty, Datadog, Slack → central EVENTS circle |
| **Dynamic SVG connecting lines** | Uses `useRef` + `useLayoutEffect` + `ResizeObserver` to compute real DOM positions for animated bezier curves |
| **Pulsing animation** | Center EVENTS node has a pulsing ring animation (Framer Motion) |
| **Confidence score** | Calculated from `riskScore * 0.55 + sourceCoverage * 0.45` across all correlated sources |
| **Suspected commits panel** | Lists correlated Git commits with SHA, message, author, repo, deploy time, and risk % |
| **Alert timeline** | Chronological timeline with source badges (Sentry, PagerDuty, Datadog) and timestamps |
| **Slack context panel** | Shows related Slack messages with channel, author, timestamp, and sentiment |
| **Metric anomalies grid** | Displays observed vs. baseline metrics with units (e.g., p95 latency, error rate) |
| **AI RCA report generation** | Streams a full Root Cause Analysis report — rendered as live Markdown |
| **RCA copy to clipboard** | One-click copy of generated RCA markdown |
| **RCA download as `.md`** | Download generated RCA as a markdown file |

---

## 🗄️ 3. SQL Playground (`/sql`)

| Feature | Detail |
|---|---|
| **CodeMirror SQL editor** | Full SQL syntax highlighting, line numbers, auto-completion |
| **Read-only enforcement** | Only `SELECT`/`WITH` queries allowed; destructive SQL (INSERT, DROP, etc.) blocked server-side |
| **AI SQL copilot** | Natural language → SQL generation (fully local NLP engine, zero API cost) |
| **Smart query routing** | Queries targeting `github.*`, `slack.*`, `pagerduty.*`, etc. route to Coral CLI; local tables route to SQLite |
| **Schema explorer** | Expandable sidebar showing all tables with column names and types (both SQLite and Coral virtual tables) |
| **Column overview strip** | Shows all available columns as pill badges (green = visible in table, grey = hidden, expandable) |
| **Expandable row details** | Click any row to expand a searchable card grid of all fields — eliminates horizontal scrolling |
| **Field search/filter** | Real-time search within expanded row fields by key or value |
| **Query history** | Stores last 6 queries, click to re-load into the editor |
| **Result metadata** | Shows row count, execution duration (ms), and cached/fresh status |
| **Query caching** | Results are cached server-side for 30 seconds with deduplication |

---

## 🧠 4. AI / NLP Engine (Zero-Cost, Fully Offline)

| Feature | Detail |
|---|---|
| **Natural language → SQL** | Custom semantic SQL compiler: parses tables from schema, extracts columns, builds WHERE/ORDER/LIMIT clauses |
| **Table detection** | Fuzzy-matches table names from prompt against all available schemas (local + Coral) |
| **Column extraction** | Detects column names mentioned in the prompt and builds `SELECT` fields |
| **Filter generation** | Parses `>`, `<`, `=`, `is`, `equals`, `greater than`, `less than` into WHERE conditions |
| **Smart defaults** | Auto-adds `owner` and `repo` for `github.commits` queries |
| **Order clause** | Detects "latest", "recent", "newest" → adds `ORDER BY` on timestamp columns |
| **Limit protection** | Auto-limits remote Coral queries to 5 rows to prevent API overload |
| **RCA report generator** | Builds structured Markdown RCA from correlation data — fully template-driven, no external AI |

---

## 🐚 5. Coral CLI Integration

| Feature | Detail |
|---|---|
| **Dynamic path resolution** | Searches multiple candidate paths for `coral.exe` (workspace root, cwd, parent dir, absolute fallback) |
| **execFile (not exec)** | Uses `execFileAsync` — handles paths with spaces, prevents shell injection |
| **JSON output parsing** | Runs `coral sql --format json <query>` and parses stdout |
| **Timeout support** | AbortController-based timeout per query |
| **Virtual table schema discovery** | Queries `information_schema.columns` for Coral sources: `github.commits`, `github.issues`, `github.pulls`, `github.repos`, `slack.channels`, `slack.messages`, `slack.users`, `pagerduty.incidents`, `sentry.issues`, `buildkite.builds` |
| **Graceful fallback** | If Coral CLI is unavailable, falls back to local SQLite silently |

---

## 🔒 6. Security & Safety

| Feature | Detail |
|---|---|
| **SQL injection prevention** | `assertSafeSql()` blocks all non-SELECT/WITH queries |
| **Destructive SQL blocking** | Regex blocks: INSERT, UPDATE, DELETE, DROP, ALTER, TRUNCATE, CREATE, REPLACE, ATTACH, DETACH, VACUUM, PRAGMA, GRANT, REVOKE |
| **Multi-statement blocking** | Only one SQL statement per execution allowed |
| **Comment stripping** | Removes `--` comments before validation |
| **Input validation** | Zod schemas validate all API inputs (incident IDs, SQL queries, RCA requests) |
| **Incident ID sanitization** | Regex-restricted to `[a-zA-Z0-9-_:.]` characters only |
| **Error handling middleware** | Global Express error handler with structured error responses |

---

## 🏗️ 7. Infrastructure & DevOps

| Feature | Detail |
|---|---|
| **Monorepo (pnpm workspaces)** | `apps/server`, `apps/web`, `packages/types`, `packages/shared`, `packages/ui` |
| **Docker Compose** | Two-service deployment: `server` (Express) + `web` (Next.js) |
| **Persistent volumes** | SQLite database persisted via Docker volume |
| **Environment config** | `.env` with `DATABASE_URL`, `CORAL_SQL_ENDPOINT`, `CORAL_API_KEY`, `GITHUB_TOKEN` |
| **TypeScript throughout** | Strict types shared across frontend and backend via `@incisor/types` |

---

## 🎨 8. UI/UX Design

| Feature | Detail |
|---|---|
| **Glassmorphism sidebar** | Sticky sidebar with glass effect, accent glow, and Coral online status indicator |
| **Mesh gradient background** | Subtle green/purple radial gradient across the app |
| **Framer Motion animations** | Page entrance animations, hover effects, expand/collapse transitions, pulsing rings |
| **Tailwind CSS** | Utility-first styling with custom design tokens |
| **Responsive layout** | Grid-based layouts that adapt from mobile to desktop |
| **Sonner toast notifications** | Success/error notifications for all async operations |
| **Badge system** | Color-coded severity badges: critical (rose), high (amber), medium (emerald), low (slate) |

---

## 📊 Summary Stats

| Metric | Count |
|---|---|
| **Pages** | 3 (Dashboard, Incident Detail, SQL Playground) |
| **API Endpoints** | 5 (incidents, correlate, sql/query, sql/schema, sql/copilot, rca/generate) |
| **Data Sources** | 6+ (Sentry, GitHub, PagerDuty, Datadog, Slack, Coral/SQLite) |
| **External API costs** | **$0** (fully local NLP + RCA) |
| **Coral Virtual Tables** | 10 (github.commits/issues/pulls/repos, slack.channels/messages/users, pagerduty.incidents, sentry.issues, buildkite.builds) |

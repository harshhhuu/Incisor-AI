# Finish IncisorAI Hackathon MVP

The goal is to take the current IncisorAI scaffolding and drive it to completion according to the "48h Sprint Plan" defined in the Master Blueprint (`coral.html`). While much of the foundational scaffolding (monorepo, Express API, Next.js frontend, SQLite fallback) is present, we need to finalize the integration, build the custom connector, refine the AI RCA prompt, and polish the UI for the final demo.

## User Review Required

> [!IMPORTANT]
> **API Keys & Environment:** To test the full power of the app, we need the `ANTHROPIC_API_KEY` for Claude RCA streaming. Will you provide this via `.env`, or should we continue relying strictly on local mockups/fallbacks for the RCA as well?
> 
> **Coral MCP Configuration:** Are we aiming to test a live `CORAL_SQL_ENDPOINT` during this session, or should we stick to the local SQLite fallback (the "Safe SQL playground") for the demo? 

## Open Questions

1. Do you want to prioritize the **Buildkite Custom Connector** (Phase 4 bonus points) right away, or focus on getting the frontend completely bug-free and polished first?
2. Are there any specific visual or thematic changes you'd like to make to the UI beyond what's currently scaffolded, to ensure it hits that "Premium Dark Mode" aesthetic?

## Proposed Changes

### 1. System Audit & E2E Validation
- **Action:** Run `pnpm install` and `pnpm dev` to start the web and server workspaces.
- **Goal:** Identify and fix any immediate TypeScript errors, hydration mismatches, or broken API routes in the existing scaffolding. 
- **Files:** Various across `apps/web` and `apps/server` as errors are discovered.

### 2. Buildkite Custom Connector (Phase 4 Bonus)
- **Action:** Create a custom Coral connector for Buildkite (as outlined in the blueprint).
- **Files:**
  #### [NEW] `packages/shared/buildkite-connector.yaml`
  - Defines the YAML spec for `coral source add --file`.

### 3. Claude AI Prompt Engineering
- **Action:** Review and refine the prompt logic used in the RCA generation endpoint.
- **Goal:** Ensure the AI output is highly structured, reads like a professional post-mortem, and effectively correlates the 5 distinct data sources (commits, metrics, alerts, slack, errors).
- **Files:** 
  #### [MODIFY] `apps/server/src/routes/rca.ts` (or relevant RCA service file)
  - Tune the Anthropic prompt.
  - Verify SSE (Server-Sent Events) streaming logic works seamlessly with the frontend hook (`useRcaStream`).

### 4. Frontend Polish & "Wow Factor"
- **Action:** Enhance the UI using Tailwind, Framer Motion, and shadcn/ui.
- **Goal:** Make sure the interactive components (CodeMirror SQL editor, Correlation Tabs, Incident list) have micro-animations, glassmorphism, and a premium dark-mode aesthetic. 
- **Files:**
  #### [MODIFY] `apps/web/components/dashboard/DashboardPage.tsx`
  #### [MODIFY] `apps/web/components/correlation/CorrelationPanel.tsx` (if present)
  #### [MODIFY] `apps/web/components/sql/SqlPlayground.tsx`

### 5. Deployment Readiness
- **Action:** Verify Docker, Vercel, and Railway configurations.
- **Goal:** Ensure the app is ready for a 1-click deploy.
- **Files:**
  #### [MODIFY] `infra/railway.json` or `apps/server/Dockerfile` (Review configuration)
  #### [MODIFY] `apps/web/vercel.json` (Review configuration)

## Verification Plan

### Automated Tests
- Run `pnpm typecheck` to ensure no typing regressions.

### Manual Verification
1. Launch the app locally at `http://localhost:3000`.
2. Click on a simulated incident in the dashboard.
3. Verify the Correlation Panel populates with mock data from SQLite (or real data if MCP is configured).
4. Click "Generate RCA" and watch the markdown stream in real-time.
5. Execute a custom query in the SQL Playground (e.g., `SELECT * FROM sentry.errors`).

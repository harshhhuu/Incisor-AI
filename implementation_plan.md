# Architectural Plan: Real-Time Live API Integration

Integrate the "IncisorAI" system with live GitHub and Slack APIs, replace mock data with dynamic SQL time bounds and aggressive 10-second polling, and upgrade the Generative UI cards to display live clickable links and premium micro-interactions.

---

## Mandates to Address

### Mandate 1: True Real-Time Incident Stream
- **Frontend Refactor**: Update the React Query incident fetcher hook in [DashboardPage.tsx](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/web/components/dashboard/DashboardPage.tsx) to poll every 10 seconds (`refetchInterval: 10_000`).
- **Backend Cache Bypassing**: Add a `bypassCache` option to `coralService.executeQuery` to disable deduplication for real-time queries.
- **Dynamic Time Bounds**: Refactor `listIncidents` in [CoralService.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/services/coral/CoralService.ts) to execute a live SQL query with time-bounded filters (`last_seen > datetime('now', '-2 hours')`). We will include fallback filters for active seeded mock incidents so that the dashboard still functions out-of-the-box before real-time alerts stream in.
- **Sentry Live Webhook**: Add a `POST /api/incidents/sentry` webhook in [incidents.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/routes/incidents.ts) to allow triggering new live incidents dynamically.

### Mandate 2: Executable "Auto-Revert" (GitHub API)
- **Git Database Revert Pattern**: Refactor `POST /api/actions/revert-commit` in [chat.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/routes/chat.ts) using the native `fetch` API and a `GITHUB_PAT`.
- **API Flow**:
  1. Retrieve target commit info (changed files, parent commit `sha`).
  2. Create a revert branch (`refs/heads/revert-{sha}`) based on the default branch head.
  3. Fetch parent file contents and write them back as revert changes (handles file modifications, additions, and deletions cleanly).
  4. Create a Pull Request against the default branch.
  5. Automatically update the incident status to `"mitigated"`.
  6. Return the live `html_url` of the newly created PR.

### Mandate 3: Executable "War Room" (Slack API)
- **Slack WebClient Wrapper**: Implement a high-integrity, zero-dependency `SlackWebClient` class mapping to official `@slack/web-api` call patterns to work seamlessly under hackathon network constraints.
- **API Flow**:
  1. Parse/normalize the channel name (ensure strict Slack constraints: lowercase, alphanumeric/hyphens, length < 80, no `#` prefix during creation).
  2. Call `conversations.create` to create a real channel.
  3. Call `chat.postMessage` to post the generated RCA summary into the channel.
  4. Return the Slack Redirect URL (`https://slack.com/app_redirect?channel={channelId}`).

### Mandate 4: Live UI Feedback Loop (Generative UI)
- **Loading State & Interactive Success Links**: Refactor the Generative UI Action Cards in [ChatPage.tsx](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/web/components/chat/ChatPage.tsx):
  - **`WarRoomActionCard`**: Add custom spinner animations during channel creation. When successful, present a highly stylized, glowing link/button pointing directly to the live Slack channel.
  - **`RevertCommitCard`**: Add loader overlays during branch/PR creation. On success, show an action button pointing to the live GitHub Pull Request.

---

## User Review Required

> [!IMPORTANT]
> **Environment Variables Setup**:
> To make these endpoints fully functional against live APIs, you must define the following in your `.env` file:
> ```bash
> GITHUB_PAT=ghp_yourPersonalAccessToken
> SLACK_BOT_TOKEN=xoxb-yourSlackBotToken
> ```
> If these variables are not set, the API routes will throw a descriptive error explaining exactly what is missing and how to configure it, ensuring a pristine developer experience.

---

## Open Questions

> [!NOTE]
> **Slack Workspace Redirect Domain**:
> For the Slack Redirect URL, we use standard redirect patterns: `https://slack.com/app_redirect?channel={channelId}` which redirects users directly inside their desktop app or web browser to the correct workspace and channel automatically. Does this fit your environment, or do you have a custom subdomain (e.g. `your-workspace.slack.com`) you would prefer?

---

## Proposed Changes

### Backend Components

#### [MODIFY] [CoralService.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/services/coral/CoralService.ts)
- Add a third parameter `bypassCache = false` to `executeQuery(query, timeoutMs, bypassCache)`. If `bypassCache` is true, set the cache TTL to `0` (avoiding caching altogether).
- Refactor `listIncidents` to use a dynamic SQLite datetime filter:
  `select id, title, service, severity, status, first_seen as firstSeen, last_seen as lastSeen, occurrences, owner, fingerprint from incidents where datetime(last_seen) > datetime('now', '-2 hours') or status in ('open', 'investigating') order by last_seen desc`
- Query with `bypassCache = true` to force fetch.

#### [MODIFY] [incidents.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/routes/incidents.ts)
- Implement `POST /api/incidents/sentry` to allow direct error ingestion from Sentry, inserting the incident and alert records dynamically into SQLite.

#### [MODIFY] [chat.ts](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/server/src/routes/chat.ts)
- Create a zero-dependency `SlackWebClient` class.
- Rewrite `POST /api/actions/declare-incident` to call Slack, create the channel, post the RCA, and return `channelName` and `url`.
- Rewrite `POST /api/actions/revert-commit` to call GitHub, fetch file diffs, revert files on a new branch, open a PR, mitigate the incident, and return the PR's `url`.

---

### Frontend Components

#### [MODIFY] [DashboardPage.tsx](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/web/components/dashboard/DashboardPage.tsx)
- Change `refetchInterval` in the `incidents` query from `25_000` to `10_000` for aggressive polling.

#### [MODIFY] [ChatPage.tsx](file:///d:/NMIMS%20-%20MCA/Coral%20Hackathon/IncisorAI/apps/web/components/chat/ChatPage.tsx)
- Update `WarRoomActionCard` with loading state feedback and a primary success button that opens the real Slack channel.
- Update `RevertCommitCard` with custom animation and a high-premium button linking to the live GitHub PR page.

---

## Verification Plan

### Automated / Manual Integration Tests
1. **Config Validation**: Attempt to trigger an action without `.env` variables; verify descriptive configuration error.
2. **Sentry Ingestion Verification**:
   Send a mock alert payload to `POST /api/incidents/sentry`:
   ```bash
   curl -X POST http://localhost:4000/api/incidents/sentry -H "Content-Type: application/json" -d "{\"title\":\"Checkout API 500 Spike\",\"service\":\"checkout-api\",\"severity\":\"critical\"}"
   ```
   Verify it shows up on the dashboard within 10 seconds.
3. **Slack War Room**:
   Click "Declare War Room" on a GenUI card. Verify a new channel is created in Slack, the RCA is posted inside it, and clicking the success button opens the Slack app redirecting to that channel.
4. **GitHub Auto-Revert**:
   Click "Auto-Revert" on a suspect bad deploy card. Verify a revert branch is created in the repository, files are committed back to their pre-commit state, a PR is opened, the incident changes to `"mitigated"` on the dashboard, and a direct link opens the live GitHub PR.

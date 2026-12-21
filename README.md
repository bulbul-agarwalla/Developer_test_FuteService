# Project Change Desk

A two-organisation review desk for synthetic real-estate briefs. Design uploads a baseline and revised project briefs (`.txt` or text-based `.pdf`), an AI-assisted comparison identifies structured changes with exact evidence lines, a Reviewer checks and decides on the whole revision, and Marketing and Sales receive alerts for approved changes.

**Live demo:** https://developer-test-futeservice.onrender.com *(Render free tier may take ~50 seconds to wake after inactivity)*  
**Health check:** https://developer-test-futeservice.onrender.com/api/health  
**Backup screenshots:** [Sign in](docs/login.png) · [Pending review](docs/review.png) · [Marketing alerts](docs/alerts.png)

## Tech stack

- **Frontend:** React 19, Vite 8, Lucide React (`client/`)
- **Backend:** Node.js (`>=24.14`, tested on Node 26), Express 5 (`server/`)
- **Database:** Dual-mode — **Neon PostgreSQL** (`pg`, [server/schema.pg.sql](server/schema.pg.sql)) when `DATABASE_URL` is set, with **SQLite** (`node:sqlite`, [server/schema.sql](server/schema.sql)) fallback for local runs and automated tests
- **Document parsing:** Plain UTF-8 `.txt` (up to 16 KB) and text-based `.pdf` extraction via `unpdf` (up to 512 KB)
- **LLM comparison:** OpenAI-compatible Chat Completions adapter (`OPENAI_BASE_URL`), structured JSON output (`strict: true`, `temperature: 0`, `store: false`, 20s timeout) with deterministic diff validation
- **Hosting:** Docker container on **Render** + managed **Neon PostgreSQL**

## Architecture

```text
Browser (React / Vite SPA)
  client/main.jsx -> Login / Desk -> UploadForm (2-box) / Revision (expandable diff)
        |  same-origin JSON via client/api.js
        v
Express API (server/start.js -> server/app.js)
  |-- Auth & sessions (salted scrypt + 8h HttpOnly/SameSite=Strict cookie)
  |-- Tenant & role guard (/api/projects/:project scoped by req.user.org)
  |-- Health endpoint (GET /api/health -> DB check + Neon config flags)
  |-- Document & AI pipeline (server/comparison.js)
  |     |-- TXT / PDF text extraction (unpdf) + strict line parser
  |     |-- Deterministic diff() -> exact old/new values & evidence lines
  |     |-- OpenAI-compatible LLM (department routing + suggested action)
  |     `-- Fail-closed validate() guard (blocks hallucinated/omitted diffs)
  `-- Database adapter (server/database.js)
        |-- DATABASE_URL set  -> Neon PostgreSQL (server/schema.pg.sql)
        `-- Local / tests     -> SQLite in DATA_DIR (server/schema.sql)
```

## Run locally

Use Node `>=24.14` (tested on Node 26). In a fresh checkout:

```sh
npm ci
(umask 077 && node -e "console.log('DEMO_PASSWORD='+require('node:crypto').randomBytes(24).toString('hex'))" >> .env)
npm run build
npm start
```

Open `http://127.0.0.1:3000`. Use the generated `DEMO_PASSWORD` from your local `.env` file for local accounts (SQLite is used automatically if `DATABASE_URL` is unset). Rebuild after client edits and restart after server or `.env` changes.

Never commit `.env`, `.neon`, database files, passwords, or API keys.

## Environment variables

See [.env.example](.env.example) for the full template:

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP listen port (default `3000`) |
| `DATA_DIR` | Directory for local SQLite DB when `DATABASE_URL` is unset (default `data`) |
| `DATABASE_URL` | PostgreSQL connection string (e.g. Neon). Enables Postgres mode automatically |
| `OPENAI_API_KEY` | API key for the OpenAI-compatible Chat Completions endpoint |
| `OPENAI_BASE_URL` | API base URL (default `https://api.openai.com/v1`; set `https://api.groq.com/openai/v1` for Groq) |
| `OPENAI_MODEL` | Model name (default `gpt-4.1-mini`; live deployment uses `openai/gpt-oss-20b` on Groq) |
| `NEON_AI_GATEWAY_TOKEN` / `NEON_AI_GATEWAY_BASE_URL` | Optional fallback AI endpoint if `OPENAI_API_KEY` is unset |
| `DEMO_PASSWORD` | Local-only shared password (ignored when `NODE_ENV=production`) |
| `ALPHA_DESIGNER_PASSWORD`, `ALPHA_REVIEWER_PASSWORD`, `ALPHA_MARKETING_PASSWORD`, `ALPHA_SALES_PASSWORD`, `BETA_REVIEWER_PASSWORD`, `BETA_DESIGNER_PASSWORD` | Individual account passwords required in production (minimum 12 characters each) |

## Seeded accounts

Passwords are injected via environment variables (shared privately for the hosted demo, never committed to Git).

| Account ID | Organisation / Project | Access |
| --- | --- | --- |
| `alpha-designer` | Alpha / Cedar Heights (`A`) | Upload briefs and retry failed comparisons |
| `alpha-reviewer` | Alpha / Cedar Heights (`A`) | Inspect diffs/evidence, approve or reject revisions |
| `alpha-marketing` | Alpha / Cedar Heights (`A`) | Approved feed and Marketing alerts only |
| `alpha-sales` | Alpha / Cedar Heights (`A`) | Approved feed and Sales alerts only |
| `beta-reviewer` | Beta / Maple Court (`B`) | Review Maple Court only (`404` on Project `A`) |
| `beta-designer` | Beta / Maple Court (`B`) | Upload and retry Maple Court briefs |

## Sample documents

- [samples/alpha-v1.txt](samples/alpha-v1.txt) — Cedar Heights baseline (`v1`)
- [samples/alpha-v2.txt](samples/alpha-v2.txt) — Cedar Heights revision (`v2`: facade, clubhouse area, opening date changed)
- [samples/alpha-v3.txt](samples/alpha-v3.txt) — Optional follow-up revision (`v3`: clubhouse area, apartment mix changed vs approved `v2`)
- [samples/beta-v1.txt](samples/beta-v1.txt) — Maple Court baseline (`v1`, auto-seeded)

## Live walkthrough

1. **Architecture & schema:** Open [server/schema.pg.sql](server/schema.pg.sql) (and [server/schema.sql](server/schema.sql)) and trace a request in [server/app.js](server/app.js). Every `/api/projects/:project` route resolves the project ID scoped by the signed-in user's organisation before reading or writing versions.
2. **Upload & AI comparison (`alpha-designer`):** Use the two-box upload UI (`1 · BASELINE BRIEF`, `2 · UPDATED VERSION`) to upload `alpha-v1.txt` and `alpha-v2.txt` (or text-based PDFs). Review the 3 expandable change cards with `Inferred` badges and department tags.
3. **Review & approve (`alpha-reviewer`):** Expand any row to inspect side-by-side `PREVIOUS · v1` vs `UPDATED · v2` evidence lines and the suggested action. Enter a comment and approve. Check **History**.
4. **Department alerts:** Sign in as `alpha-marketing` (**Alerts** shows facade + clubhouse) and `alpha-sales` (**Alerts** shows opening date). Raw brief content and private review comments are stripped server-side for department roles.
5. **Isolation & branding (`beta-reviewer`):** Notice the per-org slate-blue branding (`#1e4d7b` vs Alpha's `#116552`) loaded from `tenants` config in [server/database.js](server/database.js). Visit `/api/projects/A` directly — expect HTTP **`404`** (`{"error":"Project unavailable."}`).
6. **Permission check (`alpha-designer`):** Attempting `POST /api/projects/A/versions/:id/decision` returns HTTP **`403`** (covered by automated test #1).
7. **Live modification idea:** Add a status filter (`All / Baseline / Pending / Approved / Rejected`) to the **Versions** tab in [client/Desk.jsx](client/Desk.jsx).

## Security & workflow invariants

- **Tenant isolation:** Organisations, users, projects, versions, decisions, and alerts are linked by foreign keys. Cross-tenant requests return `404` so project existence is never leaked.
- **Role enforcement:** Server derives roles from the database. Designers cannot approve (`403`); Reviewers cannot upload (`403`); Marketing/Sales only receive `status = 'Approved'` rows without raw `content` or reviewer `comment`.
- **Auth & headers:** Passwords use salted `scrypt` with timing-safe comparison. Sessions are opaque random tokens stored server-side with 8-hour expiry, `HttpOnly`, `SameSite=Strict`, and `Secure` in production. Changing a password and restarting invalidates that user's sessions. `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `application/json` checks on `POST` are enabled.
- **Immutable versions & atomic approvals:** Versions are never overwritten. A partial unique index (`single_pending`) permits only one pending revision per project. A conditional `UPDATE ... WHERE status='Pending' AND changes IS NOT NULL` inside a database transaction prevents double decisions and blocks uncompared approvals; alerts are inserted only on `Approved`.
- **Multi-org reuse:** Onboarding a new organisation only requires adding an entry to the `tenants` array in [server/database.js](server/database.js) (name, project ID/title, roles, optional seed file, `branding.accent`, `branding.tagline`, and `approval.requireComment`). At enterprise scale, move tenant config into a database table with an audited admin service, managed identity, and versioned migrations.

## AI comparison, reliability & cost

- **Hybrid validation:** Deterministic parsing and `diff()` establish exact changed fields and evidence lines. The LLM proposes `department` and `action` using strict JSON Schema (`temperature: 0`, `store: false`, `max_completion_tokens: 1500`, 20-second timeout). Server-side `validate()` rejects missing, duplicated, altered, or invented items (**fail-closed**).
- **Failure handling:** Provider errors, invalid JSON, or timeouts preserve the pending record and display a retry option for the Designer (no silent fallback to offline rules when an API key is configured). Upload + retry are rate-limited to 8 per minute per designer; login is limited to 20 per minute per IP.
- **Approximate API cost:** At typical small-brief sizes (~400–1,000 input tokens, ~500–1,000 output tokens), costs are well under **$0.002 per comparison** on models like `gpt-4.1-mini` (~$0.40/M input, $1.60/M output). Live deployment currently uses **Groq** (`openai/gpt-oss-20b`) via the OpenAI-compatible `OPENAI_BASE_URL` setting. Retries incur separate requests; configure provider budget alerts and distributed rate limiting before production scale.

## Verification

```sh
npm run build
npm test
node tests/browser.js
```

`npm test` runs **5 automated tests** ([tests/workflow.test.js](tests/workflow.test.js)) against ephemeral in-memory SQLite and loopback HTTP:
1. Tenant boundary, authentication, and server-side permission checks (`401` / `404` / `403` / `400`).
2. AI timeout, retry, rejection, approval, department alert routing, and duplicate decision guard (`409`).
3. Anti-hallucination `validate()` guard (fabricated evidence and omitted changes fail closed).
4. OpenAI adapter strict JSON schema request and grounded response handling (mocked `fetch`).
5. Text-based PDF upload extraction and per-org `branding` / `approval` config via `/api/me`.

## Deployment

### Render (Docker) + Neon PostgreSQL

1. Create a **Neon** PostgreSQL database and copy its `DATABASE_URL` (`postgresql://...?sslmode=require`). Tables and seed records initialize automatically on startup from [server/schema.pg.sql](server/schema.pg.sql).
2. Create a **Render Web Service** connected to this repository (branch `main`, Runtime: **Docker**, port `3000`). [Dockerfile](Dockerfile) builds the React bundle into `dist/` and runs the Express server as non-root `node` (UID `1000`).
3. Configure environment variables (`NODE_ENV=production`, `PORT=3000`, `DATABASE_URL`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_API_KEY`, and all 6 individual `*_PASSWORD` variables — without surrounding quotes).
4. Verify `GET /` (`200`), `GET /api/health` (`{"ok":true,"db":"postgres",...}`), and `GET /api/me` (`401`).

### Operational notes

- For outages, inspect Render deploy/runtime logs, Neon compute status, and `GET /api/health`.
- Before horizontal scaling across multiple instances, move the in-memory `busy` comparison lock and rate-limit buckets to a shared store (e.g. Redis) or durable job queue, add versioned DB migrations, row-level security, centralized audit logging, and automated DB backup restore drills.
- For single-instance SQLite Docker hosting instead of Postgres, omit `DATABASE_URL` and mount a writable persistent volume at `/data` owned by UID `1000`.

## Known limitations

- Brief parsing supports the supplied single-field-per-line project templates (`.txt` up to 16 KB, text-based `.pdf` up to 512 KB). Scanned image-only PDFs (OCR) are not supported.
- Only synthetic briefs should be uploaded.
- Per-org `branding` and `approval` settings currently live in config (`tenants` in [server/database.js](server/database.js)) rather than a database-backed admin UI.
- `docs/` backup screenshots were captured prior to the two-box upload and expandable diff UI refinements.
- Render free tier sleeps after inactivity (~50s cold start).

## Disclosures & submission status

- **AI assistance:** AI coding assistants (`Codex` and `Antigravity`) were used for scaffolding, implementation, UI refinements, documentation, and tests, as reflected in Git history.
- **Third-party packages:** `react`, `react-dom`, `express`, `lucide-react`, `pg`, `unpdf`, `@neon/config`, `@neon/env`, `vite`, `@playwright/test`, `prettier` (pinned in `package-lock.json`).
- **Status:** Cloud app (Render), managed database (Neon PostgreSQL), live LLM comparison (Groq OpenAI-compatible API), tenant isolation (`404`), PDF + TXT uploads, per-org branding, `npm run build`, and `npm test` (5/5) are all verified.
- **Candidate hours:** Stated separately in the submission email.

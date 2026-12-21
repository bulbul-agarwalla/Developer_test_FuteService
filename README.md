# Project Change Desk

A two-organisation review desk for synthetic real-estate briefs. Design uploads a version, a reviewer checks the evidence and decides on the whole revision, and Marketing and Sales see approved changes.

[Sign in](docs/login.png) · [Pending review](docs/review.png) · [Marketing alerts](docs/alerts.png)

## Run locally

Use Node 26 (tested on 26.8.1) with npm. In a fresh checkout run the following. Skip the password generation line if you already have a configured .env file.

```sh
npm ci
(umask 077 && node -e "console.log('DEMO_PASSWORD='+require('node:crypto').randomBytes(24).toString('hex'))" >> .env)
npm run build
npm start
```

Open http://127.0.0.1:3000. Use the generated DEMO_PASSWORD from the ignored .env file for local accounts. Share individual hosted credentials through a secure channel. Never commit .env, database files or API keys. Rebuild after client edits and restart after server or environment changes. Use a fresh DATA_DIR to rehearse without altering saved history.

| Account ID | Access |
| --- | --- |
| alpha-designer | Upload and retry for Cedar Heights |
| alpha-reviewer | Approve or reject Cedar Heights revisions |
| alpha-marketing | Approved feed and Marketing alerts |
| alpha-sales | Approved feed and Sales alerts |
| beta-reviewer | Review Maple Court only |
| beta-designer | Upload and retry for Maple Court |

## Live walkthrough

1. Open [schema.sql](server/schema.sql). Follow a request through [app.js](server/app.js). Sessions identify users. Every project route resolves the requested ID with the signed-in user's organisation before reading or writing versions.
2. Sign in as alpha-designer. Upload [v1](samples/alpha-v1.txt), then [v2](samples/alpha-v2.txt). The first establishes a baseline outside the approved feed. Subsequent uploads compare against the latest approved version or baseline. Inspect all three differences and the unchanged apartment mix in the originals.
3. Sign out and sign in as alpha-reviewer. Expand evidence, enter a comment and approve. Check History. Sign in as alpha-marketing and open Alerts for the facade and clubhouse. Alpha Sales gets the opening date. Refresh if another session made the decision.
4. As beta-reviewer, open /api/projects/A directly on the same host. Expect 404. Project B already contains [its baseline](samples/beta-v1.txt). Demonstrate the designer's 403 with the first API test. For an interactive denial during a pending review, use the designer session's browser console with the version ID returned by /api/projects/A.
   
   ```js
   const {versions} = await (await fetch('/api/projects/A')).json()
   await fetch('/api/projects/A/versions/'+versions[0].id+'/decision', {
     method:'POST', headers:{'Content-Type':'application/json'},
     body:JSON.stringify({decision:'Approved',comment:'Permission check'})
   })
   ```
5. For a live modification, add a status selector to the Versions list in client/Desk.jsx and check both approved and rejected rows. Walk through the deployment and recovery notes below.

## Layout and invariants

```text
client/main.jsx → Login / Desk → Revision
                       ↓ same-origin JSON via client/api.js
server/start.js → app.js → database.js → SQLite in DATA_DIR
                     ↓
               comparison.js → OpenAI or offline rules
```

- Users and projects belong to organisations. The server derives roles from the database. Passwords use salted scrypt. Opaque random session cookies expire server-side after eight hours. They use HttpOnly and SameSite Strict, with Secure in production. POST requires JSON. No cross-origin access is enabled.
- Original UTF-8 TXT content, filename, version, uploader and UTC time persist together. A partial unique index permits one pending revision per project. Rejections leave the current brief intact. A conditional update inside an immediate transaction writes one decision and, on approval, one alert per affected department. Departments cannot retrieve pending documents or private review comments.
- The parser expects the supplied one-field-per-line templates, up to 16 KB. No PDF support. One review covers all fields so a partially approved document cannot become current. Only the supplied templates are supported. New project shapes require parser changes.
- Add an entry to the tenants array in server/database.js with a unique project ID, organisation ID, display names and roles. Set passwords and restart. Beta uses the same routes and components. At scale move provisioning into an audited admin service, use tenant membership tables and managed identity, and replace startup seeding with migrations.

## Comparison and operations

See [.env.example](.env.example) for variable names. PORT defaults to 3000 and DATA_DIR to data. Set OPENAI_API_KEY only on the server with the agreed restricted test key. OPENAI_MODEL defaults to gpt-4.1-mini. Without a key, the UI explicitly reports offline rules. A configured key sends both synthetic briefs to OpenAI with storage disabled. Never upload real documents.

The [structured output](https://platform.openai.com/docs/guides/structured-outputs) must match the deterministic field diff exactly, including both evidence lines. Missing, duplicated or invented changes block approval. Department and action are suggestions that require human verification. API errors and the 20-second timeout preserve the pending record. Check server logs for the version and provider status, confirm connectivity, quota and model availability, then retry as Designer. There is no silent fallback. A crash before completion also leaves a retryable record.

At illustrative [model rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini) of $0.40 per million input tokens and $1.60 per million output tokens, 1,000 input and 500 output tokens cost approximately $0.0012 per comparison. Check usage logs and current pricing. Retries incur separate charges. The app caps output at 1,500 tokens and limits uploads plus retries to eight per designer per minute. Login attempts are limited per connection IP, which may be shared behind a proxy. Configure provider budget alerts and distributed quotas before scaling.

## Verification

```sh
npm test
npm run build
node tests/browser.js
```

The API tests use ephemeral SQLite and loopback HTTP. The logged comparison failure is intentional. The browser test requires installed Google Chrome, uses a fresh in-memory database, regenerates the three screenshots and checks mobile overflow. Neither suite calls a live provider.

## Hosting and migration

Build with `docker build -t change-desk .`. Run one managed container behind HTTPS forwarding to port 3000. Mount a persistent writable volume at /data owned by UID 1000. Inject all six individual password variables listed in .env.example as distinct random secrets of at least 12 characters, plus the approved API key. Production ignores DEMO_PASSWORD. Changing a password and restarting invalidates that account's sessions. Keep the instance restricted to assessors. Probe / for HTTP 200 and /api/me for unauthenticated 401. Rehearse the flow and confirm persistence after restart.

For outages inspect container events, startup logs, volume permissions, disk space and endpoint health. Back up with SQLite's online backup facility and test restores. SQLite and in-process retry locks assume a single instance. Before horizontal scaling, port the SQL to PostgreSQL using identity keys, timestamptz, parameterized queries and versioned migrations. Preserve the partial unique index and transactional decision guard. Import tenants and users before projects, versions, decisions and alerts. Verify row counts and tenant denial tests. Add row-level security, a durable job queue, central throttling, monitored backups and audit retention.

## Submission status

Codex generated the implementation, documentation, illustration and automated tests in approximately 0.13 hours of elapsed assistant work. Candidate preparation and live review time are separate and unrecorded. Dependencies include React, React DOM, Express, Lucide, Vite, Playwright and Prettier. See package-lock.json for pinned versions.

Local build, API tests and Chrome demo passed using offline comparisons. The OpenAI adapter was tested with a mocked response only. No agreed key, cloud target or Git remote was supplied. Live API use, container build, hosted URL and remote repository remain unverified. The candidate must conduct the live demonstration.

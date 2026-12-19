# Verify the five Studio changes

The Electron app stays at 1.2.4. This update changes the companion app, tests and Git workflow.

| Concept | Implementation | How to verify |
|---|---|---|
| Git workflow | .github/workflows/studio-checks.yml and .github/pull_request_template.md | Follow GIT_WORKFLOW.md. Save the actual PR, workflow and merge links. |
| JavaScript hoisting | studio/client/src/projectSummary.js and pages/Dashboard.jsx | Module initialization calls summarizeProjects before its declaration. Changing it to a const arrow at the same position would cause a temporal dead zone error. See concepts.unit.test.js. |
| Input sanitization and injection awareness | studio/api/validation.js, routes.js and projects.js | Project text is trimmed and normalized. Reject markup, controls and object values. SQL uses bound parameters, and Mongo filters use validated fields. API tests assert rejection before database access. |
| JWT issuance and verification | studio/api/security.js and routes.js | Login and registration sign expiring tokens. Protected routes check signature, algorithm, issuer, audience, expiry, subject and role. The API test signs in through HTTP with a fixture user and checks 401 responses. |
| Caching with Redis | studio/api/db/redis-cache.js and projects.js | Each owner has a 30-second project list cache. Project and session writes invalidate it. Read X-Cache on GET /api/projects. MISS fills the cache, HIT reuses it, BYPASS means storage was unavailable. |

## Local verification

Use Node 22.12+ or 24 and Docker Desktop. Run from the repository root.

```bash
node --test tests/desktop.test.cjs
cd studio
npm ci
npm run setup
docker compose up -d
npm test
npm run test:redis
npm run build
npm run dev
```

Setup leaves any existing .env intact. Replace a placeholder JWT_SECRET with a private random value of at least 32 characters. Set AUTH_REQUIRED=true and REDIS_ENABLED=true. A new secret invalidates previous sessions. Never commit .env.

Open http://localhost:5173 and create a test account. Use the browser Network tab to inspect project requests. Create a project, load the list and refresh within 30 seconds. Expect MISS then HIT unless another request already filled the cache. Add a session and verify the updated count. Do not share tokens.

The Redis test uses a dedicated local Redis database 15 by default (override TEST_REDIS_URL for a disposable service). PostgreSQL calls use fixtures in the HTTP and cache tests. These tests do not cover live PostgreSQL, MongoDB, AI generation, payment processing or deployment.

# Rubric evidence map

This map covers the topics from the project checklist and points to the implementation. “Explain” topics are supported by learning notes; build topics are wired into GlowLine Studio. AI cost values are estimates from provider token counts and configurable rates.

| Topic | Evidence in GlowLine | How it is covered |
|---|---|---|
| LLM API integration | `studio/api/ai.js` | Calls the OpenAI Responses API from the server. |
| JavaScript — Event loop | `docs/LEARNING_NOTES.md` | Explains event-loop scheduling using the app’s asynchronous server I/O as context. |
| JavaScript — Closures | `studio/client/src/api.js`; `studio/api/middleware.js` | `createApiClient` closes over the request function; the request logger closes over the app name. |
| JavaScript — Hoisting | `docs/LEARNING_NOTES.md` | Includes a concrete example and explains why production code does not depend on hoisting. |
| Prompt engineering | `studio/api/ai.js` | Gives the model bounded visual-design instructions and treats the user brief as untrusted input. |
| Structured outputs | `studio/api/ai.js`; `studio/api/validation.js` | Requests strict JSON Schema output and validates the result again before saving. |
| Streaming responses | `studio/api/ai.js`; `studio/api/routes.js`; `studio/client/src/api.js` | Streams generated text over server-sent events and displays progress in the Scene Designer. |
| Function calling / tool use | `studio/api/ai.js` | Requires the `choose_palette` function tool, validates its arguments, and sends the result back to the model. |
| RAG — embeddings & vector retrieval | `studio/api/knowledge.js`; `studio/api/db/001_schema.sql`; `studio/client/src/pages/Presets.jsx` | Embeds project notes, stores vectors as JSONB, ranks cosine similarity results, and exposes add/search controls. Search is intentionally capped at 100 notes per owner for this coursework demo. |
| Token & cost monitoring | `studio/api/usage.js`; `studio/api/routes.js`; `studio/client/src/pages/Dashboard.jsx` | Saves provider token counts and configurable estimated cost per AI request; owners can view their usage. |
| JWT issuance & verification | `studio/api/security.js`; `studio/api/routes.js` | Signs and verifies expiring HS256 tokens. `AUTH_REQUIRED=true` protects project and preset routes. |
| Password hashing | `studio/api/security.js` | Uses salted Node.js `scrypt` hashes and timing-safe password comparison. |
| RESTful endpoint design | `studio/api/routes.js`; `docs/API_CONTRACT.md` | Uses resource routes for projects, sessions, presets, knowledge notes, uploads, and authentication. |
| Request body validation | `studio/api/validation.js`; `studio/api/routes.js` | Zod schemas validate request bodies, query values, IDs, and allowed enum values. |
| Server-side error handling | `studio/api/errors.js` | Centralizes async errors, safe messages, request IDs, and database conflict handling. |
| HTTP status codes used correctly | `studio/api/routes.js`; `docs/API_CONTRACT.md` | Uses `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `413`, `415`, `429`, `500`, `502`, and `503` for their corresponding outcomes. |
| Middleware | `studio/api/server.js`; `studio/api/middleware.js`; `studio/api/security.js` | Adds Helmet, CORS, JSON size limits, request logging/IDs, rate limits, authentication, not-found handling, and centralized errors. |
| Role-based authorization checks | `studio/api/security.js`; `studio/api/routes.js` | Owner-scoped data access; viewer write restrictions; admin-only role management; optional route-wide authentication. |
| Environment variables & secrets management | `studio/.env.example`; `studio/client/.env.example`; `.gitignore` | Documents local configuration, keeps keys server-side, and excludes local environment files from Git. |
| Containerization with Docker | `studio/docker-compose.yml`; `studio/Dockerfile` | Provides local PostgreSQL, MongoDB, and Redis services, plus a multi-stage Studio container. |
| Backend deployment | `studio/render.yaml`; `studio/Dockerfile` | Provides a Render Docker deployment template with health checks and secret settings. Add production MongoDB and OpenAI credentials in the host dashboard. |
| Frontend deployment | `studio/client/vercel.json`; `studio/client/.env.example` | Provides Vercel SPA routing. Set `VITE_API_BASE_URL` to the deployed API URL. |
| Writing unit tests | `studio/api/tests/security.unit.test.js`; `studio/api/tests/validation.unit.test.js` | Covers password/JWT behavior and request validation with Node’s built-in test runner. |
| Automated API testing / integration tests | `studio/api/tests/api.integration.test.js` | Starts the Express app on an ephemeral port and checks validation and 404 JSON responses without external databases. |
| Relational schema design with PK/FK | `studio/api/db/001_schema.sql` | Defines primary keys, foreign keys, constraints, and indexes for users, projects, sessions, events, knowledge notes, uploads, and AI usage. |
| SQL JOINs | `studio/api/projects.js` | Uses parameterized `LEFT JOIN` queries and aggregation to return project/session history. |
| ORM usage (Prisma/Sequelize) | `studio/api/db/orm.js`; `studio/api/projects.js` | Defines Sequelize models and associations; project and session writes use ORM models. |
| Transactions | `studio/api/projects.js` | Creates project/session records with audit events inside Sequelize transactions and rolls back on failure. |
| Filtering, ordering, grouping | `studio/api/projects.js`; `studio/api/routes.js` | Filters records by owner/project; orders lists by update/play time; groups joins to aggregate session counts. |
| Rate limiting | `studio/api/security.js`; `studio/api/db/redis-cache.js` | Applies per-IP API, authentication, and AI limits; uses Redis windows when enabled and an in-memory fallback locally. |
| Input sanitization & injection awareness | `studio/api/validation.js`; `studio/api/projects.js`; `studio/api/routes.js` | Trims and bounds text, checks allowed types, sanitizes upload names, and uses parameterized SQL. |
| File upload handling | `studio/api/routes.js`; `studio/client/src/pages/Presets.jsx` | Accepts PNG/JPEG/WebP only, checks file signatures, enforces a 2 MB file and 25 MB account quota, and scopes file reads to the owner. |
| Loading & error UI states | `studio/client/src/pages/`; `studio/client/src/components/UI.jsx` | Uses loading indicators, inline errors, empty states, and request cleanup. |
| Client-side routing | `studio/client/src/main.jsx`; `studio/client/src/App.jsx` | Uses React Router for Studio pages and the sign-in route. |
| Caching with Redis | `studio/api/db/redis-cache.js`; `studio/api/projects.js` | Caches owner project lists for 30 seconds and invalidates after project/session writes. |
| WebSocket / real-time communication | `studio/api/realtime.js`; `studio/api/projects.js`; `studio/client/src/pages/Dashboard.jsx` | Authenticates WebSocket connections with JWT subprotocols and publishes project/session updates to the matching owner. |

## Reviewer path

1. Open the Studio and visit **Project map**.
2. Read `docs/SYSTEM_DESIGN.md` and `docs/API_CONTRACT.md` for the request flow and API behavior.
3. Follow the code paths in this table for implementation evidence.
4. Run `npm run test` from `studio/` when you are ready to execute the unit and API integration tests.

Deployment templates are examples: configure strong secrets, database URLs, allowed client origin, and the OpenAI key in the hosting provider before publishing.

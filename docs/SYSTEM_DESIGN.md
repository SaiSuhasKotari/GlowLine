# System design

## Components and data flow

```mermaid
flowchart TD
  React["React Studio"] -->|"REST / SSE / WebSocket"| API["Express API"]
  API --> SQL["PostgreSQL + Sequelize"]
  API --> Mongo["MongoDB presets"]
  API --> Redis["Redis cache and rate limits"]
  API --> AI["OpenAI Responses + embeddings"]
  Desktop["Electron visualizer"]
```

The Electron desktop app remains a separate Windows application. GlowLine Studio is the companion module in `studio/`; Studio services do not control the desktop audio engine.

## Request flow

1. React routes load data with the API client and manage form/loading/error state with hooks.
2. Express middleware applies security headers, CORS, request IDs, request logging, JSON limits, and rate limits.
3. Zod validates input before data or AI operations. When authentication is enabled, JWT middleware supplies a user identity and role.
4. PostgreSQL stores users, projects, listening sessions, audit events, knowledge embeddings, upload metadata, and AI usage. Sequelize models handle transactional project/session writes; parameterized SQL handles queries and joins.
5. MongoDB stores validated scene preset documents. Redis optionally caches project lists and tracks rate-limit windows.
6. AI generation can retrieve relevant owner notes, call a palette function, and return schema-constrained JSON. Streaming generation uses server-sent events. Token counts are recorded and costs are estimates based on configurable rates.
7. The server publishes project/session changes to authenticated WebSocket clients. React updates the page; effect cleanup prevents stale requests after navigation.

## Storage choices

PostgreSQL stores records with stable relationships and foreign keys. Project detail uses a `LEFT JOIN` so a project remains visible when it has no sessions. The ORM transaction groups each project/session write with its audit event.

MongoDB stores scene presets because their configuration may evolve. The strict Mongoose schema validates allowed styles, colors, intensity, and text bounds. Presets are owner/project scoped and enforce unique names within a project.

RAG embeddings are stored as JSONB and ranked by cosine similarity in application code. This is intentionally a small coursework demonstration capped to the owner's newest 100 notes; a production-scale system should use a vector index. Redis is optional locally and has a memory fallback for rate limits when unavailable.

## AI and security boundaries

The browser never receives `OPENAI_API_KEY`. The server sends bounded instructions and an untrusted design brief to the OpenAI Responses API. Retrieved notes are also untrusted context. The server validates tool arguments and validates generated JSON with the preset schema and Zod before returning it. The UI lets the user review a draft before saving it.

Passwords use salted Node.js `scrypt`; JWTs are signed with HS256 and expire. Set `AUTH_REQUIRED=true` and use a unique `JWT_SECRET` of at least 32 characters to require accounts. Owner scoping, viewer restrictions, and admin-only role changes are enforced on the server. Uploads check image signatures and size limits, and are served only to their current owner (the signed-in user when authentication is enabled, or the bootstrap local owner in preview mode).

## Reliability, deployment, and limits

- Each request receives an `X-Request-Id` for tracing.
- SQL parameters, body validation, size limits, security headers, and centralized error mapping are applied server-side.
- API, authentication, and AI routes have separate rate-limit buckets; Redis can share windows across instances.
- `studio/Dockerfile`, `studio/render.yaml`, and `studio/client/vercel.json` are deployment examples, not a live deployment. Configure provider secrets, PostgreSQL, MongoDB, the client origin, and frontend API URL before publishing.
- AI cost values are estimates based on configured token prices; they are not billing records.

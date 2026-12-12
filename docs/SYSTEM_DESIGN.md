# System design

## Components

```mermaid
flowchart LR
  Browser["React Studio"] -->|"JSON over HTTP"| API["Express REST API"]
  API -->|"projects and sessions"| SQL["PostgreSQL"]
  API -->|"scene presets"| Mongo["MongoDB"]
  API -->|"prompt and JSON schema"| AI["OpenAI Responses API"]
  Desktop["GlowLine Electron app"] -. "separate desktop process" .- Browser
```

The Electron desktop app is preserved. GlowLine Studio is an adjacent companion module in `studio/`; it does not make the audio engine depend on a server.

## Request flow

1. A React route collects input and keeps UI state with hooks.
2. The API client sends JSON to a resource endpoint.
3. Express middleware applies security headers, CORS, a request ID, logging, and body-size limits.
4. Zod validates request data before database or AI work.
5. PostgreSQL handles project/session relationships. MongoDB handles flexible preset configuration.
6. The API serializes a predictable JSON response and uses a status code that matches the outcome.
7. React updates the affected component state; its effect cleanup prevents stale results after navigation.

## Storage choices

PostgreSQL stores `studio_users`, `projects`, and `listening_sessions`. These records have stable relationships and benefit from foreign keys and joins. Project detail uses a `LEFT JOIN` so a project still appears when it has no sessions.

MongoDB stores presets because visual configuration is likely to evolve. The Mongoose schema still validates known fields and bounds, so document flexibility does not mean unvalidated data.

## AI boundary

The browser never receives `OPENAI_API_KEY`. The API uses prompt instructions and a strict JSON Schema with the OpenAI Responses API, then validates the output again with Zod. AI content is treated as an editable draft. If the key is missing, the service returns `503 AI_NOT_CONFIGURED`; upstream failures are translated into a safe error response.

## Reliability and security

- Each request has a unique `X-Request-Id` for log-to-response tracing.
- SQL uses parameterized queries.
- Express has a request body limit and centralized 4xx/5xx error mapping.
- Database connection strings and AI keys are loaded from local environment variables.
- `.env` files are ignored by Git; only `.env.example` is tracked.
- The prototype uses one local owner and is not presented as a multi-user authenticated service.

# GlowLine Low-Level Design

## Module responsibilities

| Path | Responsibility |
| --- | --- |
| `app/main.js` | Electron process and desktop integration. |
| `app/scenes.js` | Desktop visual scene definitions. |
| `studio/client/src/App.jsx` | Client routes and page composition. |
| `studio/client/src/api.js` | Client API requests. |
| `studio/api/server.js` | Express setup, middleware, service startup, and WebSocket attachment. |
| `studio/api/routes.js` | HTTP routes and request handling. |
| `studio/api/validation.js` | Zod input and scene schemas. |
| `studio/api/projects.js` | Project and session queries, transactions, and events. |
| `studio/api/security.js` | Password hashing, token verification, role checks, and rate limits. |
| `studio/api/ai.js` | Structured preset generation, palette tool calls, and streaming. |
| `studio/api/knowledge.js` | Embeddings and similarity search. |
| `studio/api/usage.js` | AI usage and estimated cost records. |
| `studio/api/realtime.js` | Authenticated WebSocket connections and event publishing. |
| `studio/api/db/` | SQL schema, PostgreSQL access, Sequelize models, MongoDB schema, and Redis cache. |

## Data model

| Entity | Key fields and relationships |
| --- | --- |
| Studio user | UUID primary key, unique email, password hash, role. |
| Project | UUID primary key, owner foreign key, name, description, timestamps. |
| Listening session | UUID primary key, project foreign key, title, artist, source, played time. |
| Project event | Event ID, project foreign key, actor foreign key, type, details. |
| Scene preset | MongoDB document ID, owner ID, project ID, name, prompt, configuration. |
| Knowledge note | UUID, owner foreign key, source name, content, embedding. |
| Upload | UUID, owner foreign key, stored name, MIME type, size. |
| AI usage | Owner foreign key, feature, input and output tokens, estimated cost. |

The SQL definitions and indexes are in `studio/api/db/001_schema.sql`. MongoDB stores preset configuration documents. Owner IDs scope queries to the current user.

## API behavior

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Reports service readiness. |
| `POST /api/auth/register` | Validates credentials, hashes the password, and issues a token. |
| `POST /api/auth/login` | Verifies credentials and issues a token. |
| `GET /api/projects` | Lists the current owner's projects with session counts. |
| `POST /api/projects` | Creates a project and its audit event. |
| `POST /api/projects/:projectId/sessions` | Adds a session to an owned project. |
| `GET /api/presets` | Lists presets, optionally filtered by project. |
| `POST /api/presets` | Saves a validated preset for an existing project. |
| `PATCH /api/presets/:presetId` | Updates allowed preset fields. |
| `DELETE /api/presets/:presetId` | Removes an owned preset. |
| `POST /api/ai/presets/generate` | Returns a validated draft. |
| `POST /api/ai/presets/stream` | Sends draft deltas and a completion event using SSE. |
| `POST /api/knowledge` | Stores a note and its embedding. |
| `GET /api/knowledge/search` | Ranks matching owner notes by cosine similarity. |
| `POST /api/uploads` | Validates and stores a supported image. |
| `GET /api/uploads/:uploadId` | Returns an image belonging to the current owner. |

## Validation and errors

Zod checks request fields before writes. Routes return 400 for invalid input, 401 for missing or invalid authentication, 403 for insufficient permissions, 404 for missing resources, and 409 for conflicts. The API uses a common error response with a code, message, and request ID. A successful creation returns 201. Deleting a preset returns 204.

## Transactions and caching

`createProject` and `createSession` in `studio/api/projects.js` use Sequelize transactions to group data changes with audit events. Session creation locks the project row while updating it. Project lists may be cached for 30 seconds. Writes invalidate the owner's cached list.

## AI and real-time processing

`generatePreset` calls a palette tool and validates the structured result. `streamPreset` forwards text deltas and validates the completed JSON. Reference search uses embeddings from the configured provider. The WebSocket handler checks a signed token before subscribing a client to its owner's events.

## Configuration and maintenance

Configure database URLs, the client origin, and optional AI and authentication settings through environment variables. Keep real secrets out of Git. See `docs/API_CONTRACT.md` for endpoint examples and `studio/api/tests/` for unit and integration test source files.

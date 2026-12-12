# Rubric evidence map

The screenshots repeat several topics. This map lists each distinct topic once and points to its evidence.

| Rubric topic | Evidence |
|---|---|
| LLM API integration | `studio/api/ai.js` calls the OpenAI Responses API from the server. |
| Prompt engineering | `studio/api/ai.js` defines bounded design instructions and treats the user brief as untrusted input. |
| Structured outputs | `studio/api/ai.js` requests strict JSON Schema output and validates it again in `validation.js`. |
| HTTP status codes used correctly | `studio/api/routes.js`, `errors.js`, and `docs/API_CONTRACT.md`: `200`, `201`, `204`, `400`, `404`, `409`, `413`, `500`, `502`, `503`. |
| Middleware | `studio/api/server.js` installs Helmet, CORS, JSON size limits, request logging/IDs, not-found handling, and the error handler. |
| Problem modeling | `docs/PROBLEM_MODEL.md` defines users, entities, rules, scope, and the feature goal. |
| RESTful endpoint design | Resource routes for `/projects`, `/projects/:id/sessions`, and `/presets` are in `studio/api/routes.js`. |
| Server-side error handling | `studio/api/errors.js` centralizes async forwarding, validation/conflict mapping, safe messages, and request IDs. |
| System design: frontend, backend, DB, integrations | `docs/SYSTEM_DESIGN.md` and the Project Map page show the request flow and storage boundaries. |
| Environment variables and secrets | `studio/.env.example`, `.gitignore`, and `studio/api/server.js`/`ai.js`; the key stays server-side. |
| Git workflow | `docs/GIT_WORKFLOW.md` gives feature-branch, diff-review, commit, and merge commands. |
| Async data fetching from API | `studio/client/src/api.js` and the page effects in `Dashboard.jsx`, `Projects.jsx`, and `Presets.jsx`. |
| Client-side routing | `studio/client/src/main.jsx` and `App.jsx` use React Router routes. |
| JavaScript async/await | API route handlers, database services, AI integration, and React actions use `async`/`await`. |
| JavaScript closures | `createApiClient` in `studio/client/src/api.js` and `createRequestLogger` in `studio/api/middleware.js`. |
| JavaScript event loop | Async server I/O and the preview delay are described with source references in `docs/LEARNING_NOTES.md`. |
| JavaScript hoisting | Function declaration example and production-code note in `docs/LEARNING_NOTES.md`. |
| Promises vs callbacks | `asyncRoute` promise rejection forwarding and `res.on('finish', callback)`; see `docs/LEARNING_NOTES.md`. |
| React component composition | `App.jsx`, `components/Layout.jsx`, `components/UI.jsx`, and route pages. |
| Side effects with `useEffect` | Data-loading effects and cleanup in the React pages and `Layout.jsx`. |
| State management with `useState` | Project forms, preset draft/editor, loading/error states, and fetched lists in the page components. |
| MongoDB CRUD operations | `GET`/`POST`/`GET by id`/`PATCH`/`DELETE` preset routes in `studio/api/routes.js`. |
| MongoDB schema modeling | Nested strict `sceneConfigSchema`, indexes, timestamps, and unique key in `studio/api/db/mongo.js`. |
| Relational schema with PK/FK | `studio/api/db/001_schema.sql` defines UUID primary keys and project/session/user foreign keys. |
| SQL JOINs | `studio/api/projects.js` uses `LEFT JOIN` and aggregation to return a project with its listening history. |

## Reviewer path

1. Open the interactive Studio and visit **Project map**.
2. Read this file to jump to implementation evidence.
3. Read `docs/SYSTEM_DESIGN.md`, `docs/API_CONTRACT.md`, and `docs/LEARNING_NOTES.md` for the reasoning behind each choice.

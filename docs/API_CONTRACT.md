# API contract

Base URL in development: `http://127.0.0.1:8787/api`

All request and success bodies are JSON, except `204 No Content`. Error responses use `{ "error": { "code", "message", "requestId" } }`.

| Method + path | Purpose | Success | Common errors |
|---|---|---|---|
| `GET /health` | Check API and database readiness | `200` | `503` if a database is unavailable |
| `POST /auth/register` | Create an account and issue a JWT | `201` | `400` invalid fields, `409` duplicate email |
| `POST /auth/login` | Verify a password and issue a JWT | `200` | `400` invalid fields, `401` wrong credentials |
| `GET /auth/me` | Read the signed-in account | `200` | `401` invalid/expired token |
| `GET /admin/usage` | Read the signed-in owner's AI usage estimate | `200` | `401` missing token, `403` insufficient role |
| `PATCH /admin/users/:userId/role` | Change a user's role (admin only) | `200` | `400` invalid input/ID, `403` not admin, `404` missing user |
| `GET /projects` | List local owner's projects with session counts | `200` | `500` on unexpected database error |
| `POST /projects` | Create a project | `201` | `400` invalid fields, `409` duplicate name |
| `GET /projects/:projectId` | Fetch project and joined session history | `200` | `400` malformed UUID, `404` missing project |
| `POST /projects/:projectId/sessions` | Add a listening session | `201` | `400` invalid fields, `404` missing project |
| `GET /presets?projectId=` | List scene presets | `200` | `400` malformed project UUID |
| `POST /presets` | Save a reviewed preset | `201` | `400` invalid config, `404` missing project, `409` duplicate name |
| `GET /presets/:presetId` | Read a preset | `200` | `400` malformed ID, `404` missing preset |
| `PATCH /presets/:presetId` | Update selected preset fields | `200` | `400` invalid patch, `404` missing preset |
| `DELETE /presets/:presetId` | Delete a preset | `204` | `400` malformed ID, `404` missing preset |
| `POST /ai/presets/generate` | Generate a structured draft | `200` | `400` invalid prompt, `503` missing key/provider rate limit, `502` provider/output failure |
| `POST /ai/presets/stream` | Stream a structured draft using server-sent events | `200` SSE | `400` invalid prompt, `429` rate limit, `502` provider/output failure |
| `POST /knowledge` | Embed and save owner-scoped reference notes | `201` | `400` invalid content, `503` missing AI key, `502` embedding failure |
| `GET /knowledge/search?query=&limit=` | Retrieve owner-scoped notes by embedding similarity | `200` | `400` invalid query, `503` missing AI key, `502` embedding failure |
| `POST /uploads?name=` | Upload an image scoped to the current owner | `201` | `400` invalid body, `401` auth required, `413` size/quota, `415` invalid image signature |
| `GET /uploads/:uploadId` | Download an owner's private image | `200` binary | `400` invalid ID, `401` auth required, `404` missing file |

## Example: create a project

```http
POST /api/projects
Content-Type: application/json

{"name":"Sunday morning","description":"Soft colors and a relaxed playlist."}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"project":{"id":"<uuid>","name":"Sunday morning","description":"Soft colors and a relaxed playlist.","sessionCount":0}}
```

## Example: error shape

```json
{
  "error": {
    "code": "PROJECT_NOT_FOUND",
    "message": "That GlowLine project was not found.",
    "requestId": "<request-id>"
  }
}
```

Authentication is controlled by `AUTH_REQUIRED`. When enabled, protected routes require `Authorization: Bearer <JWT>`; uploads are also owner-scoped in the local no-login demo. Authentication and AI routes have rate limits, and Redis-backed limits are enabled when `REDIS_ENABLED=true`.

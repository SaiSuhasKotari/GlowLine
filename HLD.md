# GlowLine High-Level Design

## Architecture overview

GlowLine has two applications. The Electron desktop app handles Windows playback integration and visual effects. GlowLine Studio provides a React interface and an Express API for projects, sessions, presets, and AI suggestions.

```mermaid
flowchart TD
  Desktop[Electron desktop app]
  React[React Studio] --> API[Express API]
  API --> SQL[PostgreSQL]
  API --> Mongo[MongoDB]
  API --> Redis[Optional Redis]
  API --> AI[OpenAI API]
```

The desktop app runs independently of the Studio services. Studio does not send commands to the desktop audio engine.

## Components

| Component | Responsibility |
| --- | --- |
| Electron app (`app/`) | Windows media session integration, lyrics, settings, and screen effects. |
| React client (`studio/client/`) | Pages, navigation, forms, API requests, and loading or error feedback. |
| Express API (`studio/api/`) | Routes, validation, access checks, business logic, and error responses. |
| PostgreSQL | Users, projects, sessions, events, reference embeddings, upload metadata, and AI usage. |
| MongoDB | Flexible scene preset documents validated by Mongoose. |
| Redis | Optional project caching and shared rate limits. |
| OpenAI | Preset generation and text embeddings when configured. |

## Main data flows

### Create a project

1. React submits a project request to the API.
2. Middleware applies request limits and, when enabled, verifies the user token.
3. The route validates the input and creates the project and audit event in a PostgreSQL transaction.
4. The API invalidates the project cache and publishes an event to eligible connected clients.
5. React displays the returned project.

### Generate and save a preset

1. The client sends a project ID and visual brief.
2. The API checks the project and retrieves relevant owner notes when available.
3. The server requests a structured AI draft. A streaming endpoint can send progress using server-sent events.
4. The server validates the final preset. The user reviews it before saving.
5. The API saves the preset in MongoDB with its owner and project identifiers.

## Security and reliability

The API validates input, limits request sizes, uses parameterized SQL, and applies centralized error handling. Optional authentication uses signed, expiring tokens and role checks. Secrets remain on the server. Redis can share rate-limit counters across instances. The API exposes a health endpoint for service readiness.

## Deployment

The desktop app is distributed as a Windows installer through GitHub Releases. Studio includes Docker and deployment configuration examples for the API and frontend. A deployed instance needs database connection settings, a client origin, and configured secrets. Local development can use Docker Compose for data services.

## Limits

The reference search ranks up to 100 recent notes in application code. Upload storage is local to the API host. A production deployment would need a shared file store, operational monitoring, and a review of authentication and scaling requirements.

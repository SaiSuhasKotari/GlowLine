# GlowLine

<<<<<<< HEAD
**A Windows music visualizer with synced lyrics and music-reactive screen effects.**

[Download the latest Windows installer](https://github.com/SaiSuhasKotari/GlowLine/releases/latest)

GlowLine includes a Windows desktop app and GlowLine Studio, a companion project for organizing listening sessions and designing visual presets.

## Features
=======
**[Download the latest Windows installer](https://github.com/SaiSuhasKotari/GlowLine/releases/latest)** · **[View the source](https://github.com/SaiSuhasKotari/GlowLine)**

GlowLine is a Windows music visualizer with a full-stack companion called GlowLine Studio. The desktop app displays synchronized lyrics and music-reactive effects. Studio organizes listening projects and lets you design, review, and save visual presets.

## Features

- Electron desktop app with lyrics and visual scenes, including Constellation, Galaxy, Fireflies, Drop In, and Vinyl Record.
- Music-reactive effects are gated to supported Spotify, Apple Music, Amazon Music, and YouTube Music sessions.
- React Studio with client-side routing, reusable components, API fetching, loading/error states, projects, sessions, and presets.
- Express REST API with request validation, middleware, centralized error handling, correct HTTP status codes, and rate limiting.
- PostgreSQL project/session data, MongoDB scene presets, Sequelize models/transactions, SQL joins, and optional Redis caching.
- OpenAI Responses API scene generation with prompt instructions, structured outputs, function calling, streaming, embedding-based note search, and estimated token/cost tracking.
- Optional account protection with scrypt password hashing, expiring JWTs, and owner/viewer/admin authorization.

The Studio is a coursework demo. AI cost figures are estimates, and deployment templates need provider accounts, database URLs, and secrets configured before use.
>>>>>>> c0feab1 (Update GlowLine source)

- Displays synced lyrics and music-reactive screen effects.
- Supports media sessions from Spotify, Apple Music, Amazon Music, and YouTube Music.
- Lets you customize glow styles, colors, and visual presets.
- Includes GlowLine Studio, a React interface backed by an Express API.
- Uses PostgreSQL for project and session data, and MongoDB for visual presets.
- Generates preset suggestions through the OpenAI API when configured.

<<<<<<< HEAD
## Install GlowLine

1. Open the [latest release](https://github.com/SaiSuhasKotari/GlowLine/releases/latest).
2. Download `GlowLine Setup 1.1.0.exe`.
3. Open the installer and follow the setup steps.

GlowLine is a Windows desktop application.

## Run the desktop app from source

Requirements: Node.js and npm.

From the project’s root folder, run:
=======
Open the project root (the folder containing `package.json`) in VS Code. Use Node.js 22 and npm 11, then run:
>>>>>>> c0feab1 (Update GlowLine source)

```bash
npm ci
npm start
<<<<<<< HEAD
=======
```

## Build the Windows installer

On Windows, from the project root:

```bash
npm ci
npm run build:installer
```

The installer is saved under `installer-output/`. To publish the next installer through GitHub Actions, push a new version tag that matches the root `package.json` version. The current source version is `1.2.0`:

```bash
git tag v1.2.0
git push origin v1.2.0
```

The workflow builds a Windows setup file and attaches it to a GitHub Release. Check the Actions run before sharing the release link.

## Run GlowLine Studio locally

Requirements: Node.js 22+, Docker Desktop, and an OpenAI API key for live AI generation.

1. Start PostgreSQL, MongoDB, and Redis:

   ```bash
   cd studio
   docker compose up -d
   ```

2. Copy `studio/.env.example` to `studio/.env`. Add your OpenAI key for live scene generation, embeddings, and usage tracking. Keep `.env` private.

3. From the `studio/` folder, install dependencies and start both the API and React app:

   ```bash
   npm ci
   npm run dev
   ```

4. Open `http://localhost:5173`. The API runs at `http://127.0.0.1:8787/api`.

For the UI preview without databases, run `npm run preview:web` from `studio/` and open `http://localhost:5173/?preview=1`.

Authentication is optional for local coursework preview. To turn it on, set `AUTH_REQUIRED=true` in `studio/.env` and replace `JWT_SECRET` with a unique random value containing at least 32 characters. Never commit your real `.env` or API key.

## Build and deployment

- Studio container: `studio/Dockerfile`
- Backend deployment example: `studio/render.yaml`
- Frontend SPA routing example: `studio/client/vercel.json`
- Local database/cache services: `studio/docker-compose.yml`

Deployment is not automatic from these templates. Configure `DATABASE_URL`, `MONGODB_URI`, `CLIENT_ORIGIN`, `OPENAI_API_KEY`, and a strong `JWT_SECRET` in the provider dashboard. Set `VITE_API_BASE_URL` for the deployed frontend.

## Project map

| Path | Purpose |
|---|---|
| `app/` | Electron desktop visualizer, media session detection, lyrics, and effects |
| `studio/client/src/` | React pages, routing, API client, and UI states |
| `studio/api/` | Express API, authentication, AI, uploads, RAG, rate limits, and WebSockets |
| `studio/api/db/001_schema.sql` | PostgreSQL tables, keys, constraints, and indexes |
| `studio/api/db/mongo.js` | MongoDB preset schema and connection |
| `studio/api/db/orm.js` | Sequelize models and associations |
| `studio/api/tests/` | Unit and API integration test source files |
| `docs/RUBRIC_MAP.md` | Rubric topics mapped to implementation evidence |
| `docs/` | Problem model, system design, API contract, Git workflow, and JavaScript notes |

Start with `docs/PROBLEM_MODEL.md`, `docs/SYSTEM_DESIGN.md`, and `docs/RUBRIC_MAP.md`.
>>>>>>> c0feab1 (Update GlowLine source)

## Animation and concept updates

Desktop scenes include None, Constellation, Galaxy, Fireflies, Drop In and Vinyl Record. Edge glow includes Lightning Arc, Plasma Rail and Storm Corners. See [concept evidence and optional Stripe setup](docs/ADDITIONAL_CONCEPTS.md) for the screenshot topics and their code locations.

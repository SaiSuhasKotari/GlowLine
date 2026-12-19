# GlowLine 1.2.4

**Studio update** · [Verify the five concepts](docs/STUDIO_CHECKS.md) · [Branch and pull request guide](docs/GIT_WORKFLOW.md)

GlowLine is a Windows music visualizer with a full-stack companion called GlowLine Studio. The desktop app displays synchronized lyrics and music-reactive effects. Studio organizes listening projects and lets you design, review, and save visual presets.

## Install on Windows x64

Quit Glowline from the Windows system tray, run `GlowLine-Setup-1.2.4.exe`, and follow the setup wizard. This installer is unsigned. Only use a copy you trust. The desktop app runs independently of the optional Studio server.

- In **Animations**, select **Galaxy** or **Fireflies** for the original v1.2.1 word motion.
- Choose **Looks → Deep Space → Use** for violet edges and Constellation. When no song is loaded, open **Animations → View paths** to try a sample. Choose **Enter stage** for fullscreen and press **Esc** to return.
- With synced lyrics, each nonempty line gets a new constellation. The app uses all 18 paths before repeating. Seeking back to a line restores its path.
- Try **Edge glow** to choose from 11 styles, including Cinematic, Neon and Reactive.

[Published releases](https://github.com/SaiSuhasKotari/GlowLine/releases) may lag behind this source. Check the version on the installer.

## Develop on Windows

Extract the source into its own folder. Open the folder containing this README and the root `package.json` in VS Code. Use Node.js 24 and npm 11, then run these commands in Terminal.

```powershell
npm ci
node --test tests/desktop.test.cjs
npm start
```

Quit the desktop app from the tray before building a new installer.

```powershell
npm run build:installer
```

The build writes `installer-output/GlowLine Setup 1.2.4.exe`. Publish only after checking the installed app on Windows. See [Git workflow](docs/GIT_WORKFLOW.md) for source and tag updates.

## Features

- Electron desktop app with lyrics and visual scenes, including Constellation, Galaxy, Fireflies, Drop In, and Vinyl Record.
- Music-reactive effects are gated to supported Spotify, Apple Music, Amazon Music, and YouTube Music sessions.
- React Studio with client-side routing, reusable components, API fetching, loading/error states, projects, sessions, and presets.
- Express REST API with request validation, middleware, centralized error handling, correct HTTP status codes, and rate limiting.
- PostgreSQL project/session data, MongoDB scene presets, Sequelize models/transactions, SQL joins, and optional Redis caching.
- OpenAI Responses API scene generation with prompt instructions, structured outputs, function calling, streaming, embedding-based note search, and estimated token/cost tracking.
- Account protection with scrypt password hashing, expiring JWTs, and owner/viewer/admin authorization.

The Studio is a coursework demo. AI cost figures are estimates, and deployment templates need provider accounts, database URLs, and secrets configured before use.

## Run GlowLine Studio locally

Requirements: Node.js 22+, Docker Desktop, and an OpenAI API key for live AI generation.

1. Start PostgreSQL, MongoDB, and Redis:

   ```bash
   cd studio
   docker compose up -d
   ```

2. Run `npm run setup` inside `studio/` to create a private .env with a random JWT secret. Add your OpenAI key for live scene generation, embeddings, and usage tracking. Keep `.env` private.

3. From the `studio/` folder, install dependencies and start both the API and React app:

   ```bash
   npm ci
   npm run dev
   ```

4. Open `http://localhost:5173`. The API runs at `http://127.0.0.1:8787/api`.

For the UI preview without databases, run `npm run preview:web` from `studio/` and open `http://localhost:5173/?preview=1`.

Create an account to use the live API. For existing installations, set `AUTH_REQUIRED=true` in `studio/.env` and replace `JWT_SECRET` with a unique random value containing at least 32 characters. Never commit your real `.env` or API key.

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

## Concept evidence

See [the eight flagged concepts and their code locations](docs/ADDITIONAL_CONCEPTS.md). Studio checks run on pushes to main and pull requests. The server-rendered guide is available at /about-studio when Studio is running.

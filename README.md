# GlowLine

**[Download GlowLine for Windows](https://github.com/REPLACE-WITH-YOUR-USERNAME/GlowLine/releases/latest)** — replace the username after creating the GitHub repository.

GlowLine is a Windows music visualizer with **GlowLine Studio**, a full-stack companion for organizing listening projects and designing edge-glow presets.

## What the project does

- The Electron desktop app shows synced lyrics and music-reactive screen effects.
- GlowLine Studio creates projects, records listening sessions, and saves reusable scene presets.
- The scene designer sends a mood prompt to the OpenAI Responses API and receives a schema-constrained preset. You can review and adjust it before saving.
- The React UI talks to a REST API. PostgreSQL stores relational project/session data; MongoDB stores flexible preset documents.

## Run the Windows desktop app

Extract the source so `package.json` is directly inside the `Glowline` folder. Open that folder in VS Code. In its terminal, run:

```bash
npm ci
npm start
```

The project permits the install script for the pinned Electron version so npm 11 can download the Electron runtime during `npm ci`.

## Build the Windows installer

On Windows, install the project dependencies and build the installer:

```bash
npm ci
npm run build:installer
```

The installer is written to `installer-output/GlowLine Setup 1.1.0.exe`. Upload that `.exe` to a GitHub Release so visitors can download and install the desktop app. The installer uses a guided setup and offers an install-location choice.

For an automatic GitHub Release, push a version tag matching the app version in `app/package.json`:

```bash
git tag v1.1.0
git push origin v1.1.0
```

The Windows GitHub Actions workflow builds the installer and attaches it to that release. Update the tag for each release.

## Push the source to GitHub

Create an empty public repository named `GlowLine`, then open this extracted `Glowline` folder in VS Code. In **Terminal → New Terminal**, run:

```bash
git init -b main
git add .
git commit -m "Initial GlowLine source"
git remote add origin https://github.com/YOUR-USERNAME/GlowLine.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username. The `.gitignore` keeps dependencies, build output, ZIP files, and local secrets out of the repository. After pushing, replace the username in the download link at the top of this README. Then push the version tag shown above to build and publish the first installer.

## Run GlowLine Studio

Requirements: Node.js 20+, Docker Desktop, and an OpenAI API key for live AI generation. The UI preview works without databases or an API key.

1. Start PostgreSQL and MongoDB:

   ```bash
   cd studio
   docker compose up -d
   ```

2. Copy `studio/.env.example` to `studio/.env`. Add your OpenAI API key if you want live AI scene suggestions. Keep `.env` private.

3. Install and start the Studio:

   ```bash
   npm install
   npm run dev
   ```

4. Open `http://localhost:5173`. For the UI preview without databases, from `studio/` run `npm run preview:web` and open `http://localhost:5173/?preview=1`.

The API listens on `http://127.0.0.1:8787`. It applies the SQL schema on startup and uses the single local owner configured by `OWNER_EMAIL`. This is a coursework demo, not a multi-user production service.

## Important project files

| Path | Purpose |
|---|---|
| `app/` | Existing Electron desktop app |
| `studio/client/src/` | React pages, reusable components, client routing and API calls |
| `studio/api/server.js` | Express server and startup integration |
| `studio/api/routes.js` | REST endpoints and status codes |
| `studio/api/middleware.js`, `errors.js` | Request middleware, async route handling and centralized errors |
| `studio/api/db/001_schema.sql` | PostgreSQL tables, primary keys, foreign keys and indexes |
| `studio/api/db/mongo.js` | MongoDB preset schema and connection |
| `studio/api/ai.js` | Prompt design, OpenAI Responses API call and strict structured output |
| `docs/RUBRIC_MAP.md` | Checklist mapping every screenshot topic to project evidence |
| `docs/` | Problem model, system design, API contract and JavaScript learning notes |

## Project guide

Start with `docs/PROBLEM_MODEL.md`, then review `docs/SYSTEM_DESIGN.md` and `docs/RUBRIC_MAP.md`. API behavior and Git steps are in `docs/API_CONTRACT.md` and `docs/GIT_WORKFLOW.md`.

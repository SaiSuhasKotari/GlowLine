# GlowLine concept evidence

| Concept | Evidence | What to explain |
| --- | --- | --- |
| Git workflow | docs/GIT_WORKFLOW.md; .github/workflows/windows-installer.yml | Branch, review, commit, merge and tag a release. Keep secrets out of Git. |
| JavaScript hoisting | docs/LEARNING_NOTES.md; studio/api/billing.js | Function declarations are initialized before execution reaches their declaration. let and const have a temporal dead zone. |
| Mongo embedding and referencing | studio/api/db/mongo.js; studio/api/routes.js | Each preset embeds its visual configuration. projectId references a PostgreSQL project, checked before saving. |
| Aggregation pipelines | studio/api/routes.js, GET /api/presets/stats; studio/client/src/pages/Presets.jsx | Match the current owner and optional project, group by style, count and average intensity, then sort. |
| Input validation and injection awareness | studio/api/validation.js; studio/api/projects.js; studio/api/routes.js | Validate types and lengths, reject control characters, use parameterized SQL and fixed Mongo filters. React escapes text. Never concatenate user input into queries. |
| JWT issuance and verification | studio/api/security.js; studio/api/routes.js | Login signs a time-limited HS256 token. Middleware verifies signature, expiry and role before protected operations. |
| Redis caching | studio/api/db/redis-cache.js; studio/api/projects.js; studio/api/security.js | Cache short-lived project lists and use an atomic Redis counter for rate limits. Local fallback is available when Redis is disabled or unavailable. |
| Server-side rendering | studio/api/ssr.js; studio/api/server.js | GET /about-studio renders React to HTML on the server. The rest of Studio uses client-side routing. |
| Payment gateway | studio/api/billing.js; studio/api/routes.js; studio/api/db/001_schema.sql; studio/client/src/pages/Architecture.jsx | An authenticated user opens Stripe-hosted Checkout. A signed webhook records a paid status. Card details stay with Stripe. |

## Optional Stripe test setup

Set AUTH_REQUIRED=true and a unique JWT_SECRET of at least 32 characters. Configure OWNER_PASSWORD for the local owner or register an account. Set CLIENT_ORIGIN to the exact browser origin. Add STRIPE_SECRET_KEY, STRIPE_PRICE_ID (a one-time test price) and STRIPE_WEBHOOK_SECRET to the private studio/.env. Configure Stripe to send checkout.session.completed and checkout.session.async_payment_succeeded to /api/billing/webhook on a publicly reachable API. For local development, use Stripe's webhook forwarding and its signing secret. The checkout button is on the Project map page. No real payment is required to inspect the code. The integration records support payments and does not unlock features.

## Desktop effects

Animations contains None, Constellation, Galaxy, Fireflies, Drop In and Vinyl Record. Old removed scene selections fall back to None. Edge glow adds Lightning Arc, Plasma Rail and Storm Corners. Effects follow the existing playback gate and glow motion controls. Lyric text animation controls remain a separate setting.

## Evidence for the eight flagged concepts

| Concept | Implementation to review |
| --- | --- |
| Git workflow | `.github/workflows/studio-checks.yml` runs unit tests and builds Studio on pushes and pull requests. `docs/GIT_WORKFLOW.md` documents branching and review. |
| JavaScript hoisting | `studio/client/src/pages/Presets.jsx` calls the function declaration `formatPresetCount` before its textual definition. `studio/api/ssr-page.js` does the same with `guideSections`. |
| Mongo embedding vs referencing | `studio/api/db/mongo.js` embeds `config` and defines an ObjectId `collectionId` reference to `PresetCollection`. `studio/api/routes.js` checks ownership and populates the reference. Create and select a collection on the Scene presets page. |
| Input sanitization and injection awareness | `studio/api/validation.js` validates types, limits and control characters. `studio/api/projects.js` uses SQL parameters. `studio/api/routes.js` constructs owner-scoped Mongo filters from validated values. Tests are in `studio/api/tests/concepts.unit.test.js`. |
| Responsive layout and styling | `studio/client/src/responsive.css` adapts navigation, grids and forms to smaller screens and adds keyboard focus styles. `studio/client/public/ssr-guide.css` also adapts the guide. |
| JWT issuance and verification | `studio/api/security.js` signs and verifies tokens and checks expiry and role. `studio/api/routes.js` issues tokens on login and protects routes on all private API routes. See `studio/api/tests/security.unit.test.js`. |
| Redis caching | `studio/api/projects.js` reads and writes owner-scoped project lists with a 30-second TTL and invalidates after writes. `studio/api/db/redis-cache.js` implements Redis commands. `studio/api/tests/projects.redis.test.js` uses a Redis instance to check TTL, isolation, cache hits and invalidation. Enable REDIS_ENABLED=true with Redis running for live caching. |
| Server-side rendering | `studio/api/ssr.js` calls React `renderToString` for GET /about-studio. `studio/api/ssr-page.js` defines the shared interactive guide. `studio/client/src/ssr-entry.js` calls `hydrateRoot`. The guide's details button works after hydration. |

Run `npm ci`, `npm run test:unit`, and `npm run build` from `studio/`. Live API features require the configured databases. A third-party rubric may inspect a different branch or commit and may use its own detection rules.

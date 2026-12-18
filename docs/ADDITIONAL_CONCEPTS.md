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

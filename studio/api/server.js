import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectMongo } from './db/mongo.js';
import { ensureOwner, migratePostgres, pool } from './db/postgres.js';
import { errorHandler, notFound } from './errors.js';
import { createRequestLogger } from './middleware.js';
import { router } from './routes.js';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sequelize } from './db/orm.js';
import { attachRealtime } from './realtime.js';
import { stripeWebhook } from './billing.js';
import { renderAbout } from './ssr.js';

const app = express();
const PORT = Number(process.env.PORT || 8787);
const here = path.dirname(fileURLToPath(import.meta.url));

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.post('/api/billing/webhook', express.raw({ type: 'application/json', limit: '256kb' }), stripeWebhook);
app.use(express.json({ limit: '32kb' }));
app.get('/ssr-guide.css', (_req, res) => res.sendFile(path.join(here, existsSync(path.join(here, '../client/dist/ssr-guide.css')) ? '../client/dist/ssr-guide.css' : '../client/public/ssr-guide.css')));
app.get('/about-studio', (_req, res) => res.type('html').send(renderAbout({
  production: process.env.NODE_ENV === 'production' || existsSync(path.join(here, '../client/dist/assets/ssr-entry.js'))
})));
app.use(createRequestLogger('glowline-studio-api'));
app.use('/api', router);
app.use(express.static(path.join(here, '../client/dist')));
app.get(/^\/(?!api\/).*/, (_req, res, next) => res.sendFile(path.join(here, '../client/dist/index.html'), error => error && next()));
app.use(notFound);
app.use(errorHandler);

async function start() {
  try {
    if (process.env.AUTH_REQUIRED === 'true' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith('replace-with-'))) {
      throw new Error('Set JWT_SECRET to a unique random value with at least 32 characters before enabling authentication.');
    }
    await migratePostgres();
    app.locals.owner = await ensureOwner();
    await sequelize.authenticate();
    await connectMongo();
    const server = app.listen(PORT, '0.0.0.0', () => console.info(`GlowLine Studio API listening on port ${PORT}`));
    attachRealtime(server);
  } catch (error) {
    console.error(`GlowLine Studio could not start: ${error.message}`);
    console.error('Check DATABASE_URL and MONGODB_URI, and start the databases with docker compose up -d.');
    process.exitCode = 1;
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await Promise.allSettled([pool.end(), sequelize.close()]);
    process.exit(0);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start();

export { app, start };

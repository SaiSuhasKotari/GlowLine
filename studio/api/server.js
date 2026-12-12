import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectMongo } from './db/mongo.js';
import { ensureOwner, migratePostgres, pool } from './db/postgres.js';
import { errorHandler, notFound } from './errors.js';
import { createRequestLogger } from './middleware.js';
import { router } from './routes.js';

const app = express();
const PORT = Number(process.env.PORT || 8787);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));
app.use(createRequestLogger('glowline-studio-api'));
app.use('/api', router);
app.use(notFound);
app.use(errorHandler);

async function start() {
  try {
    await migratePostgres();
    app.locals.owner = await ensureOwner();
    await connectMongo();
    app.listen(PORT, '127.0.0.1', () => console.info(`GlowLine Studio API listening on http://127.0.0.1:${PORT}`));
  } catch (error) {
    console.error(`GlowLine Studio could not start: ${error.message}`);
    console.error('Check DATABASE_URL and MONGODB_URI, and start the databases with docker compose up -d.');
    process.exitCode = 1;
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await Promise.allSettled([pool.end()]);
    process.exit(0);
  });
}

start();

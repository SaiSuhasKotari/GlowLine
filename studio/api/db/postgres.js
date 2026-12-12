import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 4_000,
  idleTimeoutMillis: 30_000,
  max: 10
});

export async function migratePostgres() {
  const sql = await fs.readFile(path.join(here, '001_schema.sql'), 'utf8');
  await pool.query(sql);
}

export async function ensureOwner() {
  const email = process.env.OWNER_EMAIL || 'demo@glowline.local';
  const { rows } = await pool.query(
    `INSERT INTO studio_users (id, email) VALUES (gen_random_uuid(), $1)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id, email`,
    [email]
  );
  return rows[0];
}

export async function pingPostgres() {
  await pool.query('SELECT 1');
  return true;
}

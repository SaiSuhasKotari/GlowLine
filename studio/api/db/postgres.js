import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { hashPassword } from '../security.js';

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
  const passwordHash = process.env.OWNER_PASSWORD ? await hashPassword(process.env.OWNER_PASSWORD) : null;
  const role = email === process.env.ADMIN_EMAIL ? 'admin' : 'owner';
  const { rows } = await pool.query(
    `INSERT INTO studio_users (id, email, password_hash, role) VALUES (gen_random_uuid(), $1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email,
       password_hash = COALESCE(EXCLUDED.password_hash, studio_users.password_hash), role = EXCLUDED.role
     RETURNING id, email, role`,
    [email, passwordHash, role]
  );
  return rows[0];
}

export async function createUser(email, passwordHash) {
  const { rows } = await pool.query(
    `INSERT INTO studio_users (id, email, password_hash, role) VALUES (gen_random_uuid(), $1, $2, 'owner')
     RETURNING id, email, role`, [email, passwordHash]
  );
  return rows[0];
}

export async function findUserByEmail(email) {
  const { rows } = await pool.query('SELECT id, email, role, password_hash FROM studio_users WHERE email = $1', [email]);
  return rows[0] || null;
}

export async function pingPostgres() {
  await pool.query('SELECT 1');
  return true;
}

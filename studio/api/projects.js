import { randomUUID } from 'node:crypto';
import { pool } from './db/postgres.js';

export async function listProjects(ownerId) {
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.description, p.created_at AS "createdAt",
            COUNT(s.id)::int AS "sessionCount"
       FROM projects p
       LEFT JOIN listening_sessions s ON s.project_id = p.id
      WHERE p.owner_id = $1
      GROUP BY p.id
      ORDER BY p.updated_at DESC`, [ownerId]);
  return rows;
}

export async function getProject(ownerId, projectId) {
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.description, p.created_at AS "createdAt",
            COUNT(s.id)::int AS "sessionCount",
            COALESCE(json_agg(json_build_object(
              'id', s.id, 'title', s.title, 'artist', s.artist,
              'musicSource', s.music_source, 'playedAt', s.played_at
            ) ORDER BY s.played_at DESC) FILTER (WHERE s.id IS NOT NULL), '[]'::json) AS sessions
       FROM projects p
       LEFT JOIN listening_sessions s ON s.project_id = p.id
      WHERE p.id = $1 AND p.owner_id = $2
      GROUP BY p.id`, [projectId, ownerId]);
  return rows[0] || null;
}

export async function createProject(ownerId, input) {
  const id = randomUUID();
  const { rows } = await pool.query(
    `INSERT INTO projects (id, owner_id, name, description)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, description, created_at AS "createdAt"`,
    [id, ownerId, input.name, input.description]);
  return { ...rows[0], sessionCount: 0 };
}

export async function createSession(ownerId, projectId, input) {
  const project = await pool.query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [projectId, ownerId]);
  if (!project.rowCount) return null;
  const id = randomUUID();
  const { rows } = await pool.query(
    `INSERT INTO listening_sessions (id, project_id, title, artist, music_source)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, title, artist, music_source AS "musicSource", played_at AS "playedAt"`,
    [id, projectId, input.title, input.artist, input.musicSource]);
  return rows[0];
}

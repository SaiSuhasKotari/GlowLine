import { randomUUID } from 'node:crypto';
import { pool } from './db/postgres.js';
import { redisCache } from './db/redis-cache.js';
import { sequelize, Project, ProjectEvent, ListeningSession } from './db/orm.js';
import { publish } from './realtime.js';

export async function listProjects(ownerId, report = () => {}) {
  const cacheKey = `projects:${ownerId}`;
  const cached = await redisCache.get(cacheKey);
  if (Array.isArray(cached)) { report('HIT'); return cached; }
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.description, p.created_at AS "createdAt",
            COUNT(s.id)::int AS "sessionCount"
       FROM projects p
       LEFT JOIN listening_sessions s ON s.project_id = p.id
      WHERE p.owner_id = $1
      GROUP BY p.id
      ORDER BY p.updated_at DESC`, [ownerId]);
  const stored = await redisCache.set(cacheKey, rows, 30);
  report(stored ? 'MISS' : 'BYPASS');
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
  const project = await sequelize.transaction(async transaction => {
    const created = await Project.create({ id, ownerId, name: input.name, description: input.description }, { transaction });
    await ProjectEvent.create({ projectId: id, actorId: ownerId, eventType: 'project.created', details: { name: input.name } }, { transaction });
    return created.toJSON();
  });
  await redisCache.del(`projects:${ownerId}`);
  publish(ownerId, { type: 'project.created', project: { id: project.id, name: project.name } });
  return { id: project.id, name: project.name, description: project.description, createdAt: project.createdAt, sessionCount: 0 };
}

export async function createSession(ownerId, projectId, input) {
  const id = randomUUID();
  const created = await sequelize.transaction(async transaction => {
    const project = await Project.findOne({ where: { id: projectId, ownerId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!project) return null;
    const session = await ListeningSession.create({ id, projectId, title: input.title, artist: input.artist, musicSource: input.musicSource }, { transaction });
    await project.update({ updatedAt: new Date() }, { transaction });
    await ProjectEvent.create({ projectId, actorId: ownerId, eventType: 'session.created', details: { title: input.title, source: input.musicSource } }, { transaction });
    return session.toJSON();
  });
  if (!created) return null;
  await redisCache.del(`projects:${ownerId}`);
  publish(ownerId, { type: 'session.created', projectId, title: created.title, musicSource: created.musicSource });
  return { id: created.id, title: created.title, artist: created.artist, musicSource: created.musicSource, playedAt: created.playedAt };
}

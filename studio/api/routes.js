import express, { Router } from 'express';
import mongoose from 'mongoose';
import { ApiError, asyncRoute } from './errors.js';
import { Preset, PresetCollection } from './db/mongo.js';
import { createProject, createSession, getProject, listProjects } from './projects.js';
import { generatePreset, streamPreset } from './ai.js';
import { pool } from './db/postgres.js';
import { authInputSchema, knowledgeInputSchema, knowledgeSearchSchema, presetInputSchema, projectInputSchema, promptInputSchema, roleChangeSchema, sceneConfigSchema, sessionInputSchema } from './validation.js';
import { z } from 'zod';
import { collectionInputSchema, safeText } from './validation.js';
import { createUser, findUserByEmail } from './db/postgres.js';
import { addKnowledge, retrievePromptReferences, searchKnowledge } from './knowledge.js';
import { authenticate, createRateLimiter, hashPassword, issueToken, requireRole, verifyPassword } from './security.js';
import { getAiUsage } from './usage.js';
import { createCheckout } from './billing.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const router = Router();
const here = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(here, '..', 'uploads');
const aiLimiter = createRateLimiter({ limit: 10, windowMs: 60_000, keyPrefix: 'ai' });
const authLimiter = createRateLimiter({ limit: 12, windowMs: 60_000, keyPrefix: 'auth' });
router.use(createRateLimiter({ limit: 120, windowMs: 60_000, keyPrefix: 'api' }));
const ownerId = req => req.auth?.sub || req.app.locals.owner.id;
// Auth can be enabled for a deployed instance without disrupting the no-login coursework preview.
router.use((req, _res, next) => {
  if (req.path === '/health' || req.path.startsWith('/auth/')) return next();
  if (process.env.AUTH_REQUIRED !== 'true') return next();
  return authenticate(req, _res, next);
});
const objectIdIsValid = id => mongoose.isValidObjectId(id);
const toPreset = doc => ({
  id: String(doc._id), projectId: doc.projectId, name: doc.name, prompt: doc.prompt,
  config: doc.config, collectionId: doc.collectionId ? String(doc.collectionId._id || doc.collectionId) : null, collectionName: doc.collectionId?.name || null, coverImageId: doc.coverImageId || null, createdAt: doc.createdAt, updatedAt: doc.updatedAt
});

router.get('/health', asyncRoute(async (_req, res) => {
  const postgres = await pool.query('SELECT 1').then(() => true).catch(() => false);
  const mongo = mongoose.connection.readyState === 1;
  const redis = await import('./db/redis-cache.js').then(({ redisCache }) => redisCache.ping());
  const healthy = postgres && mongo && (process.env.REDIS_ENABLED !== 'true' || redis);
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', authRequired: process.env.AUTH_REQUIRED === 'true', services: { postgres, mongo, redis } });
}));

router.post('/auth/register', authLimiter, asyncRoute(async (req, res) => {
  const input = authInputSchema.parse(req.body);
  const existing = await findUserByEmail(input.email);
  if (existing) throw new ApiError(409, 'EMAIL_EXISTS', 'An account with that email already exists.');
  const user = await createUser(input.email, await hashPassword(input.password));
  const token = issueToken(user, process.env.JWT_SECRET);
  res.status(201).json({ user: { id: user.id, email: user.email, role: user.role }, token });
}));

router.post('/auth/login', authLimiter, asyncRoute(async (req, res) => {
  const input = authInputSchema.parse(req.body);
  const user = await findUserByEmail(input.email);
  if (!user?.password_hash || !(await verifyPassword(input.password, user.password_hash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  res.json({ user: { id: user.id, email: user.email, role: user.role }, token: issueToken(user, process.env.JWT_SECRET) });
}));

router.get('/auth/me', authenticate, asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT id, email, role FROM studio_users WHERE id = $1', [req.auth.sub]);
  if (!rows[0]) throw new ApiError(401, 'UNAUTHORIZED', 'This account no longer exists.');
  res.json({ user: rows[0] });
}));

router.get('/admin/usage', authenticate, requireRole('admin', 'owner'), asyncRoute(async (req, res) => {
  res.json({ usage: await getAiUsage(ownerId(req)) });
}));

router.patch('/admin/users/:userId/role', authenticate, requireRole('admin'), asyncRoute(async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.userId).success) throw new ApiError(400, 'INVALID_USER_ID', 'User id is invalid.');
  const { role } = roleChangeSchema.parse(req.body);
  const { rows } = await pool.query('UPDATE studio_users SET role = $1 WHERE id = $2 RETURNING id, email, role', [role, req.params.userId]);
  if (!rows[0]) throw new ApiError(404, 'USER_NOT_FOUND', 'That user was not found.');
  res.json({ user: rows[0] });
}));

router.get('/projects', asyncRoute(async (req, res) => {
  res.json({ projects: await listProjects(ownerId(req)) });
}));

router.post('/projects', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account can view data but cannot create projects.');
  const input = projectInputSchema.parse(req.body);
  res.status(201).json({ project: await createProject(ownerId(req), input) });
}));

router.get('/projects/:projectId', asyncRoute(async (req, res) => {
  const projectId = z.string().uuid().parse(req.params.projectId);
  const project = await getProject(ownerId(req), projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  res.json({ project });
}));

router.post('/projects/:projectId/sessions', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot add sessions.');
  const projectId = z.string().uuid().parse(req.params.projectId);
  const input = sessionInputSchema.parse(req.body);
  const session = await createSession(ownerId(req), projectId, input);
  if (!session) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  res.status(201).json({ session });
}));

router.post('/billing/checkout', authenticate, asyncRoute(async (req, res) => {
  if (req.auth.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot start checkout.');
  res.status(201).json(await createCheckout(req.auth.sub));
}));

router.get('/billing/status', authenticate, asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT status, created_at, paid_at FROM studio_checkouts WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 10', [req.auth.sub]);
  res.json({ checkouts: rows });
}));

// References must belong to the current owner, even when the ObjectId is valid.
async function requireOwnedCollection(id, owner) {
  if (!id) return;
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ApiError(400, 'INVALID_COLLECTION_ID', 'Collection id is invalid.');
  if (!await PresetCollection.exists({ _id: id, ownerId: owner })) {
    throw new ApiError(404, 'COLLECTION_NOT_FOUND', 'Collection was not found.');
  }
}

router.get('/collections', asyncRoute(async (req, res) => {
  const collections = await PresetCollection.find({ ownerId: ownerId(req) }).sort({ name: 1 }).lean();
  res.json({ collections: collections.map(c => ({ id: String(c._id), name: c.name })) });
}));

router.post('/collections', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot create collections.');
  const input = collectionInputSchema.parse(req.body);
  const collection = await PresetCollection.create({ ownerId: ownerId(req), name: input.name });
  res.status(201).json({ collection: { id: String(collection._id), name: collection.name } });
}));

router.get('/collections/:collectionId/presets', asyncRoute(async (req, res) => {
  await requireOwnedCollection(req.params.collectionId, ownerId(req));
  const presets = await Preset.find({ ownerId: ownerId(req), collectionId: req.params.collectionId }).lean();
  res.json({ presets: presets.map(toPreset) });
}));

router.get('/presets/stats', asyncRoute(async (req, res) => {
  const projectId = req.query.projectId ? z.string().uuid().parse(req.query.projectId) : null;
  const match = { ownerId: ownerId(req), ...(projectId ? { projectId } : {}) };
  const stats = await Preset.aggregate([
    { $match: match }, { $group: { _id: '$config.style', count: { $sum: 1 }, averageIntensity: { $avg: '$config.intensity' } } },
    { $sort: { count: -1, _id: 1 } }
  ]);
  res.json({ stats: stats.map(row => ({ style: row._id, count: row.count, averageIntensity: row.averageIntensity })) });
}));

router.get('/presets', asyncRoute(async (req, res) => {
  const projectId = req.query.projectId ? z.string().uuid().parse(req.query.projectId) : null;
  const filter = { ownerId: ownerId(req), ...(projectId ? { projectId } : {}) };
  const docs = await Preset.find(filter).sort({ updatedAt: -1 })
    .populate({ path: 'collectionId', match: { ownerId: ownerId(req) }, select: 'name' }).lean();
  res.json({ presets: docs.map(toPreset) });
}));

router.post('/presets', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot create presets.');
  const input = presetInputSchema.parse(req.body);
  const project = await getProject(ownerId(req), input.projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Create or select a project before saving a preset.');
  await requireOwnedCollection(input.collectionId, ownerId(req));
  const doc = await Preset.create({ ...input, ownerId: ownerId(req) });
  res.status(201).json({ preset: toPreset(doc) });
}));

router.post('/ai/presets/generate', aiLimiter, asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot generate presets.');
  const { projectId, prompt } = promptInputSchema.parse(req.body);
  const project = await getProject(ownerId(req), projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  const references = await retrievePromptReferences(ownerId(req), prompt);
  res.json({ suggestion: await generatePreset(prompt, ownerId(req), references) });
}));

router.post('/ai/presets/stream', aiLimiter, asyncRoute(async (req, res) => {
  const { projectId, prompt } = promptInputSchema.parse(req.body);
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot generate presets.');
  if (!await getProject(ownerId(req), projectId)) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  const references = await retrievePromptReferences(ownerId(req), prompt);
  res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
  res.flushHeaders?.();
  try {
    const suggestion = await streamPreset(prompt, ownerId(req), delta => res.write(`event: delta\ndata: ${JSON.stringify({ delta })}\n\n`), references);
    res.write(`event: complete\ndata: ${JSON.stringify({ suggestion })}\n\n`);
  } catch (error) {
    res.write(`event: error\ndata: ${JSON.stringify({ error: error.message || 'AI stream failed.' })}\n\n`);
  } finally { res.end(); }
}));

router.post('/knowledge', aiLimiter, asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot add reference notes.');
  const input = knowledgeInputSchema.parse(req.body);
  res.status(201).json({ document: await addKnowledge(ownerId(req), input.sourceName, input.content) });
}));

router.get('/knowledge/search', aiLimiter, asyncRoute(async (req, res) => {
  const input = knowledgeSearchSchema.parse(req.query);
  res.json({ results: await searchKnowledge(ownerId(req), input.query, input.limit) });
}));

router.post('/uploads', express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '2mb' }), asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot upload files.');
  const mime = req.get('content-type');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime) || !Buffer.isBuffer(req.body) || !req.body.length) {
    throw new ApiError(400, 'INVALID_UPLOAD', 'Upload a non-empty PNG, JPEG, or WebP image.');
  }
  const signatureOk = mime === 'image/png' ? req.body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : mime === 'image/jpeg' ? req.body[0] === 0xff && req.body[1] === 0xd8
      : req.body.subarray(0, 4).toString() === 'RIFF' && req.body.subarray(8, 12).toString() === 'WEBP';
  if (!signatureOk) throw new ApiError(415, 'FILE_TYPE_MISMATCH', 'The file contents do not match the declared image type.');
  const originalName = path.basename(String(req.query.name || 'artwork')).slice(0, 180);
  const storedName = `${randomUUID()}.${mime.split('/')[1].replace('jpeg', 'jpg')}`;
  const quota = await pool.query('SELECT COALESCE(SUM(byte_size), 0)::int AS bytes FROM studio_uploads WHERE owner_id = $1', [ownerId(req)]);
  if (quota.rows[0].bytes + req.body.length > 25 * 1024 * 1024) throw new ApiError(413, 'UPLOAD_QUOTA_EXCEEDED', 'Your image storage limit is 25 MB. Remove an old image and try again.');
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.join(uploadsDir, storedName), req.body, { flag: 'wx' });
  const { rows } = await pool.query(
    `INSERT INTO studio_uploads (owner_id, original_name, stored_name, mime_type, byte_size)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, original_name AS "originalName", mime_type AS "mimeType", byte_size AS "byteSize"`,
    [ownerId(req), originalName, storedName, mime, req.body.length]
  );
  res.status(201).json({ file: rows[0] });
}));

router.get('/uploads/:uploadId', asyncRoute(async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.uploadId).success) throw new ApiError(400, 'INVALID_UPLOAD_ID', 'Upload id is invalid.');
  const { rows } = await pool.query(
    'SELECT stored_name, mime_type FROM studio_uploads WHERE id = $1 AND owner_id = $2',
    [req.params.uploadId, ownerId(req)]
  );
  if (!rows[0]) throw new ApiError(404, 'UPLOAD_NOT_FOUND', 'That image was not found.');
  const bytes = await fs.readFile(path.join(uploadsDir, rows[0].stored_name));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(rows[0].mime_type).send(bytes);
}));

router.get('/presets/:presetId', asyncRoute(async (req, res) => {
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const doc = await Preset.findOne({ _id: req.params.presetId, ownerId: ownerId(req) }).lean();
  if (!doc) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.json({ preset: toPreset(doc) });
}));

const presetPatchSchema = z.object({
  name: z.string().trim().min(2).max(60).pipe(safeText()).optional(),
  prompt: z.string().trim().min(8).max(500).pipe(safeText()).optional(),
  config: sceneConfigSchema.optional(),
  collectionId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
  coverImageId: z.string().uuid().nullable().optional()
}).strict().refine(body => Object.keys(body).length > 0, 'At least one field is required.');

router.patch('/presets/:presetId', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot edit presets.');
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const patch = presetPatchSchema.parse(req.body);
  await requireOwnedCollection(patch.collectionId, ownerId(req));
  const doc = await Preset.findOneAndUpdate(
    { _id: req.params.presetId, ownerId: ownerId(req) },
    { $set: patch }, { new: true, runValidators: true, strict: 'throw' }
  );
  if (!doc) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.json({ preset: toPreset(doc) });
}));

router.delete('/presets/:presetId', asyncRoute(async (req, res) => {
  if (req.auth?.role === 'viewer') throw new ApiError(403, 'FORBIDDEN', 'Your account cannot delete presets.');
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const result = await Preset.deleteOne({ _id: req.params.presetId, ownerId: ownerId(req) });
  if (!result.deletedCount) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.status(204).end();
}));

import { Router } from 'express';
import mongoose from 'mongoose';
import { ApiError, asyncRoute } from './errors.js';
import { Preset } from './db/mongo.js';
import { createProject, createSession, getProject, listProjects } from './projects.js';
import { generatePreset } from './ai.js';
import { pool } from './db/postgres.js';
import { presetInputSchema, projectInputSchema, promptInputSchema, sceneConfigSchema, sessionInputSchema } from './validation.js';
import { z } from 'zod';

export const router = Router();
const objectIdIsValid = id => mongoose.isValidObjectId(id);
const toPreset = doc => ({
  id: String(doc._id), projectId: doc.projectId, name: doc.name, prompt: doc.prompt,
  config: doc.config, createdAt: doc.createdAt, updatedAt: doc.updatedAt
});

router.get('/health', asyncRoute(async (_req, res) => {
  const postgres = await pool.query('SELECT 1').then(() => true).catch(() => false);
  const mongo = mongoose.connection.readyState === 1;
  const healthy = postgres && mongo;
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', services: { postgres, mongo } });
}));

router.get('/projects', asyncRoute(async (req, res) => {
  res.json({ projects: await listProjects(req.app.locals.owner.id) });
}));

router.post('/projects', asyncRoute(async (req, res) => {
  const input = projectInputSchema.parse(req.body);
  res.status(201).json({ project: await createProject(req.app.locals.owner.id, input) });
}));

router.get('/projects/:projectId', asyncRoute(async (req, res) => {
  const projectId = z.string().uuid().parse(req.params.projectId);
  const project = await getProject(req.app.locals.owner.id, projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  res.json({ project });
}));

router.post('/projects/:projectId/sessions', asyncRoute(async (req, res) => {
  const projectId = z.string().uuid().parse(req.params.projectId);
  const input = sessionInputSchema.parse(req.body);
  const session = await createSession(req.app.locals.owner.id, projectId, input);
  if (!session) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  res.status(201).json({ session });
}));

router.get('/presets', asyncRoute(async (req, res) => {
  const projectId = req.query.projectId ? z.string().uuid().parse(req.query.projectId) : null;
  const filter = { ownerId: req.app.locals.owner.id, ...(projectId ? { projectId } : {}) };
  const docs = await Preset.find(filter).sort({ updatedAt: -1 }).lean();
  res.json({ presets: docs.map(toPreset) });
}));

router.post('/presets', asyncRoute(async (req, res) => {
  const input = presetInputSchema.parse(req.body);
  const project = await getProject(req.app.locals.owner.id, input.projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Create or select a project before saving a preset.');
  const doc = await Preset.create({ ...input, ownerId: req.app.locals.owner.id });
  res.status(201).json({ preset: toPreset(doc) });
}));

router.post('/ai/presets/generate', asyncRoute(async (req, res) => {
  const { projectId, prompt } = promptInputSchema.parse(req.body);
  const project = await getProject(req.app.locals.owner.id, projectId);
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'That GlowLine project was not found.');
  res.json({ suggestion: await generatePreset(prompt) });
}));

router.get('/presets/:presetId', asyncRoute(async (req, res) => {
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const doc = await Preset.findOne({ _id: req.params.presetId, ownerId: req.app.locals.owner.id }).lean();
  if (!doc) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.json({ preset: toPreset(doc) });
}));

const presetPatchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  prompt: z.string().trim().min(8).max(500).optional(),
  config: sceneConfigSchema.optional()
}).strict().refine(body => Object.keys(body).length > 0, 'At least one field is required.');

router.patch('/presets/:presetId', asyncRoute(async (req, res) => {
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const patch = presetPatchSchema.parse(req.body);
  const doc = await Preset.findOneAndUpdate(
    { _id: req.params.presetId, ownerId: req.app.locals.owner.id },
    { $set: patch }, { new: true, runValidators: true, strict: 'throw' }
  );
  if (!doc) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.json({ preset: toPreset(doc) });
}));

router.delete('/presets/:presetId', asyncRoute(async (req, res) => {
  if (!objectIdIsValid(req.params.presetId)) throw new ApiError(400, 'INVALID_PRESET_ID', 'Preset id is invalid.');
  const result = await Preset.deleteOne({ _id: req.params.presetId, ownerId: req.app.locals.owner.id });
  if (!result.deletedCount) throw new ApiError(404, 'PRESET_NOT_FOUND', 'That preset was not found.');
  res.status(204).end();
}));

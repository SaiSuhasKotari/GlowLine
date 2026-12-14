import { z } from 'zod';

export const sceneConfigSchema = z.object({
  style: z.enum(['aurora', 'orbit', 'comet', 'breathe']),
  motion: z.enum(['beat', 'steady']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  intensity: z.number().min(0.2).max(1),
  rationale: z.string().trim().min(5).max(180)
}).strict();

export const presetInputSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(2).max(60),
  prompt: z.string().trim().min(8).max(500),
  config: sceneConfigSchema,
  coverImageId: z.string().uuid().optional()
}).strict();

export const projectInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default('')
}).strict();

export const sessionInputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  artist: z.string().trim().max(160).default(''),
  musicSource: z.enum(['spotify', 'apple', 'amazon', 'youtube-music'])
}).strict();

export const promptInputSchema = z.object({
  projectId: z.string().uuid(),
  prompt: z.string().trim().min(8).max(500)
}).strict();

export const authInputSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(128)
}).strict();

export const knowledgeInputSchema = z.object({
  sourceName: z.string().trim().min(1).max(180),
  content: z.string().trim().min(20).max(12_000)
}).strict();

export const knowledgeSearchSchema = z.object({
  query: z.string().trim().min(3).max(1000),
  limit: z.coerce.number().int().min(1).max(10).default(5)
}).strict();

export const roleChangeSchema = z.object({ role: z.enum(['admin', 'owner', 'viewer']) }).strict();

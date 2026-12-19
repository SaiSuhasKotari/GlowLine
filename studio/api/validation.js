import sanitizeHtml from 'sanitize-html';
import { z } from 'zod';

// Reject non-printing control characters while preserving ordinary text and line breaks.
export const safeText = () => z.string().trim().refine(value => !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value), 'Invalid control characters.')
  .transform(value => value.normalize('NFC'))
  .refine(value => !/<[!/?a-z]/i.test(value) || sanitizeHtml(value, {
    allowedTags: [], allowedAttributes: {}, disallowedTagsMode: 'discard'
  }) === value, 'Use plain text without HTML tags.');

export const sceneConfigSchema = z.object({
  style: z.enum(['aurora', 'orbit', 'comet', 'breathe', 'lightning', 'plasma', 'storm']),
  motion: z.enum(['beat', 'steady']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  intensity: z.number().min(0.2).max(1),
  rationale: z.string().trim().min(5).max(180).pipe(safeText())
}).strict();

export const presetInputSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().trim().min(2).max(60).pipe(safeText()),
  prompt: z.string().trim().min(8).max(500).pipe(safeText()),
  config: sceneConfigSchema,
  collectionId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  coverImageId: z.string().uuid().optional()
}).strict();

export const projectInputSchema = z.object({
  name: z.string().trim().min(2).max(80).pipe(safeText()),
  description: z.string().trim().max(500).pipe(safeText()).default('')
}).strict();

export const sessionInputSchema = z.object({
  title: z.string().trim().min(1).max(160).pipe(safeText()),
  artist: z.string().trim().max(160).pipe(safeText()).default(''),
  musicSource: z.enum(['spotify', 'apple', 'amazon', 'youtube-music'])
}).strict();

export const promptInputSchema = z.object({
  projectId: z.string().uuid(),
  prompt: z.string().trim().min(8).max(500).pipe(safeText())
}).strict();

export const authInputSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).max(128)
}).strict();

export const knowledgeInputSchema = z.object({
  sourceName: z.string().trim().min(1).max(180).pipe(safeText()),
  content: z.string().trim().min(20).max(12_000).pipe(safeText())
}).strict();

export const knowledgeSearchSchema = z.object({
  query: z.string().trim().min(3).max(1000).pipe(safeText()),
  limit: z.coerce.number().int().min(1).max(10).default(5)
}).strict();

export const roleChangeSchema = z.object({ role: z.enum(['admin', 'owner', 'viewer']) }).strict();

export const collectionInputSchema = z.object({ name: z.string().trim().min(2).max(60).pipe(safeText()) }).strict();

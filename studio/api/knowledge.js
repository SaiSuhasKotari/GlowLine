import OpenAI from 'openai';
import { pool } from './db/postgres.js';
import { ApiError } from './errors.js';
import { recordAiUsage } from './usage.js';

const embeddingModel = process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small';
function client() {
  if (!process.env.OPENAI_API_KEY) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'Add OPENAI_API_KEY to enable knowledge search.');
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}
function cosine(a, b) {
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { dot += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}

export async function addKnowledge(ownerId, sourceName, content) {
  const ai = client();
  const response = await ai.embeddings.create({ model: embeddingModel, input: content.slice(0, 12_000) });
  const vector = response.data?.[0]?.embedding;
  if (!vector?.length) throw new ApiError(502, 'EMBEDDING_EMPTY', 'The embedding provider returned no vector.');
  await recordAiUsage(ownerId, 'embedding', response.usage);
  const { rows } = await pool.query(
    `INSERT INTO preset_knowledge (owner_id, source_name, content, embedding)
     VALUES ($1, $2, $3, $4::jsonb) RETURNING id, source_name AS "sourceName", created_at AS "createdAt"`,
    [ownerId, sourceName, content.slice(0, 12_000), JSON.stringify(vector)]
  );
  return rows[0];
}

export async function searchKnowledge(ownerId, query, limit = 5) {
  const ai = client();
  const response = await ai.embeddings.create({ model: embeddingModel, input: query.slice(0, 1000) });
  const vector = response.data?.[0]?.embedding;
  await recordAiUsage(ownerId, 'embedding-search', response.usage);
  const { rows } = await pool.query(
    `SELECT id, source_name AS "sourceName", content, embedding FROM preset_knowledge
      WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`, [ownerId]
  );
  return rows.map(row => ({ id: row.id, sourceName: row.sourceName, content: row.content,
    score: cosine(vector, row.embedding) })).sort((a, b) => b.score - a.score).slice(0, limit);
}

// Use saved references during generation; skip the paid embedding request when the owner has no notes.
export async function retrievePromptReferences(ownerId, prompt, limit = 3) {
  const { rows } = await pool.query('SELECT EXISTS (SELECT 1 FROM preset_knowledge WHERE owner_id = $1) AS has_notes', [ownerId]);
  if (!rows[0]?.has_notes) return [];
  return searchKnowledge(ownerId, prompt, limit);
}

import { pool } from './db/postgres.js';

// Estimates use configurable per-million-token rates. They are marked estimated because provider pricing can change.
export async function recordAiUsage(ownerId, feature, usage = {}) {
  if (!ownerId) return;
  const input = Math.max(0, Number(usage.input_tokens || 0));
  const output = Math.max(0, Number(usage.output_tokens || 0));
  const isEmbedding = feature.startsWith('embedding');
  const inputRate = Number(isEmbedding ? (process.env.OPENAI_EMBEDDING_USD_PER_MILLION || 0.02) : (process.env.OPENAI_INPUT_USD_PER_MILLION || 0.40));
  const outputRate = Number(isEmbedding ? 0 : (process.env.OPENAI_OUTPUT_USD_PER_MILLION || 1.60));
  const estimate = input * inputRate / 1_000_000 + output * outputRate / 1_000_000;
  await pool.query(
    'INSERT INTO ai_usage (owner_id, feature, input_tokens, output_tokens, estimated_usd) VALUES ($1, $2, $3, $4, $5)',
    [ownerId, feature, input, output, estimate]
  );
}

export async function getAiUsage(ownerId) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS requests, COALESCE(SUM(input_tokens), 0)::int AS "inputTokens",
            COALESCE(SUM(output_tokens), 0)::int AS "outputTokens",
            COALESCE(SUM(estimated_usd), 0)::float AS "estimatedUsd"
       FROM ai_usage WHERE owner_id = $1`, [ownerId]
  );
  return rows[0];
}

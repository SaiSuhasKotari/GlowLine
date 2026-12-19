import test from 'node:test';
import assert from 'node:assert/strict';
import { redisCache } from '../db/redis-cache.js';
test('disabled Redis falls back to the database without inventing a cache hit', async () => {
  process.env.REDIS_ENABLED='false';
  assert.equal(await redisCache.get('projects:unit'),null);
  assert.equal(await redisCache.set('projects:unit',[]),false);
  assert.equal(await redisCache.incrWindow('rate:unit',10),null);
});

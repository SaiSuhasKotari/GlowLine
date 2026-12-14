import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, issueToken, verifyPassword, verifyToken } from '../security.js';

test('password hashes verify only the original password', async () => {
  const digest = await hashPassword('a-long-demo-password');
  assert.equal(await verifyPassword('a-long-demo-password', digest), true);
  assert.equal(await verifyPassword('another-password', digest), false);
});

test('JWT verifies signature and expiration', () => {
  const now = 1_800_000_000_000;
  const token = issueToken({ id: 'user-1', role: 'owner' }, 'test-secret-that-is-long-enough', now);
  assert.equal(verifyToken(token, 'test-secret-that-is-long-enough', now)?.sub, 'user-1');
  assert.equal(verifyToken(token, 'wrong-secret', now), null);
  assert.equal(verifyToken(token, 'test-secret-that-is-long-enough', now + 9 * 60 * 60 * 1000), null);
});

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
  const token = issueToken({ id: 'a31b10b9-f6cb-49e0-b64f-59a486d24193', role: 'owner' }, 'test-secret-that-is-long-enough-for-unit-tests', now);
  assert.equal(verifyToken(token, 'test-secret-that-is-long-enough-for-unit-tests', now)?.sub, 'a31b10b9-f6cb-49e0-b64f-59a486d24193');
  assert.equal(verifyToken(token, 'a-different-test-secret-that-is-long-enough', now), null);
  assert.equal(verifyToken(token, 'test-secret-that-is-long-enough-for-unit-tests', now + 9 * 60 * 60 * 1000), null);
});

test('JWT rejects tampering and invalid roles', () => {
  const secret = 'test-secret-that-is-long-enough-for-unit-tests';
  const id = 'a31b10b9-f6cb-49e0-b64f-59a486d24193';
  const token = issueToken({ id, role: 'owner' }, secret);
  assert.equal(verifyToken(token.replace(/.$/, token.endsWith('A') ? 'B' : 'A'), secret), null);
  assert.equal(verifyToken(issueToken({ id, role: 'unknown' }, secret), secret), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { authInputSchema, projectInputSchema, sessionInputSchema } from '../validation.js';

test('project validation trims text and rejects short names', () => {
  assert.equal(projectInputSchema.parse({ name: '  Night set  ' }).name, 'Night set');
  assert.equal(projectInputSchema.safeParse({ name: 'x' }).success, false);
});

test('session validation only allows the four supported music services', () => {
  assert.equal(sessionInputSchema.safeParse({ title: 'Song', musicSource: 'spotify' }).success, true);
  assert.equal(sessionInputSchema.safeParse({ title: 'Song', musicSource: 'browser-audio' }).success, false);
});

test('registration requires a valid email and long password', () => {
  assert.equal(authInputSchema.safeParse({ email: 'sai@example.com', password: 'a-long-password' }).success, true);
  assert.equal(authInputSchema.safeParse({ email: 'bad', password: 'short' }).success, false);
});

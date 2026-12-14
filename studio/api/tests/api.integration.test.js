import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server.js';

test('API returns consistent JSON errors for invalid input and unknown routes', async t => {
  process.env.AUTH_REQUIRED = 'false';
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const invalid = await fetch(`${base}/api/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, 'VALIDATION_ERROR');

  const missing = await fetch(`${base}/api/no-such-route`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'ROUTE_NOT_FOUND');
});

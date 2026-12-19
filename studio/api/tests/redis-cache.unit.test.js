import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { redisCache } from '../db/redis-cache.js';

// Exercise the real RESP client against a local test server, without requiring Redis.
test('Redis cache round-trips Unicode and invalidates entries', async () => {
  const values = new Map();
  const server = net.createServer(socket => {
    let buffer = Buffer.alloc(0);
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      let pos = buffer.indexOf('\r\n') + 2;
      if (pos < 2) return;
      const count = Number(buffer.subarray(1, pos - 2).toString()), parts = [];
      for (let i = 0; i < count; i++) {
        const end = buffer.indexOf('\r\n', pos);
        if (end < 0) return;
        const length = Number(buffer.subarray(pos + 1, end).toString());
        if (buffer.length < end + 2 + length + 2) return;
        parts.push(buffer.subarray(end + 2, end + 2 + length).toString());
        pos = end + 2 + length + 2;
      }
      const [command, key, value] = parts;
      if (command === 'SET') { values.set(key, value); socket.end('+OK\r\n'); }
      else if (command === 'DEL') { values.delete(key); socket.end(':1\r\n'); }
      else if (command === 'GET') {
        const result = values.get(key);
        socket.end(result === undefined ? '$-1\r\n' : '$' + Buffer.byteLength(result) + '\r\n' + result + '\r\n');
      } else socket.end('-ERR unknown command\r\n');
    });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const old = { enabled: process.env.REDIS_ENABLED, port: process.env.REDIS_PORT, host: process.env.REDIS_HOST };
  process.env.REDIS_ENABLED = 'true'; process.env.REDIS_HOST = '127.0.0.1'; process.env.REDIS_PORT = String(server.address().port);
  try {
    assert.equal(await redisCache.set('projects:owner', [{ name: 'రాత్రి 🎵' }], 30), true);
    assert.deepEqual(await redisCache.get('projects:owner'), [{ name: 'రాత్రి 🎵' }]);
    await redisCache.del('projects:owner');
    assert.equal(await redisCache.get('projects:owner'), null);
  } finally {
    for (const [key, value] of Object.entries({ REDIS_ENABLED: old.enabled, REDIS_PORT: old.port, REDIS_HOST: old.host })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await new Promise(resolve => server.close(resolve));
  }
});

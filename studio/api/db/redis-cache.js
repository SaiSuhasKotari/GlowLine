import { createClient } from 'redis';

let client, connecting;
async function connection() {
  if (client?.isReady) return client;
  if (!connecting) {
    client = createClient({
      ...(process.env.REDIS_URL ? { url: process.env.REDIS_URL } : {}),
      socket: {
        ...(!process.env.REDIS_URL && { host: process.env.REDIS_HOST || '127.0.0.1', port: Number(process.env.REDIS_PORT || 6379) }),
        connectTimeout: 800, reconnectStrategy: false
      },
      disableOfflineQueue: true
    });
    client.on('error', err => console.warn('Redis unavailable:', err.code || err.name));
    connecting = client.connect().then(() => client).finally(() => { connecting = null; });
  }
  return connecting;
}

async function attempt(operation, fallback) {
  if (process.env.REDIS_ENABLED !== 'true') return fallback;
  try { return await operation(await connection()); }
  catch { return fallback; }
}

export const redisCache = {
  ping: () => attempt(async r => (await r.ping()) === 'PONG', false),
  get: key => attempt(async r => JSON.parse(await r.get(key)), null),
  set: (key, value, seconds = 30) => attempt(async r =>
    (await r.setEx(key, seconds, JSON.stringify(value))) === 'OK', false),
  del: key => attempt(async r => (await r.del(key)) > 0, false),
  incrWindow: (key, seconds) => attempt(r => r.eval(
    "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
    { keys: [key], arguments: [String(seconds)] }), null),
  close() { if (client?.isOpen) client.destroy(); client = undefined; }
};

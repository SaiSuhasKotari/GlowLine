import net from 'node:net';

// A tiny RESP client keeps Redis optional for local preview while using the standard Redis protocol.
function command(parts, timeoutMs = 700) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: process.env.REDIS_HOST || '127.0.0.1', port: Number(process.env.REDIS_PORT || 6379) });
    let data = Buffer.alloc(0);
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('Redis timeout')); }, timeoutMs);
    socket.once('connect', () => {
      const payload = `*${parts.length}\r\n${parts.map(value => `$${Buffer.byteLength(String(value))}\r\n${value}\r\n`).join('')}`;
      socket.write(payload);
    });
    socket.on('data', chunk => {
      data = Buffer.concat([data, chunk]);
      const end = data.indexOf('\r\n');
      if (end < 0) return;
      const header = String.fromCharCode(data[0]), value = data.subarray(1, end).toString();
      const length = Number(value);
      if (header === '$' && length >= 0 && data.length < end + 2 + length + 2) return;
      clearTimeout(timer); socket.end();
      if (header === '-') { reject(new Error(value)); return; }
      if (!['$', '+', ':'].includes(header)) { reject(new Error('Unsupported Redis reply')); return; }
      resolve(header === '$' ? (length === -1 ? null : data.subarray(end + 2, end + 2 + length).toString()) : value);
    });
    socket.once('error', error => { clearTimeout(timer); reject(error); });
    socket.once('close', () => clearTimeout(timer));
  });
}

export const redisCache = {
  async ping() {
    if (process.env.REDIS_ENABLED !== 'true') return false;
    try { return (await command(['PING'])) === 'PONG'; }
    catch { return false; }
  },
  async get(key) {
    if (process.env.REDIS_ENABLED !== 'true') return null;
    try { const value = await command(['GET', key]); return value && value !== 'nil' ? JSON.parse(value) : null; }
    catch { return null; }
  },
  async set(key, value, seconds = 30) {
    if (process.env.REDIS_ENABLED !== 'true') return false;
    try { await command(['SET', key, JSON.stringify(value), 'EX', seconds]); return true; }
    catch { return false; }
  },
  async del(key) {
    if (process.env.REDIS_ENABLED !== 'true') return false;
    try { await command(['DEL', key]); return true; }
    catch { return false; }
  },
  async incrWindow(key, seconds) {
    if (process.env.REDIS_ENABLED !== 'true') return null;
    try {
      const count = Number(await command(['EVAL', "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n", 1, key, seconds]));
      return Number.isFinite(count) ? count : null;
    } catch { return null; }
  }
};

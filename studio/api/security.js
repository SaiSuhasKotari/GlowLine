import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { redisCache } from './db/redis-cache.js';

const scrypt = promisify(scryptCb);
const b64url = value => Buffer.from(value).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(String(password), salt, 64);
  return `scrypt$${salt.toString('base64url')}$${Buffer.from(key).toString('base64url')}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, saltText, keyText] = String(encoded || '').split('$');
  if (algorithm !== 'scrypt' || !saltText || !keyText) return false;
  const expected = Buffer.from(keyText, 'base64url');
  const actual = Buffer.from(await scrypt(String(password), Buffer.from(saltText, 'base64url'), expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function issueToken(user, secret, now = Date.now()) {
  if (!secret) throw new Error('JWT_SECRET is required.');
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ sub: user.id, role: user.role, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 60 * 60 * 8 }));
  const signature = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${signature}`;
}

export function verifyToken(token, secret, now = Date.now()) {
  if (!secret || typeof token !== 'string') return null;
  const [head, body, signature, extra] = token.split('.');
  if (!head || !body || !signature || extra) return null;
  const expected = createHmac('sha256', secret).update(`${head}.${body}`).digest();
  let actual;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const header = JSON.parse(Buffer.from(head, 'base64url').toString());
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (header.alg !== 'HS256' || header.typ !== 'JWT' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.sub || '') ||
        !['owner', 'admin', 'viewer'].includes(claims.role) || !Number.isFinite(claims.exp) ||
        claims.exp <= Math.floor(now / 1000)) return null;
    return claims;
  } catch { return null; }
}

export function authenticate(req, _res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  const claims = match && verifyToken(match[1], process.env.JWT_SECRET);
  if (!claims) return next(Object.assign(new Error('Sign in to continue.'), { status: 401, code: 'UNAUTHORIZED' }));
  req.auth = claims;
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.auth || !roles.includes(req.auth.role)) return next(Object.assign(new Error('You do not have permission to do that.'), { status: 403, code: 'FORBIDDEN' }));
  next();
};

export function createRateLimiter({ limit = 30, windowMs = 60_000, keyPrefix = 'api' } = {}) {
  const hits = new Map();
  return async (req, res, next) => {
    const now = Date.now(), key = req.ip || req.socket.remoteAddress || 'unknown';
    let count = await redisCache.incrWindow(`rate:${keyPrefix}:${key}`, Math.max(1, Math.ceil(windowMs / 1000)));
    if (count === null) {
      let item = hits.get(key);
      if (!item || item.until <= now) { item = { count: 0, until: now + windowMs }; hits.set(key, item); }
      item.count++; count = item.count;
    }
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (count > limit) return next(Object.assign(new Error('Too many requests. Try again shortly.'), { status: 429, code: 'RATE_LIMITED' }));
    if (hits.size > 5000) for (const [id, value] of hits) if (value.until <= now) hits.delete(id);
    next();
  };
}

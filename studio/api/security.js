import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { redisCache } from './db/redis-cache.js';

const scrypt = promisify(scryptCb);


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

const issuer = 'glowline-studio';
const audience = 'glowline-api';
const identity = z.object({ sub: z.string().uuid(), role: z.enum(['owner','admin','viewer']),
  exp: z.number().int(), iat: z.number().int() });
function configured(secret) {
  return typeof secret === 'string' && secret.length >= 32 && !secret.startsWith('replace-with-');
}

export function issueToken(user, secret, now = Date.now()) {
  if (!configured(secret)) throw new Error('Configure JWT_SECRET before signing in.');
  return jwt.sign({ role: user.role, iat: Math.floor(now / 1000) }, secret, {
    algorithm: 'HS256', issuer, audience, subject: user.id, expiresIn: '8h'
  });
}

export function verifyToken(token, secret, now = Date.now()) {
  if (!configured(secret) || typeof token !== 'string') return null;
  try {
    const claims = jwt.verify(token, secret, {
      algorithms: ['HS256'], issuer, audience, clockTimestamp: Math.floor(now / 1000), maxAge: '8h'
    });
    return identity.parse(claims);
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

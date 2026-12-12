import { randomUUID } from 'node:crypto';

// This middleware factory demonstrates a closure: the logger keeps the configured app name.
export function createRequestLogger(appName) {
  return function requestLogger(req, res, next) {
    const requestId = randomUUID();
    const startedAt = process.hrtime.bigint();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      console.info(JSON.stringify({
        app: appName, requestId, method: req.method, path: req.path,
        status: res.statusCode, elapsedMs: Math.round(elapsedMs)
      }));
    });
    next();
  };
}

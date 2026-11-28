import { randomUUID } from 'crypto';

const SKIP = ['/api/health', '/favicon.ico'];

export function requestLogger(req, res, next) {
  if (SKIP.some(p => req.path.startsWith(p))) return next();
  req.requestId = randomUUID();
  req.startTime = Date.now();
  res.setHeader('X-Request-Id', req.requestId);
  res.on('finish', () => {
    const ms = Date.now() - req.startTime;
    const entry = {
      ts: new Date().toISOString(), id: req.requestId,
      method: req.method, path: req.path,
      status: res.statusCode, ms,
      userId: req.user?.userId || null,
      role: req.user?.role || null,
      partner: req.partner?.partnerName || null,
      ip: req.ip,
    };
    if (process.env.NODE_ENV !== 'test') {
      const fn = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'log';
      console[fn]('[REQ]', JSON.stringify(entry));
    }
  });
  next();
}

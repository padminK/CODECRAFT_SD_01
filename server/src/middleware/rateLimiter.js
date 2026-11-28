/**
 * Rate limiting middleware. In-memory store (dev).
 * In production: use rate-limit-redis with ElastiCache to share limits across instances.
 */
import rateLimit from 'express-rate-limit';

export const publicVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.PUBLIC_VERIFY_RATE_LIMIT || '100'),
  keyGenerator: (req) => req.ip || 'unknown',
  message: { error: 'Too many verification requests. Try again in 15 minutes.' },
  standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

export const partnerApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.PARTNER_RATE_LIMIT_MAX || '1000'),
  keyGenerator: (req) => req.headers['x-api-key'] || req.ip || 'unknown',
  message: { error: 'Partner API rate limit exceeded.' },
  standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT || '20'),
  keyGenerator: (req) => req.ip || 'unknown',
  message: { error: 'Too many login attempts. Wait 15 minutes.' },
  standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

export const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '300'),
  keyGenerator: (req) => req.ip || 'unknown',
  message: { error: 'Too many requests. Try again later.' },
  standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

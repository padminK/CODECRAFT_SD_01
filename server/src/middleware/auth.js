import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { PrismaClient, RoleName } from '@prisma/client';

const prisma = new PrismaClient();
export const JWT_SECRET = process.env.JWT_SECRET || 'skillpass_jwt_secret_key_2026';
export const REFRESH_SECRET = process.env.REFRESH_SECRET || 'skillpass_refresh_secret_2026';

/**
 * Hash refresh token for secure database storage
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate Access Token (Short-lived, e.g., 24h)
 */
export function generateAccessToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

// Alias for backwards compatibility
export const generateToken = generateAccessToken;

/**
 * Generate Refresh Token (Longer lived, e.g., 7d)
 */
export function generateRefreshToken(payload) {
  return jwt.sign({ ...payload, nonce: crypto.randomUUID() }, REFRESH_SECRET, { expiresIn: '7d' });
}

/**
 * Common Authentication Middleware
 * Extracts JWT from Authorization header "Bearer <token>" or cookie.
 */
export async function authenticate(req, res, next) {
  try {
    let token = null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies && (req.cookies.token || req.cookies.accessToken)) {
      token = req.cookies.token || req.cookies.accessToken;
    }

    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      
      // Verify account status from database
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, status: true, email: true, fullName: true },
      });

      if (!user || user.status !== 'ACTIVE') {
        return res.status(403).json({ error: 'User account is inactive or suspended.' });
      }

      req.user = decoded;
      return next();
    }

    return res.status(401).json({ error: 'Authentication required. Please provide a valid Bearer token.' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
}

/**
 * Generic Role Guard Middleware
 * Supports multiple allowed roles: requireRoles('DISTRICT_OFFICER', 'STATE_ADMIN')
 */
export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const userRole = req.user.role;
    const isAuthorized = allowedRoles.some((r) => {
      if (r === 'TRAINING_CENTRE') {
        return userRole === 'TRAINING_CENTRE' || userRole === 'TRAINING_CENTRE_ADMIN';
      }
      return userRole === r;
    });

    if (!isAuthorized) {
      return res.status(403).json({
        error: `Forbidden. Role "${userRole}" is not authorized to access this module. Required: [${allowedRoles.join(', ')}].`,
      });
    }

    next();
  };
}

export const requireTrainingCentre = requireRoles('TRAINING_CENTRE', 'TRAINING_CENTRE_ADMIN');
export const requireDistrictOfficer = requireRoles('DISTRICT_OFFICER', 'STATE_ADMIN');
export const requireQualityOfficer = requireRoles('QUALITY_OFFICER', 'STATE_ADMIN');
export const requireStateAdmin = requireRoles('STATE_ADMIN');

/**
 * Partner API Key Authentication Middleware
 * Uses X-API-Key header to authenticate external automated partners.
 */
export async function authenticatePartner(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'Partner authentication required. Missing X-API-Key header.' });
  }

  const partner = await prisma.partnerApiKey.findUnique({
    where: { apiKey: String(apiKey) },
  });

  if (!partner || !partner.isActive) {
    return res.status(403).json({ error: 'Invalid or inactive Partner API Key.' });
  }

  // Update lastUsedAt timestamp
  await prisma.partnerApiKey.update({
    where: { id: partner.id },
    data: { lastUsedAt: new Date() },
  });

  req.partner = partner;
  next();
}

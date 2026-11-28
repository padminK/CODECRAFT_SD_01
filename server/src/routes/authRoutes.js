import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient, RoleName } from '@prisma/client';
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  authenticate,
  REFRESH_SECRET,
} from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

/**
 * Helper to determine user context based on their roles
 */
function resolveUserContext(user) {
  const roles = user.userRoles.map((ur) => ur.role.name);
  
  // Prioritize primary role for platform authentication
  let primaryRole = null;
  if (roles.includes('STATE_ADMIN')) {
    primaryRole = 'STATE_ADMIN';
  } else if (roles.includes('DISTRICT_OFFICER')) {
    primaryRole = 'DISTRICT_OFFICER';
  } else if (roles.includes('QUALITY_OFFICER')) {
    primaryRole = 'QUALITY_OFFICER';
  } else if (roles.includes('TRAINING_CENTRE') || roles.includes('TRAINING_CENTRE_ADMIN') || roles.includes('TRAINING_CENTRE_STAFF')) {
    primaryRole = 'TRAINING_CENTRE';
  }

  const tcUserRecord = user.trainingCentreUsers?.[0];
  const tcRecord = tcUserRecord?.trainingCentre;
  const branchRecord = tcUserRecord?.branch;
  const districtRecord = user.districtAssignments?.[0]?.district;

  return {
    roles,
    primaryRole,
    trainingCentre: tcRecord
      ? {
          id: tcRecord.id,
          code: tcRecord.code,
          name: tcRecord.name,
          district: tcRecord.district?.name,
          districtCode: tcRecord.district?.code,
          accreditationNo: tcRecord.accreditationNo,
        }
      : null,
    branch: branchRecord
      ? {
          id: branchRecord.id,
          code: branchRecord.code,
          name: branchRecord.name,
        }
      : null,
    district: districtRecord
      ? {
          id: districtRecord.id,
          code: districtRecord.code,
          name: districtRecord.name,
          state: districtRecord.state,
        }
      : null,
  };
}

/**
 * 1. Common Login Route
 * POST /api/auth/login
 * Supports TC, DO, QO, State Admin, and Candidate
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // 1. Fetch user by email with all relevant role relations
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: {
        userRoles: { include: { role: true } },
        trainingCentreUsers: { include: { trainingCentre: { include: { district: true } }, branch: true } },
        districtAssignments: { include: { district: true } },
        candidateProfile: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials. Account not found.' });
    }

    // 2. Check account status
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({
        error: `Account status is ${user.status}. Please contact the system administrator.`,
      });
    }

    // 3. Verify password hash using bcrypt
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials. Password is incorrect.' });
    }

    // 4. Resolve user context and roles
    const context = resolveUserContext(user);

    // Verify user belongs to an authorized platform role
    const VALID_PLATFORM_ROLES = [
      'STATE_ADMIN',
      'DISTRICT_OFFICER',
      'QUALITY_OFFICER',
      'TRAINING_CENTRE',
      'TRAINING_CENTRE_ADMIN',
      'TRAINING_CENTRE_STAFF',
    ];
    const isPlatformUser = (context.roles || []).some((r) => VALID_PLATFORM_ROLES.includes(r));

    if (!isPlatformUser || !context.primaryRole) {
      return res.status(403).json({
        error: 'Candidate authentication is not permitted. Please use the public certificate verification portal at /verify.',
      });
    }

    // 5. Generate Access & Refresh Tokens
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: context.primaryRole,
      roles: context.roles,
      trainingCentreId: context.trainingCentre?.id,
      trainingCentreCode: context.trainingCentre?.code,
      trainingCentreName: context.trainingCentre?.name,
      branchId: context.branch?.id || null,
      branchCode: context.branch?.code || null,
      branchName: context.branch?.name || null,
      districtId: context.district?.id,
      districtCode: context.district?.code,
      districtName: context.district?.name,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken({ userId: user.id });

    // 6. Store hashed refresh token in database (valid for 7 days)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'] || 'Unknown',
      },
    });

    // 7. Update lastLoginAt
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // 8. Log audit trail
    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'USER_LOGIN_SUCCESS',
        entityType: 'User',
        entityId: user.id,
        details: { role: context.primaryRole, email: user.email },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'] || 'Unknown',
      },
    });

    // 9. Set secure httpOnly cookie for refresh token
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    return res.json({
      message: 'Login successful',
      token: accessToken,
      refreshToken,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        avatarUrl: user.avatarUrl,
        role: context.primaryRole,
        roles: context.roles,
      },
      context: {
        trainingCentre: context.trainingCentre,
        district: context.district,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error during login' });
  }
});

/**
 * 2. Logout Route
 * POST /api/auth/logout
 * Invalidates refresh token and clears cookies
 */
router.post('/logout', async (req, res) => {
  try {
    const rawRefreshToken = req.body?.refreshToken || req.cookies?.refreshToken;

    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await prisma.refreshToken.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    // Clear cookies
    res.clearCookie('refreshToken');
    res.clearCookie('token');
    res.clearCookie('accessToken');

    return res.json({ message: 'Logged out successfully. Session invalidated.' });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ error: error.message || 'Error processing logout' });
  }
});

/**
 * 3. Me Route
 * GET /api/auth/me
 * Retrieves current active profile and permissions
 */
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: {
        userRoles: { include: { role: true } },
        trainingCentreUsers: { include: { trainingCentre: { include: { district: true } } } },
        districtAssignments: { include: { district: true } },
        candidateProfile: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const context = resolveUserContext(user);

    return res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        status: user.status,
        role: context.primaryRole,
        roles: context.roles,
        lastLoginAt: user.lastLoginAt,
      },
      context: {
        trainingCentre: context.trainingCentre,
        district: context.district,
      },
    });
  } catch (error) {
    console.error('Me endpoint error:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 4. Token Refresh Route
 * POST /api/auth/refresh
 * Validates refresh token from DB and issues fresh access token
 */
router.post('/refresh', async (req, res) => {
  try {
    const rawRefreshToken = req.body?.refreshToken || req.cookies?.refreshToken;

    if (!rawRefreshToken) {
      return res.status(401).json({ error: 'Refresh token is required.' });
    }

    // Verify cryptographic signature of refresh token
    let decoded;
    try {
      decoded = jwt.verify(rawRefreshToken, REFRESH_SECRET);
    } catch (jwtErr) {
      return res.status(401).json({ error: 'Refresh token expired or invalid.' });
    }

    const tokenHash = hashToken(rawRefreshToken);

    // Find in database
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            userRoles: { include: { role: true } },
            trainingCentreUsers: { include: { trainingCentre: { include: { district: true } } } },
            districtAssignments: { include: { district: true } },
            candidateProfile: true,
          },
        },
      },
    });

    if (!storedToken || storedToken.revokedAt !== null || storedToken.expiresAt < new Date()) {
      return res.status(403).json({ error: 'Refresh token has expired or has been revoked.' });
    }

    const user = storedToken.user;
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({ error: 'Account is inactive.' });
    }

    const context = resolveUserContext(user);

    // Rotate refresh token
    const newRefreshToken = generateRefreshToken({ userId: user.id });
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    // Invalidate old token and create new token atomically
    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: {
          revokedAt: new Date(),
          replacedBy: hashToken(newRefreshToken),
        },
      }),
      prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(newRefreshToken),
          expiresAt: newExpiresAt,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'] || 'Unknown',
        },
      }),
    ]);

    const newAccessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: context.primaryRole,
      roles: context.roles,
      trainingCentreId: context.trainingCentre?.id,
      trainingCentreCode: context.trainingCentre?.code,
      trainingCentreName: context.trainingCentre?.name,
      districtId: context.district?.id,
      districtCode: context.district?.code,
      districtName: context.district?.name,
    });

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      token: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({ error: error.message || 'Token refresh failed.' });
  }
});

export default router;


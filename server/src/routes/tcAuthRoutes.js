import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient, RoleName } from '@prisma/client';
import { generateToken, authenticate } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

/**
 * MODULE 1: TC Login
 * POST /api/tc/auth/login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Please provide both email and password.' });
    }

    // 1. Fetch user by email with roles and affiliated training centre
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: {
        userRoles: { include: { role: true } },
        trainingCentreUsers: { include: { trainingCentre: { include: { district: true } }, branch: true } },
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials. User not found.' });
    }

    // 2. Verify account status
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({
        error: `Account is ${user.status}. Please contact the State Administrator.`,
      });
    }

    // 3. Verify password using bcrypt
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials. Incorrect password.' });
    }

    // 4. Verify Training Centre role
    const tcRole = user.userRoles.find(
      (ur) =>
        ur.role.name === RoleName.TRAINING_CENTRE ||
        ur.role.name === RoleName.TRAINING_CENTRE_ADMIN ||
        ur.role.name === 'TRAINING_CENTRE' ||
        ur.role.name === 'TRAINING_CENTRE_ADMIN'
    );

    if (!tcRole) {
      return res.status(403).json({
        error: 'Access denied. You do not have the TRAINING_CENTRE role authorization.',
      });
    }

    // 5. Verify Training Centre association
    const tcUserRecord = user.trainingCentreUsers[0];
    if (!tcUserRecord || !tcUserRecord.trainingCentre) {
      return res.status(403).json({
        error: 'Access denied. No active Training Centre is associated with your account.',
      });
    }

    const tc = tcUserRecord.trainingCentre;
    const branch = tcUserRecord.branch;

    // 6. Generate JWT token
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: tcRole.role.name,
      trainingCentreId: tc.id,
      trainingCentreCode: tc.code,
      trainingCentreName: tc.name,
      branchId: branch ? branch.id : null,
      branchCode: branch ? branch.code : null,
      branchName: branch ? branch.name : null,
    };

    const token = generateToken(tokenPayload);

    // Update lastLogin timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Record audit log
    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'TC_LOGIN_SUCCESS',
        entityType: 'User',
        entityId: user.id,
        details: { trainingCentreId: tc.id, trainingCentreCode: tc.code, branchId: branch ? branch.id : null },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: tcRole.role.name,
        branchId: branch ? branch.id : null,
        branchName: branch ? branch.name : null,
      },
      trainingCentre: {
        id: tc.id,
        name: tc.name,
        code: tc.code,
        district: tc.district?.name,
        districtCode: tc.district?.code,
        accreditationNo: tc.accreditationNo,
      },
      branch: branch
        ? {
          id: branch.id,
          name: branch.name,
          code: branch.code,
        }
        : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/tc/auth/me
 */
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: {
        trainingCentreUsers: { include: { trainingCentre: { include: { district: true } } } },
      },
    });

    if (!user) return res.status(404).json({ error: 'User not found' });
    const tc = user.trainingCentreUsers[0]?.trainingCentre;

    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: req.user.role,
      },
      trainingCentre: tc
        ? {
          id: tc.id,
          name: tc.name,
          code: tc.code,
          district: tc.district?.name,
          districtCode: tc.district?.code,
          address: tc.address,
          contactEmail: tc.contactEmail,
          contactPhone: tc.contactPhone,
          accreditationNo: tc.accreditationNo,
        }
        : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/tc/auth/register
 * Self-registration or branch registration for Training Centre personnel
 */
router.post('/register', async (req, res) => {
  try {
    const { fullName, email, phone, password, accreditationNo, trainingCentreCode, branchCode, branchName } = req.body;

    if (!fullName || !email || !password || (!accreditationNo && !trainingCentreCode)) {
      return res.status(400).json({
        error: 'Full name, email, password, and either accreditationNo or trainingCentreCode are required.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const tc = await prisma.trainingCentre.findFirst({
      where: {
        OR: [
          accreditationNo ? { accreditationNo: accreditationNo.trim() } : undefined,
          trainingCentreCode ? { code: trainingCentreCode.toUpperCase().trim() } : undefined,
        ].filter(Boolean),
        isActive: true,
      },
    });

    if (!tc) {
      return res.status(404).json({
        error: 'No active authorized Training Centre found matching the provided accreditation number or code.',
      });
    }

    let branchId = null;
    let branchRecord = null;
    if (branchCode) {
      const cleanBranchCode = branchCode.toUpperCase().trim();
      branchRecord = await prisma.trainingCentreBranch.findUnique({
        where: { trainingCentreId_code: { trainingCentreId: tc.id, code: cleanBranchCode } },
      });
      if (branchRecord) {
        branchId = branchRecord.id;
      } else if (branchName) {
        branchRecord = await prisma.trainingCentreBranch.create({
          data: {
            trainingCentreId: tc.id,
            name: branchName.trim(),
            code: cleanBranchCode,
          },
        });
        branchId = branchRecord.id;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const tcRole = await prisma.role.findFirst({
      where: { name: { in: [RoleName.TRAINING_CENTRE_ADMIN, RoleName.TRAINING_CENTRE] } },
    });

    const user = await prisma.user.create({
      data: {
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone ? phone.trim() : null,
        passwordHash,
        status: 'ACTIVE',
        userRoles: tcRole ? { create: { roleId: tcRole.id } } : undefined,
        trainingCentreUsers: {
          create: {
            trainingCentreId: tc.id,
            branchId,
            designation: branchRecord ? `Branch Lead (${branchRecord.name})` : 'Centre Staff',
            isPrimaryContact: false,
          },
        },
      },
      include: {
        userRoles: { include: { role: true } },
        trainingCentreUsers: { include: { trainingCentre: true, branch: true } },
      },
    });

    const tokenPayload = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: tcRole?.name || 'TRAINING_CENTRE',
      trainingCentreId: tc.id,
      trainingCentreCode: tc.code,
      trainingCentreName: tc.name,
      branchId,
      branchCode: branchRecord ? branchRecord.code : null,
      branchName: branchRecord ? branchRecord.name : null,
    };

    const token = generateToken(tokenPayload);

    res.status(201).json({
      message: 'Training Centre account registered successfully.',
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: tokenPayload.role,
        trainingCentreId: tc.id,
        trainingCentreName: tc.name,
        branchId,
        branchName: branchRecord ? branchRecord.name : null,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;


/**
 * SkillPass Notification Routes
 * User notification feeds, mark-as-read, and State Admin delivery management.
 */

import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireStateAdmin } from '../middleware/auth.js';
import { retryNotification } from '../services/notificationService.js';

const router = Router();
const prisma = new PrismaClient();

// Enforce authentication on all notification routes
router.use(authenticate);

/**
 * 1. Get Logged-in User's Notifications
 * GET /api/notifications
 */
router.get('/', async (req, res) => {
  try {
    const userEmail = req.user.email?.toLowerCase().trim();
    const userId = req.user.userId;
    const { page = 1, limit = 20, unreadOnly } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const where = {
      OR: [
        { recipientUserId: userId },
        { recipientEmail: userEmail },
      ],
      ...(unreadOnly === 'true' ? { isRead: false } : {}),
    };

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: {
          OR: [{ recipientUserId: userId }, { recipientEmail: userEmail }],
          isRead: false,
        },
      }),
    ]);

    res.json({
      data: notifications,
      unreadCount,
      pagination: {
        total,
        page: Number(page),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 2. Mark Single Notification as Read
 * PATCH /api/notifications/:id/read
 */
router.patch('/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    const userEmail = req.user.email?.toLowerCase().trim();
    const userId = req.user.userId;

    const notif = await prisma.notification.findUnique({ where: { id } });
    if (!notif) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    // Security: Prevent users from viewing or updating other users' notifications
    const isOwner = notif.recipientUserId === userId || notif.recipientEmail.toLowerCase() === userEmail;
    const isAdmin = req.user.role === 'STATE_ADMIN';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Unauthorized to update this notification.' });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });

    res.json({ message: 'Marked as read', notification: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 3. Mark All User Notifications as Read
 * PATCH /api/notifications/read-all
 */
router.patch('/read-all', async (req, res) => {
  try {
    const userEmail = req.user.email?.toLowerCase().trim();
    const userId = req.user.userId;

    const result = await prisma.notification.updateMany({
      where: {
        OR: [{ recipientUserId: userId }, { recipientEmail: userEmail }],
        isRead: false,
      },
      data: { isRead: true, readAt: new Date() },
    });

    res.json({ message: 'All notifications marked as read', count: result.count });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 4. State Admin: System-wide Notification Registry
 * GET /api/notifications/admin/all
 */
router.get('/admin/all', requireStateAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 25, status, notificationType, search } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    const where = {
      ...(status ? { status } : {}),
      ...(notificationType ? { notificationType } : {}),
      ...(search
        ? {
            OR: [
              { recipientEmail: { contains: String(search), mode: 'insensitive' } },
              { subject: { contains: String(search), mode: 'insensitive' } },
              { message: { contains: String(search), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [notifications, total, failedCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { status: 'FAILED' } }),
    ]);

    res.json({
      data: notifications,
      failedCount,
      pagination: {
        total,
        page: Number(page),
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * 5. State Admin: Retry Failed Notification Delivery
 * POST /api/notifications/admin/:id/retry
 */
router.post('/admin/:id/retry', requireStateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await retryNotification(id);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;


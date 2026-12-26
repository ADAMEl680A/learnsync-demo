import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Mark all notifications as read
router.post('/read', requireAuth, async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: {
        userId: req.userId!,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    logger.error('Mark notifications read error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to mark notifications as read',
      },
    });
  }
});

// Get notifications
router.get('/', requireAuth, async (req, res) => {
  try {
    const { read } = req.query;

    const where: any = { userId: req.userId! };

    if (read !== undefined) {
      where.readAt = read === 'true' ? { not: null } : null;
    }

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ notifications });
  } catch (error) {
    logger.error('Get notifications error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get notifications',
      },
    });
  }
});

// Get unread count
router.get('/unread/count', requireAuth, async (req, res) => {
  try {
    const count = await prisma.notification.count({
      where: {
        userId: req.userId!,
        readAt: null,
      },
    });

    res.json({ count });
  } catch (error) {
    logger.error('Get unread count error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get unread count',
      },
    });
  }
});

export { router as notificationRoutes };

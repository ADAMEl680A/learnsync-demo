import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Get stats
router.get('/stats', requireRole(['ADMIN']), async (req, res) => {
  try {
    const [
      usersByRole,
      activeUsers,
      totalCourses,
      totalEnrollments,
      recentMessages,
      quizAttempts,
      responseTime,
    ] = await Promise.all([
      prisma.user.groupBy({
        by: ['role'],
        _count: true,
      }),
      prisma.user.count({
        where: {
          lastSeenAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
        },
      }),
      prisma.course.count(),
      prisma.enrollment.count(),
      prisma.message.findMany({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
          },
        },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.quizAttempt.count(),
      prisma.mentorQuestion.groupBy({
        by: ['status'],
        _count: true,
      }),
    ]);

    // Calculate response time (average time from claim to resolve)
    const questions = await prisma.mentorQuestion.findMany({
      where: {
        status: 'RESOLVED',
        updatedAt: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        },
      },
      select: {
        updatedAt: true,
        createdAt: true,
      },
    });

    let avgResponseTime = 0;
    if (questions.length > 0) {
      const totalResponseTime = questions.reduce((sum, q) => {
        return sum + (q.updatedAt.getTime() - q.createdAt.getTime());
      }, 0);
      avgResponseTime = Math.round(totalResponseTime / questions.length / (1000 * 60)); // in minutes
    }

    res.json({
      usersByRole,
      activeUsers,
      totalCourses,
      totalEnrollments,
      messagesPerDay: Object.entries(
        recentMessages.reduce((acc: Record<string, number>, m) => {
          const date = m.createdAt.toISOString().split('T')[0];
          acc[date] = (acc[date] || 0) + 1;
          return acc;
        }, {})
      ).map(([date, count]) => ({ date, count })),
      quizAttempts,
      responseTime: avgResponseTime,
    });
  } catch (error) {
    logger.error('Get admin stats error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get stats',
      },
    });
  }
});

// Get users
router.get('/users', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { query } = req.query;

    const users = await prisma.user.findMany({
      where: {
        ...(query && {
          OR: [
            { name: { contains: query as string } },
            { email: { contains: query as string } },
          ],
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        lastSeenAt: true,
        createdAt: true,
        _count: {
          select: {
            enrollments: true,
            messages: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ users });
  } catch (error) {
    logger.error('Get admin users error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get users',
      },
    });
  }
});

// Update user role
router.patch('/users/:id', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    // Validate target role
    if (!['LEARNER', 'MENTOR', 'ADMIN'].includes(role)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_ROLE',
          message: 'Role must be LEARNER, MENTOR, or ADMIN',
        },
      });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    res.json({ user: updated });
  } catch (error) {
    logger.error('Update user role error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update user role',
      },
    });
  }
});

// Deactivate/activate user
router.patch('/users/:id/status', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    });

    res.json({ user: updated });
  } catch (error) {
    logger.error('Update user status error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update user status',
      },
    });
  }
});

// Get courses
router.get('/courses', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { q } = req.query;

    const where: any = {};

    if (q) {
      where.OR = [
        { title: { contains: q as string } },
        { description: { contains: q as string } },
      ];
    }

    const courses = await prisma.course.findMany({
      where,
      include: {
        author: {
          select: {
            id: true,
            name: true,
          },
        },
        _count: {
          select: { enrollments: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ courses });
  } catch (error) {
    logger.error('Get admin courses error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get courses',
      },
    });
  }
});

// Update course published status
router.patch('/courses/:id/publish', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;
    const { published } = req.body;

    const updated = await prisma.course.update({
      where: { id },
      data: { published },
      select: {
        id: true,
        title: true,
        published: true,
      },
    });

    res.json({ course: updated });
  } catch (error) {
    logger.error('Update course publish error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update course publish status',
      },
    });
  }
});

export { router as adminRoutes };

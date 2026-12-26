import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Ask question schema
const askQuestionSchema = z.object({
  title: z.string().min(5).max(200),
  body: z.string().min(10).max(2000),
  courseId: z.string().optional(),
  lessonId: z.string().optional(),
});

// Ask question (learners)
router.post('/', requireAuth, async (req, res) => {
  try {
    const validated = askQuestionSchema.parse(req.body);

    const question = await prisma.mentorQuestion.create({
      data: {
        ...validated,
        askerId: req.userId!,
        status: 'OPEN',
      },
      include: {
        asker: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.status(201).json({ question });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: error.errors,
        },
      });
    }

    logger.error('Ask question error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to ask question',
      },
    });
  }
});

// Get questions (mentors)
router.get('/', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const { status, mine } = req.query;

    const where: any = {};

    if (status && status !== 'all') {
      where.status = status;
    }

    if (mine === 'true') {
      where.mentorId = req.userId!;
    }

    const questions = await prisma.mentorQuestion.findMany({
      where,
      include: {
        asker: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
          },
        },
        mentor: {
          select: {
            id: true,
            name: true,
          },
        },
        course: {
          select: {
            id: true,
            title: true,
          },
        },
        lesson: {
          select: {
            title: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ questions });
  } catch (error) {
    logger.error('Get questions error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get questions',
      },
    });
  }
});

// Get my questions (learners)
router.get('/me', requireAuth, async (req, res) => {
  try {
    const questions = await prisma.mentorQuestion.findMany({
      where: {
        askerId: req.userId!,
      },
      include: {
        asker: {
          select: {
            id: true,
            name: true,
          },
        },
        mentor: {
          select: {
            id: true,
            name: true,
          },
        },
        course: {
          select: {
            id: true,
            title: true,
          },
        },
        lesson: {
          select: {
            title: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ questions });
  } catch (error) {
    logger.error('Get my questions error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get my questions',
      },
    });
  }
});

// Claim question (mentors)
router.post('/:id/claim', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;

    // Check if question exists
    const question = await prisma.mentorQuestion.findUnique({
      where: { id },
      select: { status: true, askerId: true },
    });

    if (!question) {
      return res.status(404).json({
        error: {
          code: 'QUESTION_NOT_FOUND',
          message: 'Question not found',
        },
      });
    }

    if (question.status !== 'OPEN') {
      return res.status(400).json({
        error: {
          code: 'ALREADY_CLAIMED',
          message: 'Question has already been claimed',
        },
      });
    }

    // Create direct chat room (canonical key matches rooms.ts)
    const directKey = Buffer.from([req.userId!, question.askerId].sort().join(':')).toString('base64');

    const room = await prisma.room.upsert({
      where: { directKey },
      update: {},
      create: {
        kind: 'DIRECT',
        directKey,
        createdById: req.userId!,
      },
    });

    // Add both users to room (idempotent)
    for (const memberId of [req.userId!, question.askerId]) {
      await prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: memberId } },
        update: {},
        create: { roomId: room.id, userId: memberId, role: 'member' },
      });
    }

    // Update question status
    const updated = await prisma.mentorQuestion.update({
      where: { id },
      data: {
        status: 'CLAIMED',
        mentorId: req.userId!,
        roomId: room.id,
      },
      include: {
        asker: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    res.json({ question: updated });
  } catch (error) {
    logger.error('Claim question error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to claim question',
      },
    });
  }
});

// Resolve question (mentors)
router.post('/:id/resolve', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const { id } = req.params;

    // Check if question exists
    const question = await prisma.mentorQuestion.findUnique({
      where: { id },
      select: { status: true },
    });

    if (!question) {
      return res.status(404).json({
        error: {
          code: 'QUESTION_NOT_FOUND',
          message: 'Question not found',
        },
      });
    }

    if (question.status !== 'CLAIMED') {
      return res.status(400).json({
        error: {
          code: 'NOT_CLAIMED',
          message: 'Question is not claimed',
        },
      });
    }

    const updated = await prisma.mentorQuestion.update({
      where: { id },
      data: {
        status: 'RESOLVED',
      },
    });

    res.json({ question: updated });
  } catch (error) {
    logger.error('Resolve question error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to resolve question',
      },
    });
  }
});

// Rate answer (learners)
router.post('/:id/rate', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { rating } = req.body;

    // Check if question exists and belongs to user
    const question = await prisma.mentorQuestion.findUnique({
      where: { id },
      select: { askerId: true },
    });

    if (!question) {
      return res.status(404).json({
        error: {
          code: 'QUESTION_NOT_FOUND',
          message: 'Question not found',
        },
      });
    }

    if (question.askerId !== req.userId) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to rate this question',
        },
      });
    }

    // Validate rating
    const ratingNum = parseInt(rating);
    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Rating must be between 1 and 5',
        },
      });
    }

    const updated = await prisma.mentorQuestion.update({
      where: { id },
      data: { rating: ratingNum },
    });

    res.json({ question: updated });
  } catch (error) {
    logger.error('Rate question error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to rate question',
      },
    });
  }
});

export { router as mentorRoutes };

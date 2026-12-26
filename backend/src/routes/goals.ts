import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create goal schema
const createGoalSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().max(500).optional(),
  targetDate: z.string().refine((val) => !isNaN(Date.parse(val)), 'Invalid date'),
  courseId: z.string().optional(),
});

// Update goal schema
const updateGoalSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  description: z.string().max(500).optional(),
  targetDate: z.string().refine((val) => !isNaN(Date.parse(val)), 'Invalid date').optional(),
  status: z.enum(['ACTIVE', 'DONE', 'MISSED']).optional(),
});

// Create goal
router.post('/', requireAuth, async (req, res) => {
  try {
    const validated = createGoalSchema.parse(req.body);

    // Check if course exists if specified
    if (validated.courseId) {
      const course = await prisma.course.findUnique({
        where: { id: validated.courseId },
      });

      if (!course) {
        return res.status(404).json({
          error: {
            code: 'COURSE_NOT_FOUND',
            message: 'Course not found',
          },
        });
      }
    }

    const goal = await prisma.goal.create({
      data: {
        ...validated,
        userId: req.userId!,
      },
    });

    res.status(201).json({ goal });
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

    logger.error('Create goal error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create goal',
      },
    });
  }
});

// Get goals
router.get('/', requireAuth, async (req, res) => {
  try {
    const goals = await prisma.goal.findMany({
      where: {
        userId: req.userId!,
      },
      orderBy: { targetDate: 'asc' },
    });

    res.json({ goals });
  } catch (error) {
    logger.error('Get goals error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get goals',
      },
    });
  }
});

// Update goal
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const validated = updateGoalSchema.parse(req.body);

    const existing = await prisma.goal.findFirst({
      where: { id, userId: req.userId! },
    });

    if (!existing) {
      return res.status(404).json({
        error: { code: 'GOAL_NOT_FOUND', message: 'Goal not found' },
      });
    }

    const goal = await prisma.goal.update({
      where: { id },
      data: validated,
    });

    res.json({ goal });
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

    logger.error('Update goal error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update goal',
      },
    });
  }
});

// Delete goal
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const deleted = await prisma.goal.deleteMany({
      where: { id, userId: req.userId! },
    });

    if (deleted.count === 0) {
      return res.status(404).json({
        error: { code: 'GOAL_NOT_FOUND', message: 'Goal not found' },
      });
    }

    res.json({ message: 'Goal deleted successfully' });
  } catch (error) {
    logger.error('Delete goal error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to delete goal',
      },
    });
  }
});

export { router as goalsRoutes };

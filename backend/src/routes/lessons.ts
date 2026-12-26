import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create lesson schema (mentors/admins only)
const createLessonSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(5).max(200),
  position: z.number().min(0),
  kind: z.enum(['TEXT', 'VIDEO', 'FILE']),
  contentMd: z.string().optional(),
  videoUrl: z.string().url().optional(),
  fileUrl: z.string().url().optional(),
  estMinutes: z.number().min(1).max(300).optional(),
});

// Update lesson schema
const updateLessonSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  position: z.number().min(0).optional(),
  kind: z.enum(['TEXT', 'VIDEO', 'FILE']).optional(),
  contentMd: z.string().optional(),
  videoUrl: z.string().url().optional(),
  fileUrl: z.string().url().optional(),
  estMinutes: z.number().min(1).max(300).optional(),
});

// Create lesson (mentors/admins only)
router.post('/', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const validated = createLessonSchema.parse(req.body);

    // Check if course exists and belongs to user
    const course = await prisma.course.findUnique({
      where: { id: validated.courseId },
      select: { authorId: true },
    });

    if (!course) {
      return res.status(404).json({
        error: {
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    if (course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to edit this course',
        },
      });
    }

    // Get max position for this course
    const maxPosition = await prisma.lesson.findFirst({
      where: { courseId: validated.courseId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const lesson = await prisma.lesson.create({
      data: {
        ...validated,
        position: validated.position !== undefined ? validated.position : (maxPosition?.position || 0) + 1,
      },
      include: {
        course: {
          select: { title: true },
        },
      },
    });

    res.status(201).json({ lesson });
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

    logger.error('Create lesson error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create lesson',
      },
    });
  }
});

// Get course lessons
router.get('/', async (req, res) => {
  try {
    const { courseId } = req.query;

    if (!courseId) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'courseId is required',
        },
      });
    }

    const lessons = await prisma.lesson.findMany({
      where: { courseId: courseId as string },
      orderBy: { position: 'asc' },
    });

    res.json({ lessons });
  } catch (error) {
    logger.error('Get lessons error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get lessons',
      },
    });
  }
});

// Get bookmarks (must be declared before /:id)
router.get('/bookmarks', requireAuth, async (req, res) => {
  try {
    const bookmarks = await prisma.bookmark.findMany({
      where: {
        userId: req.userId!,
      },
      include: {
        lesson: {
          include: {
            course: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.json({ bookmarks });
  } catch (error) {
    logger.error('Get bookmarks error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get bookmarks',
      },
    });
  }
});

// Get lesson by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            published: true,
          },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: {
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found',
        },
      });
    }

    res.json({ lesson });
  } catch (error) {
    logger.error('Get lesson error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get lesson',
      },
    });
  }
});

// Update lesson (author only)
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const validated = updateLessonSchema.parse(req.body);

    // Check if lesson exists and belongs to user's course
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          select: { authorId: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: {
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found',
        },
      });
    }

    if (lesson.course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to edit this lesson',
        },
      });
    }

    const updated = await prisma.lesson.update({
      where: { id },
      data: validated,
      include: {
        course: {
          select: { title: true },
        },
      },
    });

    res.json({ lesson: updated });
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

    logger.error('Update lesson error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update lesson',
      },
    });
  }
});

// Delete lesson (author only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if lesson exists and belongs to user's course
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          select: { authorId: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: {
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found',
        },
      });
    }

    if (lesson.course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to delete this lesson',
        },
      });
    }

    await prisma.lesson.delete({
      where: { id },
    });

    res.json({ message: 'Lesson deleted successfully' });
  } catch (error) {
    logger.error('Delete lesson error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to delete lesson',
      },
    });
  }
});

// Mark lesson complete
router.post('/:id/complete', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if lesson exists and user is enrolled
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          select: { id: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: {
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found',
        },
      });
    }

    // Check if user is enrolled
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: req.userId!,
          courseId: lesson.course.id,
        },
      },
    });

    if (!enrollment) {
      return res.status(403).json({
        error: {
          code: 'NOT_ENROLLED',
          message: 'You are not enrolled in this course',
        },
      });
    }

    // Update or create progress
    const progress = await prisma.lessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId: req.userId!,
          lessonId: id,
        },
      },
      update: {
        completed: true,
        completedAt: new Date(),
      },
      create: {
        userId: req.userId!,
        lessonId: id,
        completed: true,
        completedAt: new Date(),
      },
    });

    res.json({ progress });
  } catch (error) {
    logger.error('Mark lesson complete error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to mark lesson complete',
      },
    });
  }
});

// Undo lesson completion
router.delete('/:id/complete', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.lessonProgress.deleteMany({
      where: {
        userId: req.userId!,
        lessonId: id,
        completed: true,
      },
    });

    res.json({ message: 'Lesson marked incomplete' });
  } catch (error) {
    logger.error('Undo lesson complete error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to undo lesson completion',
      },
    });
  }
});

// Heartbeat for study time tracking
router.post('/:id/heartbeat', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if lesson exists and user is enrolled
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        course: {
          select: { id: true },
        },
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: {
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found',
        },
      });
    }

    // Check if user is enrolled
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: req.userId!,
          courseId: lesson.course.id,
        },
      },
    });

    if (!enrollment) {
      return res.status(403).json({
        error: {
          code: 'NOT_ENROLLED',
          message: 'You are not enrolled in this course',
        },
      });
    }

    // Update seconds spent
    await prisma.lessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId: req.userId!,
          lessonId: id,
        },
      },
      update: {
        secondsSpent: {
          increment: 30, // 30 seconds per heartbeat
        },
      },
      create: {
        userId: req.userId!,
        lessonId: id,
        secondsSpent: 30,
      },
    });

    res.json({ message: 'Heartbeat recorded' });
  } catch (error) {
    logger.error('Heartbeat error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to record heartbeat',
      },
    });
  }
});

// Bookmark lesson
router.put('/:id/bookmark', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const bookmark = await prisma.bookmark.upsert({
      where: {
        userId_lessonId: {
          userId: req.userId!,
          lessonId: id,
        },
      },
      update: {},
      create: {
        userId: req.userId!,
        lessonId: id,
      },
    });

    res.json({ bookmark });
  } catch (error) {
    logger.error('Bookmark error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to bookmark lesson',
      },
    });
  }
});

// Delete bookmark
router.delete('/:id/bookmark', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.bookmark.deleteMany({
      where: {
        userId: req.userId!,
        lessonId: id,
      },
    });

    res.json({ message: 'Bookmark removed' });
  } catch (error) {
    logger.error('Delete bookmark error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to remove bookmark',
      },
    });
  }
});

export { router as lessonRoutes };

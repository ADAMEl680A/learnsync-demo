import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create course schema (mentors/admins only)
const createCourseSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().min(20).max(2000),
  category: z.string().min(2).max(50),
  level: z.string().min(2).max(20),
  coverUrl: z.string().url().optional(),
});

// Update course schema
const updateCourseSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  description: z.string().min(20).max(2000).optional(),
  category: z.string().min(2).max(50).optional(),
  level: z.string().min(2).max(20).optional(),
  coverUrl: z.string().url().optional(),
  published: z.boolean().optional(),
});

// Create course (mentors/admins only)
router.post('/', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const validated = createCourseSchema.parse(req.body);

    const course = await prisma.course.create({
      data: {
        ...validated,
        authorId: req.userId!,
      },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        level: true,
        coverUrl: true,
        published: true,
        authorId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.status(201).json({ course });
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

    logger.error('Create course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create course',
      },
    });
  }
});

// Get all courses
router.get('/', async (req, res) => {
  try {
    const { q, category, level, sort, page } = req.query;

    const skip = page ? (parseInt(page as string) - 1) * 12 : 0;
    const take = 12;

    const where: any = { published: true };

    if (q) {
      where.OR = [
        { title: { contains: q as string } },
        { description: { contains: q as string } },
      ];
    }

    if (category) {
      where.category = category;
    }

    if (level) {
      where.level = level;
    }

    let orderBy: any = { createdAt: 'desc' };

    if (sort === 'newest') {
      orderBy = { createdAt: 'desc' };
    } else if (sort === 'most-enrolled') {
      orderBy = { enrollments: { _count: 'desc' } };
    }

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
            },
          },
          _count: {
            select: { enrollments: true },
          },
        },
      }),
      prisma.course.count({ where }),
    ]);

    res.json({
      courses,
      total,
      page: page ? parseInt(page as string) : 1,
      totalPages: Math.ceil(total / take),
    });
  } catch (error) {
    logger.error('Get courses error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get courses',
      },
    });
  }
});

// Get course by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const course = await prisma.course.findUnique({
      where: { id },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            bio: true,
            avatarUrl: true,
          },
        },
        lessons: {
          orderBy: { position: 'asc' },
        },
        quizzes: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, title: true, passPercent: true, lessonId: true },
        },
        _count: {
          select: { enrollments: true },
        },
      },
    });

    if (!course) {
      return res.status(404).json({
        error: {
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    res.json({ course });
  } catch (error) {
    logger.error('Get course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get course',
      },
    });
  }
});

// Update course (author only)
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const validated = updateCourseSchema.parse(req.body);

    // Check if user is the author or admin
    const course = await prisma.course.findUnique({
      where: { id },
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

    const updated = await prisma.course.update({
      where: { id },
      data: validated,
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        level: true,
        coverUrl: true,
        published: true,
        updatedAt: true,
      },
    });

    res.json({ course: updated });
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

    logger.error('Update course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update course',
      },
    });
  }
});

// Delete course (author only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is the author or admin
    const course = await prisma.course.findUnique({
      where: { id },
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
          message: 'You are not authorized to delete this course',
        },
      });
    }

    await prisma.course.delete({
      where: { id },
    });

    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    logger.error('Delete course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to delete course',
      },
    });
  }
});

// Enroll in course
router.post('/:id/enroll', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if course exists and is published
    const course = await prisma.course.findUnique({
      where: { id },
      select: { published: true, authorId: true, title: true },
    });

    if (!course) {
      return res.status(404).json({
        error: {
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    if (!course.published) {
      return res.status(403).json({
        error: {
          code: 'COURSE_NOT_PUBLISHED',
          message: 'Course is not published',
        },
      });
    }

    // Check if already enrolled
    const existing = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: req.userId!,
          courseId: id,
        },
      },
    });

    if (existing) {
      return res.status(400).json({
        error: {
          code: 'ALREADY_ENROLLED',
          message: 'You are already enrolled in this course',
        },
      });
    }

    // Create enrollment
    await prisma.enrollment.create({
      data: {
        userId: req.userId!,
        courseId: id,
      },
    });

    // Create course room if it doesn't exist
    const room = await prisma.room.upsert({
      where: { courseId: id },
      update: {},
      create: {
        kind: 'COURSE',
        name: `${course.title} - Room`,
        courseId: id,
        createdById: req.userId!,
      },
    });

    // Make sure the learner is a member of the course room
    await prisma.roomMember.upsert({
      where: { roomId_userId: { roomId: room.id, userId: req.userId! } },
      update: {},
      create: { roomId: room.id, userId: req.userId!, role: 'member' },
    });

    res.json({ message: 'Successfully enrolled in course' });
  } catch (error) {
    logger.error('Enroll course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to enroll in course',
      },
    });
  }
});

// Unenroll from course
router.delete('/:id/enroll', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.enrollment.deleteMany({
      where: {
        userId: req.userId!,
        courseId: id,
      },
    });

    res.json({ message: 'Successfully unenrolled from course' });
  } catch (error) {
    logger.error('Unenroll course error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to unenroll from course',
      },
    });
  }
});

// Get my courses
router.get('/me/courses', requireAuth, async (req, res) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        userId: req.userId!,
      },
      include: {
        course: {
          include: {
            lessons: {
              orderBy: { position: 'asc' },
            },
            _count: {
              select: { enrollments: true },
            },
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });

    const progressRows = await prisma.lessonProgress.findMany({
      where: { userId: req.userId! },
    });

    const enrollmentsWithProgress = enrollments.map((enrollment) => {
      const lessonIds = new Set(enrollment.course.lessons.map((lesson) => lesson.id));
      return {
        ...enrollment,
        progress: progressRows.filter((row) => lessonIds.has(row.lessonId)),
      };
    });

    res.json({ enrollments: enrollmentsWithProgress });
  } catch (error) {
    logger.error('Get my courses error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get courses',
      },
    });
  }
});

export { router as courseRoutes };

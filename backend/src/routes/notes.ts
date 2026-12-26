import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create note schema
const createNoteSchema = z.object({
  title: z.string().min(3).max(200),
  contentMd: z.string().min(5),
  lessonId: z.string().optional(),
});

// Update note schema
const updateNoteSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  contentMd: z.string().min(5).optional(),
});

// Create note
router.post('/', requireAuth, async (req, res) => {
  try {
    const validated = createNoteSchema.parse(req.body);

    // Check if lesson exists if specified
    if (validated.lessonId) {
      const lesson = await prisma.lesson.findUnique({
        where: { id: validated.lessonId },
      });

      if (!lesson) {
        return res.status(404).json({
          error: {
            code: 'LESSON_NOT_FOUND',
            message: 'Lesson not found',
          },
        });
      }
    }

    const note = await prisma.note.create({
      data: {
        ...validated,
        userId: req.userId!,
      },
    });

    res.status(201).json({ note });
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

    logger.error('Create note error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create note',
      },
    });
  }
});

// Get notes
router.get('/', requireAuth, async (req, res) => {
  try {
    const { lessonId, q } = req.query;

    const where: any = { userId: req.userId! };

    if (lessonId) {
      where.lessonId = lessonId;
    }

    if (q) {
      where.OR = [
        { title: { contains: q as string } },
        { contentMd: { contains: q as string } },
      ];
    }

    const notes = await prisma.note.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ notes });
  } catch (error) {
    logger.error('Get notes error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get notes',
      },
    });
  }
});

// Get note by ID
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const note = await prisma.note.findUnique({
      where: { id },
    });

    if (!note) {
      return res.status(404).json({
        error: {
          code: 'NOTE_NOT_FOUND',
          message: 'Note not found',
        },
      });
    }

    // Check ownership
    if (note.userId !== req.userId) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to access this note',
        },
      });
    }

    res.json({ note });
  } catch (error) {
    logger.error('Get note error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get note',
      },
    });
  }
});

// Update note
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const validated = updateNoteSchema.parse(req.body);

    const existing = await prisma.note.findUnique({ where: { id } });

    if (!existing) {
      return res.status(404).json({
        error: { code: 'NOTE_NOT_FOUND', message: 'Note not found' },
      });
    }

    if (existing.userId !== req.userId) {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to edit this note' },
      });
    }

    const note = await prisma.note.update({
      where: { id },
      data: validated,
    });

    res.json({ note });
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

    logger.error('Update note error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update note',
      },
    });
  }
});

// Delete note
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.note.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (!existing) {
      return res.status(404).json({
        error: { code: 'NOTE_NOT_FOUND', message: 'Note not found' },
      });
    }

    if (existing.userId !== req.userId) {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to delete this note' },
      });
    }

    await prisma.note.delete({ where: { id } });

    res.json({ message: 'Note deleted successfully' });
  } catch (error) {
    logger.error('Delete note error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to delete note',
      },
    });
  }
});

export { router as noteRoutes };

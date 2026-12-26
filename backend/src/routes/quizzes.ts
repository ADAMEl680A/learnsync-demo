import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create quiz schema (mentors/admins only)
const createQuizSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().optional(),
  title: z.string().min(5).max(200),
  passPercent: z.number().min(0).max(100).default(60),
});

// Create question schema
const createQuestionSchema = z.object({
  quizId: z.string().min(1),
  position: z.number().min(0),
  kind: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE']),
  prompt: z.string().min(5).max(1000),
  optionsJson: z.array(z.string()).min(2).max(10),
  correctJson: z.array(z.number()).min(1).max(10),
  explanation: z.string().optional(),
});

// Create quiz (mentors/admins only)
router.post('/', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const validated = createQuizSchema.parse(req.body);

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
          message: 'You are not authorized to create quizzes for this course',
        },
      });
    }

    const quiz = await prisma.quiz.create({
      data: {
        ...validated,
        lessonId: validated.lessonId || null,
      },
      include: {
        course: {
          select: { title: true },
        },
      },
    });

    res.status(201).json({ quiz });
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

    logger.error('Create quiz error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create quiz',
      },
    });
  }
});

// Get quiz by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        course: {
          select: { id: true, title: true },
        },
        lesson: {
          select: { title: true },
        },
      },
    });

    if (!quiz) {
      return res.status(404).json({
        error: {
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found',
        },
      });
    }

    res.json({ quiz });
  } catch (error) {
    logger.error('Get quiz error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get quiz',
      },
    });
  }
});

// Update quiz (author only)
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const validated = z.object({
      title: z.string().min(5).max(200).optional(),
      passPercent: z.number().min(0).max(100).optional(),
    }).parse(req.body);

    // Check if quiz exists and belongs to user's course
    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        course: {
          select: { authorId: true },
        },
      },
    });

    if (!quiz) {
      return res.status(404).json({
        error: {
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found',
        },
      });
    }

    if (quiz.course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to edit this quiz',
        },
      });
    }

    const updated = await prisma.quiz.update({
      where: { id },
      data: validated,
      include: {
        course: {
          select: { title: true },
        },
      },
    });

    res.json({ quiz: updated });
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

    logger.error('Update quiz error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to update quiz',
      },
    });
  }
});

// Delete quiz (author only)
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if quiz exists and belongs to user's course
    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        course: {
          select: { authorId: true },
        },
      },
    });

    if (!quiz) {
      return res.status(404).json({
        error: {
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found',
        },
      });
    }

    if (quiz.course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to delete this quiz',
        },
      });
    }

    await prisma.quiz.delete({
      where: { id },
    });

    res.json({ message: 'Quiz deleted successfully' });
  } catch (error) {
    logger.error('Delete quiz error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to delete quiz',
      },
    });
  }
});

// Create question (mentors/admins only)
router.post('/questions', requireAuth, requireRole(['MENTOR', 'ADMIN']), async (req, res) => {
  try {
    const validated = createQuestionSchema.parse(req.body);

    // Check if quiz exists and belongs to user
    const quiz = await prisma.quiz.findUnique({
      where: { id: validated.quizId },
      include: {
        course: {
          select: { authorId: true },
        },
      },
    });

    if (!quiz) {
      return res.status(404).json({
        error: {
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found',
        },
      });
    }

    if (quiz.course.authorId !== req.userId && req.userRole !== 'ADMIN') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not authorized to create questions for this quiz',
        },
      });
    }

    const question = await prisma.question.create({
      data: {
        ...validated,
        optionsJson: JSON.stringify(validated.optionsJson),
        correctJson: JSON.stringify(validated.correctJson),
      },
      select: {
        id: true,
        quizId: true,
        position: true,
        kind: true,
        prompt: true,
        optionsJson: true,
        explanation: true,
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

    logger.error('Create question error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create question',
      },
    });
  }
});

// Get quiz questions
router.get('/:id/questions', async (req, res) => {
  try {
    const { id } = req.params;

    // Never send correctJson to learners taking the quiz
    const questions = await prisma.question.findMany({
      where: { quizId: id },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        quizId: true,
        position: true,
        kind: true,
        prompt: true,
        optionsJson: true,
        explanation: true,
      },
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

// Create quiz attempt
router.post('/:id/attempts', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { answersJson } = req.body;

    // Get quiz and check if user is enrolled
    const quiz = await prisma.quiz.findUnique({
      where: { id },
      include: {
        course: {
          select: { id: true },
        },
      },
    });

    if (!quiz) {
      return res.status(404).json({
        error: {
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found',
        },
      });
    }

    // Check if user is enrolled in the course
    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: req.userId!,
          courseId: quiz.course.id,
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

    // Get questions
    const questions = await prisma.question.findMany({
      where: { quizId: id },
      orderBy: { position: 'asc' },
    });

    if (questions.length === 0) {
      return res.status(400).json({
        error: {
          code: 'NO_QUESTIONS',
          message: 'Quiz has no questions',
        },
      });
    }

    // Calculate score and build a per-question review
    let correctCount = 0;
    const answers = (answersJson || {}) as Record<string, number[]>;
    const review: Array<{
      questionId: string;
      userAnswer: number[];
      correctAnswer: number[];
      isCorrect: boolean;
    }> = [];

    for (const question of questions) {
      const userAnswer = Array.isArray(answers[question.id]) ? answers[question.id] : [];
      const correctAnswer = JSON.parse(question.correctJson) as number[];
      let isCorrect = false;

      if (userAnswer.length > 0 && Array.isArray(correctAnswer)) {
        const sortedUserAnswer = [...userAnswer].sort((a, b) => a - b);
        const sortedCorrectAnswer = [...correctAnswer].sort((a, b) => a - b);
        isCorrect = JSON.stringify(sortedUserAnswer) === JSON.stringify(sortedCorrectAnswer);
      }

      if (isCorrect) correctCount++;
      review.push({ questionId: question.id, userAnswer, correctAnswer, isCorrect });
    }

    const scorePercent = Math.round((correctCount / questions.length) * 100);

    // Create attempt
    const attempt = await prisma.quizAttempt.create({
      data: {
        userId: req.userId!,
        quizId: id,
        scorePercent,
        correctCount,
        totalCount: questions.length,
        answersJson: JSON.stringify(answers),
      },
    });

    res.status(201).json({ attempt, scorePercent, review });
  } catch (error) {
    logger.error('Create quiz attempt error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create quiz attempt',
      },
    });
  }
});

// Get quiz attempts
router.get('/:id/attempts', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const attempts = await prisma.quizAttempt.findMany({
      where: {
        userId: req.userId!,
        quizId: id,
      },
      orderBy: { submittedAt: 'desc' },
    });

    // Only the owner can see their own attempts, so it is safe to attach the review
    const questions = await prisma.question.findMany({
      where: { quizId: id },
      orderBy: { position: 'asc' },
      select: { id: true, correctJson: true },
    });

    const attemptsWithReview = attempts.map((attempt) => {
      let answers: Record<string, number[]> = {};
      try {
        answers = JSON.parse(attempt.answersJson) as Record<string, number[]>;
      } catch {
        answers = {};
      }
      const review = questions.map((question) => {
        const userAnswer = Array.isArray(answers[question.id]) ? answers[question.id] : [];
        const correctAnswer = JSON.parse(question.correctJson) as number[];
        const sortedUser = [...userAnswer].sort((a, b) => a - b);
        const sortedCorrect = [...correctAnswer].sort((a, b) => a - b);
        const isCorrect =
          userAnswer.length > 0 && JSON.stringify(sortedUser) === JSON.stringify(sortedCorrect);
        return { questionId: question.id, userAnswer, correctAnswer, isCorrect };
      });
      return { ...attempt, review };
    });

    res.json({ attempts: attemptsWithReview });
  } catch (error) {
    logger.error('Get quiz attempts error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get quiz attempts',
      },
    });
  }
});

export { router as quizRoutes };

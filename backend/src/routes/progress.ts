import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Get dashboard data
router.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const userId = req.userId!;

    // Get enrolled courses with progress
    const enrollments = await prisma.enrollment.findMany({
      where: {
        userId,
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
    });

    const lessonProgress = await prisma.lessonProgress.findMany({
      where: { userId },
    });

    // Calculate progress for each course
    const coursesWithProgress = enrollments.map((enrollment) => {
      const lessonIds = new Set(enrollment.course.lessons.map((lesson) => lesson.id));
      const courseProgress = lessonProgress.filter((p) => lessonIds.has(p.lessonId));
      const completedLessons = courseProgress.filter((p) => p.completed).length;
      const totalLessons = enrollment.course.lessons.length;
      const progressPercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

      return {
        ...enrollment.course,
        enrolledAt: enrollment.enrolledAt,
        completedAt: enrollment.completedAt,
        progressPercent,
        completedLessons,
        totalLessons,
      };
    });

    // Get weekly study time
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const weeklyActivity = await prisma.dailyActivity.findMany({
      where: {
        userId,
        date: {
          gte: oneWeekAgo.toISOString().split('T')[0],
        },
      },
      orderBy: { date: 'asc' },
    });

    const totalMinutesThisWeek = weeklyActivity.reduce((sum, day) => sum + day.seconds, 0) / 60;

    // Calculate streak
    let streak = 0;
    let currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    while (true) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const activity = await prisma.dailyActivity.findUnique({
        where: {
          userId_date: {
            userId,
            date: dateStr,
          },
        },
      });

      if (activity && activity.seconds > 0) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else {
        break;
      }
    }

    // Get current and longest streak
    const allActivity = await prisma.dailyActivity.findMany({
      where: { userId },
      orderBy: { date: 'asc' },
    });

    let longestStreak = 0;
    let currentStreak = 0;

    allActivity.forEach((activity) => {
      if (activity.seconds > 0) {
        currentStreak++;
        if (currentStreak > longestStreak) {
          longestStreak = currentStreak;
        }
      } else {
        currentStreak = 0;
      }
    });

    // Get goals
    const goals = await prisma.goal.findMany({
      where: {
        userId,
        status: 'ACTIVE',
      },
      orderBy: { targetDate: 'asc' },
    });

    // Get upcoming goals (due within 7 days)
    const upcomingGoals = goals.filter((goal) => {
      const targetDate = new Date(goal.targetDate);
      const now = new Date();
      const diffDays = Math.ceil((targetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return diffDays <= 7;
    });

    // Get recommended courses
    const enrolledCategories = new Set(enrollments.map((e) => e.course.category));
    const enrolledCourseIds = enrollments.map((e) => e.course.id);
    const recommendedCourses = await prisma.course.findMany({
      where: {
        published: true,
        id: { notIn: enrolledCourseIds },
        ...(enrolledCategories.size > 0
          ? { category: { in: Array.from(enrolledCategories) } }
          : {}),
      },
      orderBy: {
        enrollments: {
          _count: 'desc',
        },
      },
      take: 3,
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
        _count: {
          select: { enrollments: true },
        },
      },
    });

    // Get quiz statistics
    const quizAttempts = await prisma.quizAttempt.findMany({
      where: {
        userId,
      },
    });

    const avgQuizScore = quizAttempts.length > 0
      ? Math.round(quizAttempts.reduce((sum, a) => sum + a.scorePercent, 0) / quizAttempts.length)
      : 0;

    const bestQuizScore = quizAttempts.length > 0
      ? Math.max(...quizAttempts.map((a) => a.scorePercent))
      : 0;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { weeklyGoalMinutes: true },
    });

    res.json({
      continueLearning: coursesWithProgress.find((c) => c.progressPercent < 100),
      courses: coursesWithProgress,
      weeklyMinutes: Math.round(totalMinutesThisWeek),
      weeklyGoal: user?.weeklyGoalMinutes ?? 120,
      streak,
      longestStreak,
      goals,
      upcomingGoals,
      recommendedCourses,
      quizStats: {
        average: avgQuizScore,
        best: bestQuizScore,
      },
    });
  } catch (error) {
    logger.error('Get dashboard error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get dashboard',
      },
    });
  }
});

// Get activity chart data
router.get('/activity', requireAuth, async (req, res) => {
  try {
    const { days = '14' } = req.query;
    const userId = req.userId!;

    const numDays = parseInt(days as string);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - numDays);

    const activities = await prisma.dailyActivity.findMany({
      where: {
        userId,
        date: {
          gte: startDate.toISOString().split('T')[0],
        },
      },
      orderBy: { date: 'asc' },
    });

    // Create an array with all dates, even those with no activity
    const result: Array<{ date: string; minutes: number }> = [];
    const currentDate = new Date(startDate);
    currentDate.setHours(0, 0, 0, 0);

    while (currentDate <= new Date()) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const activity = activities.find((a) => a.date === dateStr);
      result.push({
        date: dateStr,
        minutes: activity ? activity.seconds / 60 : 0,
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    res.json({ activity: result });
  } catch (error) {
    logger.error('Get activity error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get activity',
      },
    });
  }
});

export { router as progressRoutes };

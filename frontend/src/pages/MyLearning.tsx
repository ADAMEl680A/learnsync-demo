import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Badge, Card, EmptyState, LoadingState, PageHeader, ProgressBar } from '../components/common';
import { Button } from '../components/ui/button';
import { formatMinutes, formatRelative } from '../lib/format';

interface Lesson {
  id: string;
  title: string;
  position: number;
  estMinutes: number;
}

interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  lessons: Lesson[];
  _count?: { enrollments: number };
}

interface Enrollment {
  id: string;
  courseId: string;
  enrolledAt: string;
  completedAt?: string | null;
  course: Course;
  progress: Array<{ lessonId: string; completed: boolean; secondsSpent: number }>;
}

interface Bookmark {
  id: string;
  lessonId: string;
  createdAt: string;
  lesson: {
    id: string;
    title: string;
    estMinutes: number;
    course?: { id: string; title: string };
  };
}

export default function MyLearning() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const [mineRes, bookmarksRes] = await Promise.all([
        api.get('/courses/me/courses'),
        api.get('/lessons/bookmarks').catch(() => ({ data: { bookmarks: [] } })),
      ]);
      setEnrollments(mineRes.data.enrollments || []);
      setBookmarks(bookmarksRes.data.bookmarks || []);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load your learning'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUnenroll = async (enrollment: Enrollment) => {
    if (!window.confirm(`Unenroll from “${enrollment.course.title}”?`)) return;
    setBusyId(enrollment.courseId);
    try {
      await api.delete(`/courses/${enrollment.courseId}/enroll`);
      setEnrollments((prev) => prev.filter((e) => e.courseId !== enrollment.courseId));
      toast.success('Unenrolled from course.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to unenroll'));
    } finally {
      setBusyId(null);
    }
  };

  const removeBookmark = async (lessonId: string) => {
    try {
      await api.delete(`/lessons/${lessonId}/bookmark`);
      setBookmarks((prev) => prev.filter((b) => b.lessonId !== lessonId));
      toast.success('Bookmark removed.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to remove bookmark'));
    }
  };

  if (loading) return <LoadingState label="Loading your courses..." />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Learning"
        description="Pick up where you left off and keep your momentum going."
      />

      {enrollments.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="You haven't enrolled in any courses yet"
          description="Browse the catalog and enroll in a course that sparks your interest."
          action={
            <Link to="/courses">
              <Button>
                Explore courses <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {enrollments.map((enrollment) => {
            const lessons = enrollment.course.lessons || [];
            const completedIds = new Set(
              enrollment.progress.filter((p) => p.completed).map((p) => p.lessonId)
            );
            const completedCount = lessons.filter((l) => completedIds.has(l.id)).length;
            const total = lessons.length;
            const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;
            const nextLesson = lessons.find((l) => !completedIds.has(l.id)) || lessons[0];
            const secondsSpent = enrollment.progress.reduce((sum, p) => sum + (p.secondsSpent || 0), 0);
            const done = total > 0 && completedCount === total;
            const linkTo = nextLesson
              ? `/courses/${enrollment.courseId}/lessons/${nextLesson.id}`
              : `/courses/${enrollment.courseId}`;

            return (
              <Card key={enrollment.id} className="flex flex-col p-0">
                <div className="relative h-24 overflow-hidden border-b bg-secondary p-5">
                  <div className="flex items-center justify-between">
                    <span className="border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
                      {enrollment.course.category}
                    </span>
                    <Badge tone={done ? 'green' : 'blue'}>{done ? 'Completed' : `${percent}%`}</Badge>
                  </div>
                  <span className="pointer-events-none absolute -bottom-5 right-4 font-display text-7xl font-black text-primary/10">
                    {enrollment.course.title.charAt(0)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <Link
                    to={`/courses/${enrollment.courseId}`}
                    className="text-lg font-semibold text-foreground hover:text-primary"
                  >
                    {enrollment.course.title}
                  </Link>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {enrollment.course.description}
                  </p>

                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {completedCount} of {total} lessons complete
                      </span>
                      <span>{percent}%</span>
                    </div>
                    <ProgressBar value={percent} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {formatMinutes(secondsSpent / 60)} spent
                    </span>
                    <span>Enrolled {formatRelative(enrollment.enrolledAt)}</span>
                  </div>

                  {nextLesson && (
                    <div className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Next up:</span>{' '}
                      {done ? 'Review ' : ''}
                      {nextLesson.title}
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-2 pt-1">
                    <Link to={linkTo} className="flex-1">
                      <Button className="w-full">
                        <PlayCircle className="mr-1.5 h-4 w-4" />
                        {done ? 'Review course' : percent === 0 ? 'Start learning' : 'Continue learning'}
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="icon"
                      title="Unenroll"
                      disabled={busyId === enrollment.courseId}
                      onClick={() => handleUnenroll(enrollment)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Bookmarks */}
      <section>
        <div className="mb-4 flex items-center gap-2">
          <Bookmark className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold text-foreground">Bookmarked lessons</h2>
          {bookmarks.length > 0 && <Badge tone="blue">{bookmarks.length}</Badge>}
        </div>
        {bookmarks.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
            <BookOpen className="mx-auto mb-2 h-6 w-6" />
            No bookmarks yet. Bookmark lessons while studying to find them quickly here.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {bookmarks.map((bookmark) => (
              <Card key={bookmark.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300">
                    <Bookmark className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{bookmark.lesson.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {bookmark.lesson.course?.title || 'Lesson'} · {bookmark.lesson.estMinutes} min
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {bookmark.lesson.course?.id && (
                    <Link
                      to={`/courses/${bookmark.lesson.course.id}/lessons/${bookmark.lessonId}`}
                      className="flex-1"
                    >
                      <Button size="sm" variant="outline" className="w-full">
                        Open lesson
                      </Button>
                    </Link>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => removeBookmark(bookmark.lessonId)}
                    title="Remove bookmark"
                  >
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Remove
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

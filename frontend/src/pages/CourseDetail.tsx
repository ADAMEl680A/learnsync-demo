import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  Lock,
  PlayCircle,
  Plus,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, EmptyState, LoadingState, ProgressBar } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

interface Lesson {
  id: string;
  title: string;
  position: number;
  kind: 'TEXT' | 'VIDEO' | 'FILE' | string;
  contentMd?: string | null;
  videoUrl?: string | null;
  fileUrl?: string | null;
  estMinutes: number;
}

interface QuizSummary {
  id: string;
  title: string;
  passPercent: number;
  lessonId?: string | null;
}

interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  coverUrl?: string | null;
  published: boolean;
  authorId: string;
  author: { id: string; name: string; bio?: string | null; avatarUrl?: string | null };
  lessons: Lesson[];
  quizzes: QuizSummary[];
  _count?: { enrollments: number };
}

interface Enrollment {
  id: string;
  courseId: string;
  enrolledAt: string;
  progress: Array<{ lessonId: string; completed: boolean; secondsSpent: number }>;
}

const kindIcon = (kind: string) => {
  if (kind === 'VIDEO') return PlayCircle;
  if (kind === 'FILE') return FileText;
  return BookOpen;
};

export default function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);

  const [showLessonForm, setShowLessonForm] = useState(false);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [lessonForm, setLessonForm] = useState({
    title: '',
    kind: 'TEXT',
    contentMd: '',
    videoUrl: '',
    estMinutes: '15',
  });

  const load = async () => {
    if (!id) return;
    try {
      const [courseRes, myRes] = await Promise.all([
        api.get(`/courses/${id}`),
        api.get('/courses/me/courses').catch(() => ({ data: { enrollments: [] } })),
      ]);
      setCourse(courseRes.data.course);
      const mine: Enrollment[] = myRes.data.enrollments || [];
      setEnrollment(mine.find((e) => e.courseId === id) || null);
      setNotFound(false);
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404) setNotFound(true);
      else toast.error(getErrorMessage(error, 'Failed to load course'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const completedIds = useMemo(() => {
    const set = new Set<string>();
    enrollment?.progress.forEach((p) => {
      if (p.completed) set.add(p.lessonId);
    });
    return set;
  }, [enrollment]);

  const completedCount = course ? course.lessons.filter((l) => completedIds.has(l.id)).length : 0;
  const totalLessons = course?.lessons.length ?? 0;
  const progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  const resumeLesson = useMemo(() => {
    if (!course) return undefined;
    return course.lessons.find((l) => !completedIds.has(l.id)) || course.lessons[0];
  }, [course, completedIds]);

  const canManage =
    !!user &&
    !!course &&
    (user.role === 'ADMIN' || (user.role === 'MENTOR' && course.authorId === user.id));

  const handleEnroll = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await api.post(`/courses/${id}/enroll`);
      toast.success('You are now enrolled. Happy learning!');
      await load();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to enroll'));
    } finally {
      setBusy(false);
    }
  };

  const handleUnenroll = async () => {
    if (!id) return;
    if (!window.confirm('Unenroll from this course? Your progress will be kept if you re-enroll.')) return;
    setBusy(true);
    try {
      await api.delete(`/courses/${id}/enroll`);
      toast.success('You have been unenrolled.');
      await load();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to unenroll'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!id || !course) return;
    if (!window.confirm(`Delete “${course.title}”? This permanently removes its lessons and quizzes.`)) return;
    setBusy(true);
    try {
      await api.delete(`/courses/${id}`);
      toast.success('Course deleted.');
      navigate('/courses');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete course'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setLessonBusy(true);
    try {
      const nextPosition = (course?.lessons.reduce((max, l) => Math.max(max, l.position), 0) ?? 0) + 1;
      const payload: Record<string, unknown> = {
        courseId: id,
        title: lessonForm.title.trim(),
        position: nextPosition,
        kind: lessonForm.kind,
        estMinutes: Number(lessonForm.estMinutes) || 10,
      };
      if (lessonForm.contentMd.trim()) payload.contentMd = lessonForm.contentMd;
      if (lessonForm.kind === 'VIDEO' && lessonForm.videoUrl.trim()) {
        payload.videoUrl = lessonForm.videoUrl.trim();
      }
      if (!payload.contentMd && !payload.videoUrl) {
        payload.contentMd = `# ${lessonForm.title.trim()}\n\nLesson content coming soon.`;
      }
      await api.post('/lessons', payload);
      toast.success('Lesson added to the course!');
      setLessonForm({ title: '', kind: 'TEXT', contentMd: '', videoUrl: '', estMinutes: '15' });
      setShowLessonForm(false);
      await load();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to add lesson'));
    } finally {
      setLessonBusy(false);
    }
  };

  if (loading) return <LoadingState label="Loading course..." />;
  if (notFound || !course) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Course not found"
        description="This course may have been removed or the link is incorrect."
        action={
          <Link to="/courses">
            <Button>Back to catalog</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to courses
      </Link>

      {/* Banner */}
      <section className="grid overflow-hidden border bg-card lg:grid-cols-[1fr_0.38fr]">
        <div className="p-6 sm:p-9">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="border bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
              {course.category}
            </span>
            <span className="border bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
              {course.level}
            </span>
            {!course.published && (
              <span className="rounded-full bg-amber-400/90 px-3 py-0.5 text-xs font-semibold text-amber-950">
                Draft · not published
              </span>
            )}
          </div>
          <h1 className="page-title max-w-3xl">{course.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{course.description}</p>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <UserCircle2 className="h-4 w-4" /> {course.author.name}
            </span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4" /> {totalLessons} lessons
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="h-4 w-4" /> {course._count?.enrollments ?? 0} enrolled
            </span>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-6 border-t bg-secondary/60 p-6 sm:flex-row sm:items-center lg:flex-col lg:items-stretch lg:border-l lg:border-t-0 lg:p-8">
          <div>
            <p className="text-sm text-muted-foreground">Course length</p>
            <p className="mt-1 font-display text-2xl font-extrabold tracking-tight">{totalLessons} lessons</p>
          </div>
          <div className="border-t pt-4 text-sm text-muted-foreground sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-4">
            <p className="font-medium text-foreground">Taught by {course.author.name}</p>
            <p className="mt-1">{course._count?.enrollments ?? 0} learners enrolled</p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Curriculum */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Course content</h2>
              <span className="text-sm text-muted-foreground">{totalLessons} lessons</span>
            </div>
            {totalLessons === 0 ? (
              <EmptyState icon={BookOpen} title="No lessons yet" description="The instructor hasn't added lessons to this course yet." />
            ) : (
              <ol className="divide-y divide-border border-y">
                {course.lessons.map((lesson, index) => {
                  const Icon = kindIcon(lesson.kind);
                  const isDone = completedIds.has(lesson.id);
                  const content = (
                    <div className="flex items-center gap-3 py-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-semibold ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="h-5 w-5" /> : index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{lesson.title}</p>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Icon className="h-3.5 w-3.5" /> {lesson.kind.toLowerCase()} · {lesson.estMinutes} min
                        </p>
                      </div>
                      {enrollment ? (
                        isDone ? (
                          <Badge tone="green">Completed</Badge>
                        ) : (
                          <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        )
                      ) : (
                        <Lock className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                  );
                  return (
                    <li key={lesson.id}>
                      {enrollment ? (
                        <Link
                          to={`/courses/${course.id}/lessons/${lesson.id}`}
                          className="block rounded-xl border p-3 transition hover:border-primary/50 hover:bg-accent/40"
                        >
                          {content}
                        </Link>
                      ) : (
                        <div className="rounded-xl border border-dashed p-3 opacity-80">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          {/* Quizzes */}
          <Card>
            <div className="mb-4 flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold text-foreground">Quizzes</h2>
            </div>
            {course.quizzes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No quizzes have been added to this course yet.</p>
            ) : (
              <div className="space-y-2.5">
                {course.quizzes.map((quiz) => (
                  <div
                    key={quiz.id}
                    className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">{quiz.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Pass mark: {quiz.passPercent}%
                        {quiz.lessonId && course.lessons.find((l) => l.id === quiz.lessonId)
                          ? ` · after “${course.lessons.find((l) => l.id === quiz.lessonId)?.title}”`
                          : ''}
                      </p>
                    </div>
                    {enrollment ? (
                      <Link to={`/quizzes/${quiz.id}`}>
                        <Button size="sm" variant="outline">
                          Take quiz <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    ) : (
                      <Badge tone="gray">
                        <Lock className="h-3 w-3" /> Enroll to take
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Instructor tools */}
          {canManage && (
            <Card>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Instructor tools</h2>
                  <p className="text-sm text-muted-foreground">Add lessons or manage this course.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setShowLessonForm((v) => !v)}>
                    <Plus className="mr-1 h-4 w-4" /> {showLessonForm ? 'Close' : 'Add lesson'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={handleDelete}
                    disabled={busy}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete course
                  </Button>
                </div>
              </div>

              {showLessonForm && (
                <form onSubmit={handleAddLesson} className="grid gap-4 border-t pt-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Label htmlFor="lesson-title">Lesson title</Label>
                    <Input
                      id="lesson-title"
                      value={lessonForm.title}
                      onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                      placeholder="e.g. Understanding CSS Flexbox"
                      required
                      minLength={5}
                      maxLength={200}
                    />
                  </div>
                  <div>
                    <Label htmlFor="lesson-kind">Type</Label>
                    <select
                      id="lesson-kind"
                      className="select-input"
                      value={lessonForm.kind}
                      onChange={(e) => setLessonForm({ ...lessonForm, kind: e.target.value })}
                    >
                      <option value="TEXT">Text lesson</option>
                      <option value="VIDEO">Video lesson</option>
                      <option value="FILE">File resource</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="lesson-minutes">Estimated minutes</Label>
                    <Input
                      id="lesson-minutes"
                      type="number"
                      min={1}
                      max={300}
                      value={lessonForm.estMinutes}
                      onChange={(e) => setLessonForm({ ...lessonForm, estMinutes: e.target.value })}
                    />
                  </div>
                  {lessonForm.kind === 'VIDEO' && (
                    <div className="md:col-span-2">
                      <Label htmlFor="lesson-video">Video URL</Label>
                      <Input
                        id="lesson-video"
                        type="url"
                        value={lessonForm.videoUrl}
                        onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })}
                        placeholder="https://example.com/video.mp4"
                      />
                    </div>
                  )}
                  <div className="md:col-span-2">
                    <Label htmlFor="lesson-content">Content (Markdown)</Label>
                    <textarea
                      id="lesson-content"
                      className="textarea-input min-h-[130px] font-mono text-xs"
                      value={lessonForm.contentMd}
                      onChange={(e) => setLessonForm({ ...lessonForm, contentMd: e.target.value })}
                      placeholder="# Lesson heading&#10;&#10;Write the lesson content in Markdown..."
                    />
                  </div>
                  <div className="flex justify-end gap-2 md:col-span-2">
                    <Button type="button" variant="outline" onClick={() => setShowLessonForm(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={lessonBusy}>
                      {lessonBusy ? 'Adding...' : 'Add lesson'}
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card>
            {enrollment ? (
              <>
                <p className="text-sm font-medium text-muted-foreground">Your progress</p>
                <div className="mt-1 flex items-end justify-between">
                  <span className="text-3xl font-bold text-foreground">{progressPercent}%</span>
                  <span className="text-sm text-muted-foreground">
                    {completedCount} / {totalLessons} lessons
                  </span>
                </div>
                <ProgressBar value={progressPercent} className="mt-3 h-2.5" />
                {resumeLesson && (
                  <Link to={`/courses/${course.id}/lessons/${resumeLesson.id}`}>
                    <Button className="mt-5 w-full">
                      {progressPercent === 0 ? 'Start course' : progressPercent >= 100 ? 'Review lessons' : 'Continue learning'}
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </Link>
                )}
                <Button
                  variant="outline"
                  className="mt-2 w-full text-destructive hover:bg-destructive/10"
                  onClick={handleUnenroll}
                  disabled={busy}
                >
                  Unenroll
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-muted-foreground">Ready to start?</p>
                <p className="mt-1 text-lg font-semibold text-foreground">Enroll for free</p>
                <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {totalLessons} structured lessons
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" /> {course.quizzes.length} knowledge quizzes
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Study time &amp; progress tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Course study room access
                  </li>
                </ul>
                <Button className="mt-5 w-full" onClick={handleEnroll} disabled={busy}>
                  {busy ? 'Enrolling...' : 'Enroll in this course'}
                </Button>
              </>
            )}
          </Card>

          <Card>
            <h3 className="mb-3 text-sm font-semibold text-foreground">About the instructor</h3>
                    <div className="flex items-center gap-3 py-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border bg-secondary text-base font-bold text-primary">
                {course.author.name.charAt(0)}
              </div>
              <div>
                <p className="font-semibold text-foreground">{course.author.name}</p>
                <p className="text-xs text-muted-foreground">Course instructor</p>
              </div>
            </div>
            {course.author.bio && <p className="mt-3 text-sm text-muted-foreground">{course.author.bio}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}

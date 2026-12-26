import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  Circle,
  ClipboardList,
  Clock,
  FileText,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Badge, Card, EmptyState, LoadingState } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatRelative } from '../lib/format';

interface Lesson {
  id: string;
  courseId: string;
  title: string;
  position: number;
  kind: string;
  contentMd?: string | null;
  videoUrl?: string | null;
  fileUrl?: string | null;
  estMinutes: number;
}

interface Course {
  id: string;
  title: string;
  lessons: Lesson[];
  quizzes: Array<{ id: string; title: string; passPercent: number; lessonId?: string | null }>;
}

interface Enrollment {
  courseId: string;
  progress: Array<{ lessonId: string; completed: boolean; secondsSpent: number }>;
}

interface Note {
  id: string;
  lessonId?: string | null;
  title: string;
  contentMd: string;
  updatedAt: string;
}

export default function LessonPlayer() {
  const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [bookmarked, setBookmarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const completedRef = useRef(false);

  const load = async () => {
    if (!courseId || !lessonId) return;
    try {
      const [courseRes, lessonRes, myRes, bookmarksRes] = await Promise.all([
        api.get(`/courses/${courseId}`),
        api.get(`/lessons/${lessonId}`),
        api.get('/courses/me/courses').catch(() => ({ data: { enrollments: [] } })),
        api.get('/lessons/bookmarks').catch(() => ({ data: { bookmarks: [] } })),
      ]);
      setCourse(courseRes.data.course);
      setLesson(lessonRes.data.lesson);
      const mine: Enrollment[] = myRes.data.enrollments || [];
      const currentEnrollment = mine.find((e) => e.courseId === courseId) || null;
      setEnrollment(currentEnrollment);
      const marks: Array<{ lessonId: string }> = bookmarksRes.data.bookmarks || [];
      setBookmarked(marks.some((b) => b.lessonId === lessonId));
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load lesson'));
    } finally {
      setLoading(false);
    }
  };

  const loadNotes = async () => {
    if (!lessonId) return;
    try {
      const res = await api.get('/notes', { params: { lessonId } });
      setNotes(res.data.notes || []);
    } catch {
      // Keep existing notes on failure
    }
  };

  useEffect(() => {
    setLoading(true);
    setShowNoteForm(false);
    load();
    loadNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId]);

  const isCompleted = useMemo(() => {
    return !!enrollment?.progress.some((p) => p.lessonId === lessonId && p.completed);
  }, [enrollment, lessonId]);

  useEffect(() => {
    completedRef.current = isCompleted;
  }, [isCompleted]);

  // Study-time heartbeat
  useEffect(() => {
    if (!lessonId || !enrollment) return;
    const record = () => {
      if (document.visibilityState !== 'visible') return;
      api.post(`/lessons/${lessonId}/heartbeat`).catch(() => undefined);
    };
    const timer = window.setInterval(record, 30000);
    return () => window.clearInterval(timer);
  }, [lessonId, enrollment]);

  const completedIds = useMemo(() => {
    const set = new Set<string>();
    enrollment?.progress.forEach((p) => {
      if (p.completed) set.add(p.lessonId);
    });
    return set;
  }, [enrollment]);

  const currentIndex = useMemo(() => {
    if (!course) return -1;
    return course.lessons.findIndex((l) => l.id === lessonId);
  }, [course, lessonId]);

  const prevLesson = currentIndex > 0 && course ? course.lessons[currentIndex - 1] : null;
  const nextLesson =
    course && currentIndex >= 0 && currentIndex < course.lessons.length - 1
      ? course.lessons[currentIndex + 1]
      : null;

  const relatedQuizzes = useMemo(() => {
    if (!course) return [];
    return course.quizzes.filter((q) => !q.lessonId || q.lessonId === lessonId);
  }, [course, lessonId]);

  const toggleComplete = async () => {
    if (!lessonId || !lesson) return;
    if (!enrollment) {
      toast.error('Enroll in this course to track your progress.');
      return;
    }
    setBusy(true);
    try {
      if (isCompleted) {
        await api.delete(`/lessons/${lessonId}/complete`);
        toast.success('Lesson marked as incomplete.');
      } else {
        await api.post(`/lessons/${lessonId}/complete`);
        toast.success('Great job! Lesson completed. 🎉');
      }
      const myRes = await api.get('/courses/me/courses');
      const mine: Enrollment[] = myRes.data.enrollments || [];
      setEnrollment(mine.find((e) => e.courseId === courseId) || null);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update progress'));
    } finally {
      setBusy(false);
    }
  };

  const toggleBookmark = async () => {
    if (!lessonId) return;
    try {
      if (bookmarked) {
        await api.delete(`/lessons/${lessonId}/bookmark`);
        setBookmarked(false);
        toast.success('Bookmark removed.');
      } else {
        await api.put(`/lessons/${lessonId}/bookmark`);
        setBookmarked(true);
        toast.success('Lesson bookmarked.');
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update bookmark'));
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!lessonId || !lesson) return;
    setNoteBusy(true);
    try {
      await api.post('/notes', {
        title: noteTitle.trim(),
        contentMd: noteContent.trim(),
        lessonId,
      });
      toast.success('Note saved!');
      setNoteTitle('');
      setNoteContent('');
      setShowNoteForm(false);
      await loadNotes();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to save note'));
    } finally {
      setNoteBusy(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!window.confirm('Delete this note?')) return;
    try {
      await api.delete(`/notes/${id}`);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      toast.success('Note deleted.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete note'));
    }
  };

  if (loading) return <LoadingState label="Loading lesson..." />;
  if (!course || !lesson) {
    return (
      <EmptyState
        icon={FileText}
        title="Lesson not found"
        description="This lesson may have been removed or is unavailable."
        action={
          <Link to="/courses">
            <Button>Browse courses</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${course.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {course.title}
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={toggleBookmark}>
            {bookmarked ? (
              <>
                <BookmarkCheck className="mr-1.5 h-4 w-4 text-primary" /> Bookmarked
              </>
            ) : (
              <>
                <Bookmark className="mr-1.5 h-4 w-4" /> Bookmark
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant={isCompleted ? 'secondary' : 'default'}
            onClick={toggleComplete}
            disabled={busy}
          >
            <CheckCircle2 className="mr-1.5 h-4 w-4" />
            {isCompleted ? 'Completed · Undo' : 'Mark complete'}
          </Button>
        </div>
      </div>

      {!enrollment && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-200 sm:flex-row sm:items-center">
          <p>You are previewing this lesson. Enroll in the course to save progress, take quizzes and join its study room.</p>
          <Link to={`/courses/${course.id}`}>
            <Button size="sm">Enroll now</Button>
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main lesson */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6 sm:p-8">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge tone="blue">Lesson {lesson.position}</Badge>
              <Badge tone="gray">{lesson.kind.toLowerCase()}</Badge>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> {lesson.estMinutes} min
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{lesson.title}</h1>

            {lesson.videoUrl && (
              <div className="mt-5 overflow-hidden rounded-xl border bg-black">
                <video key={lesson.videoUrl} controls className="aspect-video w-full" src={lesson.videoUrl}>
                  Your browser does not support embedded video.
                </video>
              </div>
            )}

            {lesson.fileUrl && (
              <a
                href={lesson.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-5 flex items-center gap-2 rounded-lg border p-3 text-sm font-medium text-primary hover:bg-accent"
              >
                <FileText className="h-4 w-4" /> Open lesson resource
              </a>
            )}

            {lesson.contentMd ? (
              <div className="markdown mt-6">
                <ReactMarkdown>{lesson.contentMd}</ReactMarkdown>
              </div>
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">This lesson has no written content.</p>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
              <Button
                variant="outline"
                disabled={!prevLesson}
                onClick={() => prevLesson && navigate(`/courses/${course.id}/lessons/${prevLesson.id}`)}
              >
                <ChevronLeft className="mr-1 h-4 w-4" /> Previous
              </Button>
              <Button
                variant={isCompleted ? 'outline' : 'default'}
                onClick={toggleComplete}
                disabled={busy}
              >
                {isCompleted ? '✓ Completed' : 'Complete & continue'}
              </Button>
              <Button
                variant="outline"
                disabled={!nextLesson}
                onClick={() => nextLesson && navigate(`/courses/${course.id}/lessons/${nextLesson.id}`)}
              >
                Next <ChevronLeft className="ml-1 h-4 w-4 rotate-180" />
              </Button>
            </div>
          </Card>

          {/* Related quizzes */}
          {relatedQuizzes.length > 0 && (
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Check your understanding</h2>
              </div>
              <div className="space-y-2.5">
                {relatedQuizzes.map((quiz) => (
                  <div
                    key={quiz.id}
                    className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">{quiz.title}</p>
                      <p className="text-xs text-muted-foreground">Pass mark: {quiz.passPercent}%</p>
                    </div>
                    {enrollment ? (
                      <Link to={`/quizzes/${quiz.id}`}>
                        <Button size="sm" variant="outline">
                          Start quiz <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    ) : (
                      <Badge tone="gray">Enroll to unlock</Badge>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Course outline */}
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-foreground">Course lessons</h2>
            <ol className="space-y-1.5">
              {course.lessons.map((item, index) => {
                const active = item.id === lessonId;
                const done = completedIds.has(item.id);
                return (
                  <li key={item.id}>
                    <Link
                      to={`/courses/${course.id}/lessons/${item.id}`}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
                        active
                          ? 'bg-primary/10 font-semibold text-primary'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 opacity-50" />
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {index + 1}. {item.title}
                      </span>
                      <span className="text-[11px] opacity-70">{item.estMinutes}m</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Card>

          {/* Notes */}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <StickyNote className="h-4 w-4 text-primary" /> My notes
              </h2>
              <Button size="sm" variant="outline" onClick={() => setShowNoteForm((v) => !v)}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add
              </Button>
            </div>

            {showNoteForm && (
              <form onSubmit={handleAddNote} className="mb-4 space-y-3 rounded-lg border bg-muted/30 p-3">
                <div>
                  <Label htmlFor="note-title" className="text-xs">
                    Title
                  </Label>
                  <Input
                    id="note-title"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="e.g. Key takeaway"
                    required
                    minLength={3}
                    maxLength={200}
                    className="mt-1 h-9"
                  />
                </div>
                <div>
                  <Label htmlFor="note-content" className="text-xs">
                    Note
                  </Label>
                  <textarea
                    id="note-content"
                    className="textarea-input mt-1 min-h-[80px] text-sm"
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Write what you learned..."
                    required
                    minLength={5}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setShowNoteForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={noteBusy}>
                    {noteBusy ? 'Saving...' : 'Save note'}
                  </Button>
                </div>
              </form>
            )}

            {notes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No notes for this lesson yet. Jot down key ideas to remember them better.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notes.map((note) => (
                  <div key={note.id} className="group rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground">{note.title}</p>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        className="text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100"
                        title="Delete note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                      {note.contentMd}
                    </p>
                    <p className="mt-2 text-[11px] text-muted-foreground/70">{formatRelative(note.updatedAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  MessageSquare,
  Plus,
  Send,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatRelative } from '../lib/format';

interface Question {
  id: string;
  title: string;
  body: string;
  status: 'OPEN' | 'CLAIMED' | 'RESOLVED' | string;
  askerId: string;
  mentorId?: string | null;
  roomId?: string | null;
  rating?: number | null;
  courseId?: string | null;
  lessonId?: string | null;
  createdAt: string;
  updatedAt: string;
  asker?: { id: string; name: string; avatarUrl?: string | null };
  mentor?: { id: string; name: string } | null;
  course?: { id: string; title: string } | null;
  lesson?: { title: string } | null;
}

interface CourseOption {
  id: string;
  title: string;
}

interface LessonOption {
  id: string;
  title: string;
  position: number;
}

type QueueStatus = 'all' | 'OPEN' | 'CLAIMED' | 'RESOLVED';
type Tab = 'my' | 'queue';

const statusTone = (status: string): 'amber' | 'blue' | 'green' =>
  status === 'RESOLVED' ? 'green' : status === 'CLAIMED' ? 'blue' : 'amber';

const statusLabel = (status: string) =>
  status === 'RESOLVED' ? 'Resolved' : status === 'CLAIMED' ? 'Claimed' : 'Open';

export default function MentorQA() {
  const { user } = useAuth();
  const isMentor = user?.role === 'MENTOR' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<Tab>('my');
  const [myQuestions, setMyQuestions] = useState<Question[]>([]);
  const [queue, setQueue] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Ask form
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);

  const loadQueue = async () => {
    if (!isMentor) return;
    setQueueLoading(true);
    try {
      const params: Record<string, string> = { status: queueStatus };
      if (mineOnly) params.mine = 'true';
      const res = await api.get('/mentor', { params });
      setQueue(res.data.questions || []);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load mentor queue'));
    } finally {
      setQueueLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get('/mentor/me')
      .then((res) => {
        if (!cancelled) setMyQuestions(res.data.questions || []);
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load your questions'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    api
      .get('/courses')
      .then((res) => {
        if (!cancelled) setCourses(res.data.courses || []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (tab === 'queue') void loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, queueStatus, mineOnly, isMentor]);

  useEffect(() => {
    if (!courseId) {
      setLessons([]);
      setLessonId('');
      return;
    }
    api
      .get('/lessons', { params: { courseId } })
      .then((res) => setLessons(res.data.lessons || []))
      .catch(() => setLessons([]));
  }, [courseId]);

  const resetForm = () => {
    setTitle('');
    setBody('');
    setCourseId('');
    setLessonId('');
    setLessons([]);
  };

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        body: body.trim(),
      };
      if (courseId) payload.courseId = courseId;
      if (lessonId) payload.lessonId = lessonId;
      const res = await api.post('/mentor', payload);
      const created: Question = res.data.question;
      setMyQuestions((prev) => [
        {
          ...created,
          asker: created.asker || { id: user?.id || '', name: user?.name || 'You' },
          course: courses.find((c) => c.id === created.courseId)
            ? { id: created.courseId as string, title: courses.find((c) => c.id === created.courseId)!.title }
            : undefined,
          lesson: lessons.find((l) => l.id === created.lessonId)
            ? { title: lessons.find((l) => l.id === created.lessonId)!.title }
            : undefined,
        },
        ...prev,
      ]);
      toast.success('Question sent to mentors!');
      resetForm();
      setShowForm(false);
      if (isMentor) void loadQueue();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to submit question'));
    } finally {
      setSaving(false);
    }
  };

  const handleClaim = async (question: Question) => {
    setBusyId(question.id);
    try {
      const res = await api.post(`/mentor/${question.id}/claim`);
      const updated: Question = {
        ...question,
        ...res.data.question,
        asker: question.asker,
        course: question.course,
        lesson: question.lesson,
      };
      setQueue((prev) => prev.map((q) => (q.id === question.id ? updated : q)));
      toast.success('Question claimed! Continue in the direct chat room.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to claim question'));
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (question: Question) => {
    setBusyId(question.id);
    try {
      const res = await api.post(`/mentor/${question.id}/resolve`);
      const updated: Question = { ...question, ...res.data.question };
      setQueue((prev) => prev.map((q) => (q.id === question.id ? updated : q)));
      setMyQuestions((prev) => prev.map((q) => (q.id === question.id ? { ...q, ...res.data.question } : q)));
      toast.success('Question marked as resolved. 🎉');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to resolve question'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRate = async (question: Question, rating: number) => {
    try {
      const res = await api.post(`/mentor/${question.id}/rate`, { rating });
      setMyQuestions((prev) =>
        prev.map((q) => (q.id === question.id ? { ...q, ...res.data.question, asker: q.asker, course: q.course, lesson: q.lesson } : q))
      );
      toast.success('Thanks for your feedback!');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to rate answer'));
    }
  };

  const myStats = useMemo(
    () => ({
      open: myQuestions.filter((q) => q.status === 'OPEN').length,
      claimed: myQuestions.filter((q) => q.status === 'CLAIMED').length,
      resolved: myQuestions.filter((q) => q.status === 'RESOLVED').length,
    }),
    [myQuestions]
  );

  const renderQuestion = (question: Question, mentorView: boolean) => {
    const showAsker = mentorView || isMentor;
    return (
      <Card key={question.id} className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(question.status)}>{statusLabel(question.status)}</Badge>
              {question.course && (
                <Link
                  to={`/courses/${question.course.id}`}
                  className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-primary"
                >
                  {question.course.title}
                </Link>
              )}
              {question.lesson && (
                <span className="text-[11px] text-muted-foreground">· {question.lesson.title}</span>
              )}
            </div>
            <h3 className="mt-2 font-semibold text-foreground">{question.title}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {question.body}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
          {showAsker && question.asker && (
            <span className="flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[9px] font-bold text-primary">
                {question.asker.name.charAt(0)}
              </span>
              Asked by {question.asker.name}
            </span>
          )}
          {question.mentor && (
            <span className="flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-emerald-500" /> Mentor: {question.mentor.name}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> {formatRelative(question.createdAt)}
          </span>
        </div>

        {/* Learner rating / status */}
        {!mentorView && question.status === 'RESOLVED' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-emerald-50 p-3 dark:bg-emerald-900/20">
            <div className="text-xs text-emerald-800 dark:text-emerald-200">
              {question.rating ? (
                <span>You rated this answer {question.rating}/5 — thanks!</span>
              ) : (
                <span>Was this answer helpful? Rate it:</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => handleRate(question, value)}
                  title={`${value} star${value > 1 ? 's' : ''}`}
                  className={`transition hover:scale-110 ${
                    (question.rating || 0) >= value
                      ? 'text-amber-400'
                      : 'text-muted-foreground/40 hover:text-amber-300'
                  }`}
                >
                  <Star className="h-5 w-5 fill-current" />
                </button>
              ))}
            </div>
          </div>
        )}

        {!mentorView && question.status === 'CLAIMED' && question.roomId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-900/20 dark:text-blue-200">
            <span>A mentor has claimed your question and started a direct chat.</span>
            <Link to={`/chat/${question.roomId}`}>
              <Button size="sm" variant="outline">
                <MessageSquare className="mr-1.5 h-3.5 w-3.5" /> Open chat
              </Button>
            </Link>
          </div>
        )}

        {/* Mentor controls */}
        {mentorView && (
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            {question.status === 'OPEN' && (
              <Button size="sm" onClick={() => handleClaim(question)} disabled={busyId === question.id}>
                <UserCheck className="mr-1.5 h-4 w-4" />
                {busyId === question.id ? 'Claiming...' : 'Claim & chat'}
              </Button>
            )}
            {question.status === 'CLAIMED' && (
              <>
                {question.roomId && (
                  <Link to={`/chat/${question.roomId}`}>
                    <Button size="sm" variant="outline">
                      <MessageSquare className="mr-1.5 h-4 w-4" /> Open chat
                    </Button>
                  </Link>
                )}
                {question.mentorId === user?.id || user?.role === 'ADMIN' ? (
                  <Button size="sm" onClick={() => handleResolve(question)} disabled={busyId === question.id}>
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    {busyId === question.id ? 'Resolving...' : 'Mark resolved'}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Claimed by {question.mentor?.name || 'another mentor'}
                  </span>
                )}
              </>
            )}
            {question.status === 'RESOLVED' && (
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Resolved
                {question.rating ? ` · rated ${question.rating}/5` : ''}
              </span>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mentor Q&A"
        description={
          isMentor
            ? 'Help learners by answering their questions, then continue the conversation in chat.'
            : 'Stuck on something? Ask a mentor and get personalised guidance.'
        }
      >
        <Button
          onClick={() => {
            setShowForm((v) => !v);
            if (showForm) resetForm();
          }}
          variant={showForm ? 'outline' : 'default'}
        >
          {showForm ? <X className="mr-1.5 h-4 w-4" /> : <Plus className="mr-1.5 h-4 w-4" />}
          {showForm ? 'Cancel' : 'Ask a question'}
        </Button>
      </PageHeader>

      {showForm && (
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
            <HelpCircle className="h-5 w-5 text-primary" /> Ask a mentor
          </h2>
          <form onSubmit={handleAsk} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="question-title">Question title</Label>
              <Input
                id="question-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. How does useEffect cleanup work?"
                required
                minLength={5}
                maxLength={200}
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="question-body">Details</Label>
              <textarea
                id="question-body"
                className="textarea-input min-h-[110px]"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Explain what you've tried and where you're stuck (at least 10 characters)..."
                required
                minLength={10}
                maxLength={2000}
              />
            </div>
            <div>
              <Label htmlFor="question-course">Related course (optional)</Label>
              <select
                id="question-course"
                className="select-input"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">No specific course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="question-lesson">Related lesson (optional)</Label>
              <select
                id="question-lesson"
                className="select-input"
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                disabled={!courseId}
              >
                <option value="">{courseId ? 'No specific lesson' : 'Choose a course first'}</option>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.position}. {lesson.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 md:col-span-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                <Send className="mr-1.5 h-4 w-4" /> {saving ? 'Sending...' : 'Send question'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Tabs */}
      {isMentor && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('my')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === 'my'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            My questions ({myQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('queue')}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === 'queue'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            Mentor queue
          </button>
        </div>
      )}

      {tab === 'my' ? (
        <>
          {isMentor && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300">
                  <HelpCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xl font-bold text-foreground">{myStats.open}</p>
                  <p className="text-xs text-muted-foreground">Open</p>
                </div>
              </Card>
              <Card className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xl font-bold text-foreground">{myStats.claimed}</p>
                  <p className="text-xs text-muted-foreground">In progress</p>
                </div>
              </Card>
              <Card className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xl font-bold text-foreground">{myStats.resolved}</p>
                  <p className="text-xs text-muted-foreground">Resolved</p>
                </div>
              </Card>
            </div>
          )}

          {loading ? (
            <LoadingState label="Loading your questions..." />
          ) : myQuestions.length === 0 ? (
            <EmptyState
              icon={HelpCircle}
              title="No questions yet"
              description="Ask a mentor whenever something is unclear — no question is too small."
              action={
                <Button onClick={() => setShowForm(true)}>
                  <Plus className="mr-1.5 h-4 w-4" /> Ask your first question
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">{myQuestions.map((q) => renderQuestion(q, false))}</div>
          )}
        </>
      ) : (
        <>
          {/* Queue filters */}
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'OPEN', 'CLAIMED', 'RESOLVED'] as QueueStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setQueueStatus(status)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition ${
                    queueStatus === status
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {status === 'all' ? 'All' : status.toLowerCase()}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => setMineOnly(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Only my claimed questions
            </label>
          </Card>

          {queueLoading ? (
            <LoadingState label="Loading mentor queue..." />
          ) : queue.length === 0 ? (
            <EmptyState
              icon={HelpCircle}
              title="Queue is clear"
              description={
                mineOnly
                  ? "You haven't claimed any questions with this status."
                  : 'No questions match these filters right now.'
              }
            />
          ) : (
            <div className="space-y-3">{queue.map((q) => renderQuestion(q, true))}</div>
          )}
        </>
      )}

      {!isMentor && myQuestions.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-[hsl(var(--teal))] bg-secondary/60">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Prefer chatting with peers?</p>
              <p className="text-xs text-muted-foreground">Join a study room or message a mentor directly.</p>
            </div>
          </div>
          <Link to="/chat">
            <Button variant="outline" size="sm">
              Open chat <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </Link>
        </Card>
      )}
    </div>
  );
}

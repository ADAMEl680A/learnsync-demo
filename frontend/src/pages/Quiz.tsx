import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ClipboardList, Send, Sparkles } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Badge, Card, EmptyState, LoadingState } from '../components/common';
import { Button } from '../components/ui/button';
import { formatDate, parseJsonArray } from '../lib/format';

interface Quiz {
  id: string;
  title: string;
  passPercent: number;
  course: { id: string; title: string };
  lesson?: { title: string } | null;
}

interface Question {
  id: string;
  position: number;
  kind: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | string;
  prompt: string;
  optionsJson: string;
}

interface Attempt {
  id: string;
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  submittedAt: string;
}

export default function Quiz() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setAnswers({});
    Promise.all([
      api.get(`/quizzes/${id}`),
      api.get(`/quizzes/${id}/questions`),
      api.get(`/quizzes/${id}/attempts`).catch(() => ({ data: { attempts: [] } })),
    ])
      .then(([quizRes, questionsRes, attemptsRes]) => {
        if (cancelled) return;
        setQuiz(quizRes.data.quiz);
        setQuestions(questionsRes.data.questions || []);
        setAttempts(attemptsRes.data.attempts || []);
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load quiz'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const answeredCount = useMemo(
    () => questions.filter((q) => (answers[q.id]?.length ?? 0) > 0).length,
    [questions, answers]
  );

  const bestScore = useMemo(
    () => (attempts.length > 0 ? Math.max(...attempts.map((a) => a.scorePercent)) : null),
    [attempts]
  );

  const toggleOption = (question: Question, optionIndex: number) => {
    setAnswers((prev) => {
      const current = prev[question.id] || [];
      if (question.kind === 'MULTIPLE_CHOICE') {
        const next = current.includes(optionIndex)
          ? current.filter((i) => i !== optionIndex)
          : [...current, optionIndex];
        return { ...prev, [question.id]: next.sort((a, b) => a - b) };
      }
      return { ...prev, [question.id]: [optionIndex] };
    });
  };

  const handleSubmit = async () => {
    if (!id || !quiz) return;
    if (answeredCount < questions.length) {
      toast.error(`Please answer all questions before submitting (${answeredCount}/${questions.length}).`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post(`/quizzes/${id}/attempts`, { answersJson: answers });
      sessionStorage.setItem(
        `quiz-result-${id}`,
        JSON.stringify({ attempt: res.data.attempt, review: res.data.review || [] })
      );
      toast.success(res.data.scorePercent >= quiz.passPercent ? 'You passed the quiz! 🎉' : 'Quiz submitted.');
      navigate(`/quizzes/${id}/result`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to submit quiz'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState label="Loading quiz..." />;
  if (!quiz) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Quiz not found"
        description="This quiz may have been removed."
        action={
          <Link to="/courses">
            <Button>Back to courses</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${quiz.course.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {quiz.course.title}
        </Link>
        {attempts.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge tone="gray">{attempts.length} attempt{attempts.length === 1 ? '' : 's'}</Badge>
            {bestScore !== null && (
              <Badge tone={bestScore >= quiz.passPercent ? 'green' : 'amber'}>Best: {bestScore}%</Badge>
            )}
          </div>
        )}
      </div>

      <Card className="relative overflow-hidden border-l-4 border-l-primary">
        <div className="relative">
          <div className="mb-2 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </span>
            <Badge tone="blue">Knowledge check</Badge>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">{quiz.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {questions.length} question{questions.length === 1 ? '' : 's'} · Pass mark {quiz.passPercent}%
            {quiz.lesson?.title ? ` · Covers “${quiz.lesson.title}”` : ''}
          </p>
          {attempts.length > 0 && (
            <div className="mt-4 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
              Last attempt: {attempts[0].scorePercent}% ({attempts[0].correctCount}/{attempts[0].totalCount} correct) on{' '}
              {formatDate(attempts[0].submittedAt, true)}
            </div>
          )}
        </div>
      </Card>

      {questions.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No questions yet" description="This quiz doesn't have any questions." />
      ) : (
        <>
          <div className="sticky top-20 z-20 flex items-center gap-3 border bg-card px-4 py-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {answeredCount} / {questions.length} answered
            </span>
          </div>

          {questions.map((question, qIndex) => {
            const options = parseJsonArray<string>(question.optionsJson);
            const selected = answers[question.id] || [];
            const isMultiple = question.kind === 'MULTIPLE_CHOICE';
            return (
              <Card key={question.id}>
                <div className="mb-4 flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {qIndex + 1}
                  </span>
                  <div>
                    <p className="font-semibold leading-snug text-foreground">{question.prompt}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {isMultiple ? 'Select all that apply' : 'Select one answer'}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {options.map((option, optionIndex) => {
                    const active = selected.includes(optionIndex);
                    return (
                      <label
                        key={optionIndex}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition ${
                          active
                            ? 'border-primary bg-primary/5 text-foreground shadow-sm'
                            : 'border-border hover:border-primary/40 hover:bg-accent/40'
                        }`}
                      >
                        <input
                          type={isMultiple ? 'checkbox' : 'radio'}
                          name={question.id}
                          checked={active}
                          onChange={() => toggleOption(question, optionIndex)}
                          className="h-4 w-4 shrink-0 accent-primary"
                        />
                        <span className="flex-1">{option}</span>
                        {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                      </label>
                    );
                  })}
                </div>
              </Card>
            );
          })}

          <div className="flex flex-col-reverse items-center justify-between gap-3 pb-6 sm:flex-row">
            <Link to={`/courses/${quiz.course.id}`} className="text-sm text-muted-foreground hover:text-foreground">
              Cancel and return to course
            </Link>
            <Button size="lg" onClick={handleSubmit} disabled={submitting}>
              <Send className="mr-2 h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit quiz'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

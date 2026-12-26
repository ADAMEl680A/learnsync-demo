import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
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
}

interface Question {
  id: string;
  position: number;
  kind: string;
  prompt: string;
  optionsJson: string;
  explanation?: string | null;
}

interface ReviewItem {
  questionId: string;
  userAnswer: number[];
  correctAnswer: number[];
  isCorrect: boolean;
}

interface Attempt {
  id: string;
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  answersJson: string;
  submittedAt: string;
  review?: ReviewItem[];
}

interface LocationState {
  attempt?: Attempt;
  review?: ReviewItem[];
}

export default function QuizResult() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const state = (location.state || {}) as LocationState;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [latest, setLatest] = useState<Attempt | null>(state.attempt || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);

    const cachedRaw = sessionStorage.getItem(`quiz-result-${id}`);
    let cachedAttempt: Attempt | null = state.attempt || null;
    let cachedReview: ReviewItem[] | undefined = state.review;
    if (cachedRaw) {
      try {
        const cached = JSON.parse(cachedRaw) as { attempt?: Attempt; review?: ReviewItem[] };
        if (cached.attempt) {
          cachedAttempt = cached.attempt;
          cachedReview = cached.review;
        }
      } catch {
        // Ignore malformed cache
      }
    }

    Promise.all([
      api.get(`/quizzes/${id}`),
      api.get(`/quizzes/${id}/questions`),
      api.get(`/quizzes/${id}/attempts`).catch(() => ({ data: { attempts: [] } })),
    ])
      .then(([quizRes, questionsRes, attemptsRes]) => {
        if (cancelled) return;
        setQuiz(quizRes.data.quiz);
        setQuestions(questionsRes.data.questions || []);
        const loadedAttempts: Attempt[] = attemptsRes.data.attempts || [];
        setAttempts(loadedAttempts);
        if (cachedAttempt) {
          setLatest({ ...cachedAttempt, review: cachedReview ?? cachedAttempt.review });
        } else if (loadedAttempts.length > 0) {
          setLatest(loadedAttempts[0]);
        }
      })
      .catch((error) => {
        if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load result'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, state.attempt, state.review]);

  const review = latest?.review || [];
  const reviewMap = useMemo(() => {
    const map = new Map<string, ReviewItem>();
    review.forEach((item) => map.set(item.questionId, item));
    return map;
  }, [review]);

  if (loading) return <LoadingState label="Loading your result..." />;
  if (!quiz) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Result unavailable"
        description="We couldn't find this quiz."
        action={
          <Link to="/courses">
            <Button>Back to courses</Button>
          </Link>
        }
      />
    );
  }
  if (!latest) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No attempt found"
        description="Take the quiz to see your results here."
        action={
          <Link to={`/quizzes/${quiz.id}`}>
            <Button>Start quiz</Button>
          </Link>
        }
      />
    );
  }

  const passed = latest.scorePercent >= quiz.passPercent;
  const scoreColor = passed ? '#10b981' : latest.scorePercent >= quiz.passPercent / 2 ? '#f59e0b' : '#ef4444';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${quiz.course.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to {quiz.course.title}
        </Link>
        <Badge tone={passed ? 'green' : 'amber'}>{passed ? 'Passed' : 'Not passed yet'}</Badge>
      </div>

      {/* Summary */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          <div
            className="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(${scoreColor} ${latest.scorePercent * 3.6}deg, hsl(var(--secondary)) 0deg)`,
            }}
          >
            <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-card">
              <span className="text-3xl font-extrabold text-foreground">{latest.scorePercent}%</span>
              <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Score</span>
            </div>
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-medium text-muted-foreground">Quiz result</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-foreground">{quiz.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              You answered <span className="font-semibold text-foreground">{latest.correctCount}</span> of{' '}
              <span className="font-semibold text-foreground">{latest.totalCount}</span> questions correctly.
              The pass mark is {quiz.passPercent}%.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Submitted {formatDate(latest.submittedAt, true)}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Link to={`/quizzes/${quiz.id}`}>
                <Button>
                  <RotateCcw className="mr-1.5 h-4 w-4" /> Retake quiz
                </Button>
              </Link>
              <Link to={`/courses/${quiz.course.id}`}>
                <Button variant="outline">Back to course</Button>
              </Link>
            </div>
          </div>
        </div>
      </Card>

      {/* Review */}
      {review.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Answer review</h2>
          {questions.map((question, index) => {
            const item = reviewMap.get(question.id);
            const options = parseJsonArray<string>(question.optionsJson);
            if (!item) return null;
            return (
              <Card key={question.id}>
                <div className="mb-3 flex items-start gap-3">
                  {item.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Question {index + 1}</p>
                    <p className="font-semibold leading-snug text-foreground">{question.prompt}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {options.map((option, optionIndex) => {
                    const isCorrect = item.correctAnswer.includes(optionIndex);
                    const isUser = item.userAnswer.includes(optionIndex);
                    return (
                      <div
                        key={optionIndex}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                          isCorrect
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-200'
                            : isUser
                              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200'
                              : 'text-muted-foreground'
                        }`}
                      >
                        <span className="flex-1">{option}</span>
                        {isCorrect && <Badge tone="green">Correct answer</Badge>}
                        {isUser && !isCorrect && <Badge tone="red">Your answer</Badge>}
                        {isUser && isCorrect && <Badge tone="green">Your answer</Badge>}
                      </div>
                    );
                  })}
                </div>
                {question.explanation && (
                  <p className="mt-3 rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground">Explanation: </span>
                    {question.explanation}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Attempt history */}
      {attempts.length > 1 && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-foreground">
            <Trophy className="h-5 w-5 text-amber-500" /> Attempt history
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium">Score</th>
                  <th className="py-2 pr-4 font-medium">Correct</th>
                  <th className="py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-4 text-muted-foreground">{formatDate(attempt.submittedAt, true)}</td>
                    <td className="py-2.5 pr-4 font-semibold text-foreground">{attempt.scorePercent}%</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {attempt.correctCount}/{attempt.totalCount}
                    </td>
                    <td className="py-2.5">
                      <Badge tone={attempt.scorePercent >= quiz.passPercent ? 'green' : 'amber'}>
                        {attempt.scorePercent >= quiz.passPercent ? 'Passed' : 'Not passed'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

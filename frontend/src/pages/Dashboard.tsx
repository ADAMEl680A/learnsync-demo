import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Flame,
  GraduationCap,
  HelpCircle,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, EmptyState, LoadingState, ProgressBar, StatCard } from '../components/common';
import { Button } from '../components/ui/button';
import { daysUntil, formatMinutes } from '../lib/format';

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
  coverUrl?: string | null;
  author?: { id: string; name: string; avatarUrl?: string | null };
  lessons?: Lesson[];
  _count?: { enrollments: number };
}

interface EnrolledCourse extends Course {
  progressPercent: number;
  completedLessons: number;
  totalLessons: number;
}

interface Goal {
  id: string;
  title: string;
  description?: string | null;
  targetDate: string;
  status: string;
  courseId?: string | null;
}

interface DashboardData {
  continueLearning?: EnrolledCourse;
  courses: EnrolledCourse[];
  weeklyMinutes: number;
  weeklyGoal: number;
  streak: number;
  longestStreak: number;
  goals: Goal[];
  upcomingGoals: Goal[];
  recommendedCourses: Course[];
  quizStats: { average: number; best: number };
}

interface ActivityDay {
  date: string;
  minutes: number;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [activity, setActivity] = useState<ActivityDay[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get('/progress/dashboard'),
      api.get('/progress/activity?days=7'),
    ])
      .then(([dashboardRes, activityRes]) => {
        if (cancelled) return;
        setData(dashboardRes.data);
        setActivity(activityRes.data.activity || []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingState label="Loading your dashboard..." />;
  if (!data) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Dashboard unavailable"
        description="We couldn't load your learning data. Please refresh the page and try again."
      />
    );
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const goalPercent = data.weeklyGoal > 0 ? (data.weeklyMinutes / data.weeklyGoal) * 100 : 0;
  const maxMinutes = Math.max(30, ...activity.map((a) => a.minutes));

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="grid overflow-hidden border bg-card lg:grid-cols-[1.35fr_0.65fr]">
        <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-11">
          <div className="max-w-2xl">
            <p className="mb-2 text-sm font-semibold text-primary">{greeting}</p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Welcome back, {user?.name}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
              {data.continueLearning
                ? `Pick up where you left off in “${data.continueLearning.title}” — you are ${data.continueLearning.progressPercent}% through it.`
                : 'Explore the catalog and enroll in a course to start your learning journey.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {data.continueLearning ? (
                <Link to={`/courses/${data.continueLearning.id}`}>
                  <Button>
                    Continue learning <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <Link to="/courses">
                  <Button>Browse courses</Button>
                </Link>
              )}
              <Link to="/goals">
                <Button variant="outline">
                  <Target className="mr-1.5 h-4 w-4" /> Set a goal
                </Button>
              </Link>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between border-t bg-secondary/60 p-6 sm:p-8 lg:border-l lg:border-t-0 lg:p-9">
          <div>
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="font-semibold text-muted-foreground">Weekly study goal</span>
              <span className="font-display text-xl font-extrabold tracking-tight text-foreground">
                {formatMinutes(data.weeklyMinutes)} / {formatMinutes(data.weeklyGoal)}
              </span>
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-border">
              <div
                className="h-full rounded-full bg-primary transition-all duration-700"
                style={{ width: `${Math.min(100, goalPercent)}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {goalPercent >= 100
                ? 'Weekly goal reached. Keep your rhythm going.'
                : `${Math.max(0, data.weeklyGoal - data.weeklyMinutes)} minutes left to hit your target this week.`}
            </p>
          </div>
          <div className="mt-8 border-t border-border pt-4 text-xs text-muted-foreground">
            Your progress is saved automatically as you study.
          </div>
        </div>
      </section>

      {/* Role shortcuts */}
      {(user?.role === 'MENTOR' || user?.role === 'ADMIN') && (
        <section className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/mentor-qa"
            className="flex items-center justify-between border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-foreground">Mentor Q&amp;A queue</p>
                <p className="text-xs text-muted-foreground">Claim and resolve learner questions</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          {user?.role === 'ADMIN' ? (
            <Link
              to="/admin"
              className="flex items-center justify-between border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/40"
            >
              <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Admin panel</p>
                  <p className="text-xs text-muted-foreground">Manage users, roles and courses</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          ) : (
            <Link
              to="/courses"
              className="flex items-center justify-between border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/40"
            >
              <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <PlusCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Create a course</p>
                  <p className="text-xs text-muted-foreground">Share your knowledge with learners</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          )}
        </section>
      )}

      {/* Stats */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Activity}
          label="Study time this week"
          value={formatMinutes(data.weeklyMinutes)}
          hint={`${Math.round(goalPercent)}% of weekly goal`}
          tone="blue"
        />
        <StatCard
          icon={Flame}
          label="Current streak"
          value={`${data.streak} ${data.streak === 1 ? 'day' : 'days'}`}
          hint={`Longest streak: ${data.longestStreak} days`}
          tone="amber"
        />
        <StatCard
          icon={GraduationCap}
          label="Enrolled courses"
          value={data.courses.length}
          hint={`${data.courses.filter((c) => c.progressPercent >= 100).length} completed`}
          tone="green"
        />
        <StatCard
          icon={Trophy}
          label="Quiz average"
          value={`${data.quizStats.average}%`}
          hint={`Best score: ${data.quizStats.best}%`}
          tone="purple"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Continue / my courses */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Your courses</h2>
                <p className="text-sm text-muted-foreground">Track progress across everything you're learning.</p>
              </div>
              <Link to="/my-learning" className="text-sm font-medium text-primary hover:underline">
                View all
              </Link>
            </div>

            {data.courses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No courses yet"
                description="Enroll in your first course from the catalog to see progress here."
                action={
                  <Link to="/courses">
                    <Button>Explore courses</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-4">
                {data.courses.slice(0, 3).map((course) => (
                  <Link
                    key={course.id}
                    to={`/courses/${course.id}`}
                    className="group flex flex-col gap-3 border p-4 transition-colors hover:border-primary/50 hover:bg-muted/40 sm:flex-row sm:items-center"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center border bg-secondary font-display text-lg font-extrabold text-primary">
                      {course.title.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground group-hover:text-primary">{course.title}</p>
                        <Badge tone={course.progressPercent >= 100 ? 'green' : 'blue'}>
                          {course.progressPercent >= 100 ? 'Completed' : `${course.progressPercent}%`}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {course.completedLessons} of {course.totalLessons} lessons Â· {course.category} Â· {course.level}
                      </p>
                      <ProgressBar value={course.progressPercent} className="mt-2.5" />
                    </div>
                    <ArrowRight className="hidden h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary sm:block" />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Activity */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Study activity</h2>
                <p className="text-sm text-muted-foreground">Minutes studied over the last 7 days.</p>
              </div>
              <Badge tone="blue">{formatMinutes(data.weeklyMinutes)} this week</Badge>
            </div>
            <div className="flex h-44 items-end gap-2 sm:gap-4">
              {activity.map((day) => {
                const height = Math.max(4, (day.minutes / maxMinutes) * 100);
                const label = new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
                  weekday: 'short',
                });
                return (
                  <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {day.minutes > 0 ? `${Math.round(day.minutes)}m` : ''}
                    </span>
                    <div className="flex h-28 w-full items-end justify-center">
                      <div
                        className="w-full max-w-[42px] rounded-t-sm bg-primary transition-all duration-500"
                        style={{ height: `${height}%` }}
                        title={`${Math.round(day.minutes)} minutes`}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">{label}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Upcoming goals */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Upcoming goals</h2>
              <Link to="/goals" className="text-sm font-medium text-primary hover:underline">
                Manage
              </Link>
            </div>
            {data.goals.length === 0 ? (
              <div className="rounded-lg border border-dashed p-5 text-center">
                <Target className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No active goals yet.</p>
                <Link to="/goals" className="mt-3 inline-block">
                  <Button size="sm" variant="outline">
                    Create a goal
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {data.goals.slice(0, 4).map((goal) => {
                  const days = daysUntil(goal.targetDate);
                  return (
                    <div key={goal.id} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{goal.title}</p>
                        <Badge tone={days < 0 ? 'red' : days <= 7 ? 'amber' : 'blue'}>
                          {days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `${days}d left`}
                        </Badge>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {new Date(goal.targetDate).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Recommended */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Recommended for you</h2>
              <Link to="/courses" className="text-sm font-medium text-primary hover:underline">
                Catalog
              </Link>
            </div>
            {data.recommendedCourses.length === 0 ? (
              <div className="rounded-lg border border-dashed p-5 text-center">
                <Sparkles className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">You're enrolled in every matching course!</p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.recommendedCourses.map((course) => (
                  <Link
                    key={course.id}
                    to={`/courses/${course.id}`}
                    className="group flex items-start gap-3 border p-3 transition-colors hover:border-primary/50 hover:bg-muted/40"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent font-display text-sm font-bold text-accent-foreground">
                      {course.title.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-1 text-sm font-semibold text-foreground group-hover:text-primary">
                        {course.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {course.category} Â· {course.level}
                      </p>
                      {course.author && (
                        <p className="mt-0.5 text-xs text-muted-foreground">by {course.author.name}</p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

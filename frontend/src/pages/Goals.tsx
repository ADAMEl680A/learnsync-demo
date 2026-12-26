import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Badge, Card, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { daysUntil, formatDate, toDateInput } from '../lib/format';

interface Goal {
  id: string;
  title: string;
  description?: string | null;
  targetDate: string;
  courseId?: string | null;
  status: 'ACTIVE' | 'DONE' | 'MISSED' | string;
  createdAt: string;
}

interface CourseOption {
  id: string;
  title: string;
}

type Filter = 'ALL' | 'ACTIVE' | 'DONE';

export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const defaultDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateInput(d);
  }, []);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState(defaultDate);
  const [courseId, setCourseId] = useState('');

  const load = async () => {
    try {
      const [goalsRes, coursesRes] = await Promise.all([
        api.get('/goals'),
        api.get('/courses').catch(() => ({ data: { courses: [] } })),
      ]);
      setGoals(goalsRes.data.goals || []);
      setCourses(coursesRes.data.courses || []);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load goals'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const courseTitle = (id?: string | null) => courses.find((c) => c.id === id)?.title;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        targetDate: new Date(`${targetDate}T12:00:00`).toISOString(),
      };
      if (description.trim()) payload.description = description.trim();
      if (courseId) payload.courseId = courseId;
      const res = await api.post('/goals', payload);
      setGoals((prev) => [...prev, res.data.goal].sort((a, b) => +new Date(a.targetDate) - +new Date(b.targetDate)));
      setTitle('');
      setDescription('');
      setCourseId('');
      setTargetDate(defaultDate);
      setShowForm(false);
      toast.success('Goal created! Stay consistent. 🎯');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to create goal'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (goal: Goal) => {
    const nextStatus = goal.status === 'DONE' ? 'ACTIVE' : 'DONE';
    setBusyId(goal.id);
    try {
      const res = await api.patch(`/goals/${goal.id}`, { status: nextStatus });
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? res.data.goal : g)));
      toast.success(nextStatus === 'DONE' ? 'Goal completed! 🎉' : 'Goal reopened.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update goal'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (goal: Goal) => {
    if (!window.confirm(`Delete goal “${goal.title}”?`)) return;
    setBusyId(goal.id);
    try {
      await api.delete(`/goals/${goal.id}`);
      setGoals((prev) => prev.filter((g) => g.id !== goal.id));
      toast.success('Goal deleted.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete goal'));
    } finally {
      setBusyId(null);
    }
  };

  const filtered = goals.filter((g) => {
    if (filter === 'ACTIVE') return g.status === 'ACTIVE';
    if (filter === 'DONE') return g.status !== 'ACTIVE';
    return true;
  });

  const stats = {
    total: goals.length,
    active: goals.filter((g) => g.status === 'ACTIVE').length,
    done: goals.filter((g) => g.status === 'DONE').length,
  };

  if (loading) return <LoadingState label="Loading your goals..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Goals"
        description="Set clear targets and track your progress towards them."
      >
        <Button onClick={() => setShowForm((v) => !v)} variant={showForm ? 'outline' : 'default'}>
          {showForm ? <X className="mr-1.5 h-4 w-4" /> : <Plus className="mr-1.5 h-4 w-4" />}
          {showForm ? 'Cancel' : 'New goal'}
        </Button>
      </PageHeader>

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Target className="h-5 w-5" />
          </div>
          <div>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
            <p className="text-xs text-muted-foreground">Total goals</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-2xl font-bold text-foreground">{stats.active}</p>
            <p className="text-xs text-muted-foreground">In progress</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-2xl font-bold text-foreground">{stats.done}</p>
            <p className="text-xs text-muted-foreground">Completed</p>
          </div>
        </Card>
      </div>

      {showForm && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-foreground">Create a new goal</h2>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="goal-title">Goal title</Label>
              <Input
                id="goal-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Finish the Python data analysis course"
                required
                minLength={5}
                maxLength={200}
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="goal-description">Description (optional)</Label>
              <textarea
                id="goal-description"
                className="textarea-input min-h-[80px]"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What exactly do you want to achieve, and by when?"
                maxLength={500}
              />
            </div>
            <div>
              <Label htmlFor="goal-date">Target date</Label>
              <Input
                id="goal-date"
                type="date"
                value={targetDate}
                min={toDateInput(new Date())}
                onChange={(e) => setTargetDate(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="goal-course">Related course (optional)</Label>
              <select
                id="goal-course"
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
            <div className="flex justify-end gap-2 md:col-span-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Creating...' : 'Create goal'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'ALL', label: `All (${stats.total})` },
            { key: 'ACTIVE', label: `In progress (${stats.active})` },
            { key: 'DONE', label: `Completed (${stats.done})` },
          ] as Array<{ key: Filter; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              filter === tab.key
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Target}
          title={goals.length === 0 ? 'No goals yet' : 'Nothing here'}
          description={
            goals.length === 0
              ? 'Goals keep you accountable. Create your first learning goal to get started.'
              : 'Try another filter or create a new goal.'
          }
          action={
            <Button onClick={() => setShowForm(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Create a goal
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((goal) => {
            const isDone = goal.status === 'DONE';
            const days = daysUntil(goal.targetDate);
            const overdue = !isDone && days < 0;
            return (
              <Card
                key={goal.id}
                className={`flex flex-col gap-4 sm:flex-row sm:items-start ${
                  isDone ? 'opacity-80' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleStatus(goal)}
                  disabled={busyId === goal.id}
                  className={`mt-0.5 shrink-0 transition ${
                    isDone ? 'text-emerald-500' : 'text-muted-foreground hover:text-primary'
                  }`}
                  title={isDone ? 'Reopen goal' : 'Mark as done'}
                >
                  {isDone ? <CheckCircle2 className="h-6 w-6" /> : <Circle className="h-6 w-6" />}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`font-semibold text-foreground ${
                        isDone ? 'line-through decoration-muted-foreground/60' : ''
                      }`}
                    >
                      {goal.title}
                    </h3>
                    <Badge tone={isDone ? 'green' : goal.status === 'MISSED' || overdue ? 'red' : 'blue'}>
                      {isDone ? 'Completed' : goal.status === 'MISSED' || overdue ? 'Overdue' : 'In progress'}
                    </Badge>
                  </div>
                  {goal.description && <p className="mt-1 text-sm text-muted-foreground">{goal.description}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <CalendarClock className="h-3.5 w-3.5" /> Due {formatDate(goal.targetDate)}
                    </span>
                    {!isDone && (
                      <span className={overdue ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                        {days === 0
                          ? 'Due today'
                          : days > 0
                            ? `${days} day${days === 1 ? '' : 's'} remaining`
                            : `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`}
                      </span>
                    )}
                    {goal.courseId && courseTitle(goal.courseId) && (
                      <span className="rounded-full bg-muted px-2 py-0.5">{courseTitle(goal.courseId)}</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                  <Button size="sm" variant="outline" onClick={() => toggleStatus(goal)} disabled={busyId === goal.id}>
                    {isDone ? 'Reopen' : 'Mark done'}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(goal)}
                    disabled={busyId === goal.id}
                    title="Delete goal"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

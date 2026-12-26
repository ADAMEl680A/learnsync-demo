import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Timer,
  Users,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, EmptyState, LoadingState, PageHeader, RoleBadge, StatCard } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { formatDate, formatRelative } from '../lib/format';

interface RoleCount {
  role: string;
  _count: number | { _all?: number };
}

interface AdminStats {
  usersByRole: RoleCount[];
  activeUsers: number;
  totalCourses: number;
  totalEnrollments: number;
  messagesPerDay: Array<{ date: string; count: number }>;
  quizAttempts: number;
  responseTime: number;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'LEARNER' | 'MENTOR' | 'ADMIN' | string;
  isActive: boolean;
  lastSeenAt?: string | null;
  createdAt: string;
  _count?: { enrollments: number; messages: number };
}

interface AdminCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  published: boolean;
  createdAt: string;
  author?: { id: string; name: string };
  _count?: { enrollments: number };
}

type Tab = 'overview' | 'users' | 'courses';

const roleColor: Record<string, string> = {
  LEARNER: 'bg-primary',
  MENTOR: 'bg-[hsl(var(--teal))]',
  ADMIN: 'bg-amber-500',
};

const roleCount = (item: RoleCount): number =>
  typeof item._count === 'number' ? item._count : item._count?._all ?? 0;

export default function Admin() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<Tab>('overview');

  // Stats
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Users
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Courses
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);

  const loadStats = async (silent = false) => {
    if (!isAdmin) return;
    if (!silent) setStatsLoading(true);
    try {
      const res = await api.get('/admin/stats');
      setStats(res.data);
    } catch (error) {
      if (!silent) toast.error(getErrorMessage(error, 'Failed to load platform stats'));
    } finally {
      if (!silent) setStatsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || tab !== 'users') return;
    let cancelled = false;
    setUsersLoading(true);
    const timeout = setTimeout(() => {
      api
        .get('/admin/users', { params: userSearch.trim() ? { query: userSearch.trim() } : {} })
        .then((res) => {
          if (!cancelled) setUsers(res.data.users || []);
        })
        .catch((error) => {
          if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load users'));
        })
        .finally(() => {
          if (!cancelled) setUsersLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [isAdmin, tab, userSearch]);

  useEffect(() => {
    if (!isAdmin || tab !== 'courses') return;
    let cancelled = false;
    setCoursesLoading(true);
    const timeout = setTimeout(() => {
      api
        .get('/admin/courses', { params: courseSearch.trim() ? { q: courseSearch.trim() } : {} })
        .then((res) => {
          if (!cancelled) setCourses(res.data.courses || []);
        })
        .catch((error) => {
          if (!cancelled) toast.error(getErrorMessage(error, 'Failed to load courses'));
        })
        .finally(() => {
          if (!cancelled) setCoursesLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [isAdmin, tab, courseSearch]);

  const handleRoleChange = async (target: AdminUser, role: string) => {
    if (role === target.role) return;
    setBusyUserId(target.id);
    try {
      await api.patch(`/admin/users/${target.id}`, { role });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role } : u)));
      toast.success(`${target.name} is now ${role.toLowerCase()}.`);
      void loadStats(true);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update role'));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleStatusToggle = async (target: AdminUser) => {
    const next = !target.isActive;
    setBusyUserId(target.id);
    try {
      await api.patch(`/admin/users/${target.id}/status`, { isActive: next });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, isActive: next } : u)));
      toast.success(next ? `${target.name} reactivated.` : `${target.name} deactivated.`);
      void loadStats(true);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update user status'));
    } finally {
      setBusyUserId(null);
    }
  };

  const handlePublishToggle = async (course: AdminCourse) => {
    const next = !course.published;
    setBusyCourseId(course.id);
    try {
      await api.patch(`/admin/courses/${course.id}/publish`, { published: next });
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, published: next } : c)));
      toast.success(next ? 'Course published.' : 'Course moved to draft.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update course'));
    } finally {
      setBusyCourseId(null);
    }
  };

  const totalUsers = useMemo(
    () => (stats?.usersByRole || []).reduce((sum, item) => sum + roleCount(item), 0),
    [stats]
  );

  const maxMessages = useMemo(
    () => Math.max(1, ...(stats?.messagesPerDay || []).map((d) => d.count)),
    [stats]
  );

  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Administrator access required"
        description="The admin panel is only available to users with the ADMIN role. If you believe this is a mistake, contact an administrator."
        action={
          <Link to="/dashboard">
            <Button>Back to dashboard</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Admin Panel" description="Monitor platform activity and manage users and courses.">
        <Button variant="outline" size="sm" onClick={() => loadStats()} disabled={statsLoading}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${statsLoading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </PageHeader>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'overview', label: 'Overview', icon: BarChart3 },
            { key: 'users', label: 'Users', icon: Users },
            { key: 'courses', label: 'Courses', icon: BookOpen },
          ] as Array<{ key: Tab; label: string; icon: typeof BarChart3 }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
              tab === item.key
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === 'overview' && (
        <>
          {statsLoading ? (
            <LoadingState label="Loading platform statistics..." />
          ) : !stats ? (
            <EmptyState
              icon={BarChart3}
              title="Stats unavailable"
              description="We couldn't load platform statistics. Try refreshing."
              action={<Button onClick={() => loadStats()}>Retry</Button>}
            />
          ) : (
            <>
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  icon={Users}
                  label="Total users"
                  value={totalUsers}
                  hint={`${stats.activeUsers} active in the last 7 days`}
                  tone="blue"
                />
                <StatCard
                  icon={BookOpen}
                  label="Courses"
                  value={stats.totalCourses}
                  hint={`${stats.totalEnrollments} total enrollments`}
                  tone="purple"
                />
                <StatCard
                  icon={GraduationCap}
                  label="Quiz attempts"
                  value={stats.quizAttempts}
                  hint="All-time submissions"
                  tone="green"
                />
                <StatCard
                  icon={Timer}
                  label="Avg. mentor response"
                  value={stats.responseTime > 0 ? `${stats.responseTime}m` : '—'}
                  hint="From question asked to resolved"
                  tone="amber"
                />
              </section>

              <div className="grid gap-6 lg:grid-cols-3">
                {/* Messages chart */}
                <Card className="lg:col-span-2">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                        <MessageSquare className="h-5 w-5 text-primary" /> Messages per day
                      </h2>
                      <p className="text-sm text-muted-foreground">Chat activity across the last 14 days.</p>
                    </div>
                    <Badge tone="blue">{(stats.messagesPerDay || []).reduce((s, d) => s + d.count, 0)} total</Badge>
                  </div>
                  {stats.messagesPerDay.length === 0 ? (
                    <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground">
                      <MessageSquare className="h-7 w-7 opacity-50" />
                      No messages sent in the last 14 days.
                    </div>
                  ) : (
                    <div className="flex h-52 items-end gap-1.5 sm:gap-3">
                      {stats.messagesPerDay.map((day) => {
                        const height = Math.max(6, (day.count / maxMessages) * 100);
                        const label = new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        });
                        return (
                          <div key={day.date} className="flex flex-1 flex-col items-center gap-1.5">
                            <span className="text-[10px] font-medium text-muted-foreground sm:text-xs">
                              {day.count}
                            </span>
                            <div className="flex h-36 w-full items-end justify-center">
                              <div
                                className="w-full max-w-[38px] rounded-t-sm bg-primary transition-all duration-500"
                                style={{ height: `${height}%` }}
                                title={`${day.count} message${day.count === 1 ? '' : 's'} on ${label}`}
                              />
                            </div>
                            <span className="text-[9px] text-muted-foreground sm:text-[11px]">{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                {/* Role distribution */}
                <Card>
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                    <Activity className="h-5 w-5 text-primary" /> Users by role
                  </h2>
                  <p className="text-sm text-muted-foreground">Community composition.</p>
                  <div className="mt-5 space-y-4">
                    {stats.usersByRole.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No users yet.</p>
                    ) : (
                      stats.usersByRole.map((item) => {
                        const count = roleCount(item);
                        const percent = totalUsers > 0 ? Math.round((count / totalUsers) * 100) : 0;
                        return (
                          <div key={item.role}>
                            <div className="mb-1.5 flex items-center justify-between text-sm">
                              <span className="flex items-center gap-2 font-medium capitalize text-foreground">
                                <span className={`h-2.5 w-2.5 rounded-full ${roleColor[item.role] || 'bg-slate-400'}`} />
                                {item.role.toLowerCase()}
                              </span>
                              <span className="text-muted-foreground">
                                {count} <span className="text-xs">({percent}%)</span>
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-secondary">
                              <div
                                className={`h-full rounded-full ${roleColor[item.role] || 'bg-slate-400'}`}
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="mt-6 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-500" /> {stats.activeUsers} recently active
                    </p>
                    <p className="mt-1">Users seen within the last 7 days.</p>
                  </div>
                </Card>
              </div>
            </>
          )}
        </>
      )}

      {/* Users */}
      {tab === 'users' && (
        <>
          <Card className="p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name or email..."
                className="pl-9"
              />
            </div>
          </Card>

          {usersLoading ? (
            <LoadingState label="Loading users..." />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No users found"
              description={userSearch ? 'Try a different name or email.' : 'No registered users yet.'}
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 font-medium">User</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="hidden px-4 py-3 font-medium md:table-cell">Activity</th>
                      <th className="hidden px-4 py-3 font-medium lg:table-cell">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((target) => {
                      const isSelf = target.id === user?.id;
                      return (
                        <tr key={target.id} className="border-b last:border-0 hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                                {target.name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="flex items-center gap-1.5 truncate font-medium text-foreground">
                                  {target.name}
                                  {isSelf && <Badge tone="blue">You</Badge>}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">{target.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {isSelf ? (
                              <RoleBadge role={target.role} />
                            ) : (
                              <select
                                value={target.role}
                                onChange={(e) => handleRoleChange(target, e.target.value)}
                                disabled={busyUserId === target.id}
                                className="select-input h-8 w-32 text-xs"
                                aria-label={`Role for ${target.name}`}
                              >
                                <option value="LEARNER">Learner</option>
                                <option value="MENTOR">Mentor</option>
                                <option value="ADMIN">Admin</option>
                              </select>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Badge tone={target.isActive ? 'green' : 'red'}>
                                {target.isActive ? 'Active' : 'Inactive'}
                              </Badge>
                              {!isSelf && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  disabled={busyUserId === target.id}
                                  onClick={() => handleStatusToggle(target)}
                                >
                                  {target.isActive ? (
                                    <>
                                      <UserX className="mr-1 h-3 w-3" /> Deactivate
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="mr-1 h-3 w-3" /> Activate
                                    </>
                                  )}
                                </Button>
                              )}
                            </div>
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-muted-foreground md:table-cell">
                            <p>{target._count?.enrollments ?? 0} enrollments</p>
                            <p>{target._count?.messages ?? 0} messages</p>
                            <p>{target.lastSeenAt ? `Seen ${formatRelative(target.lastSeenAt)}` : 'Never signed in'}</p>
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">
                            {formatDate(target.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Courses */}
      {tab === 'courses' && (
        <>
          <Card className="p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Search courses by title or description..."
                className="pl-9"
              />
            </div>
          </Card>

          {coursesLoading ? (
            <LoadingState label="Loading courses..." />
          ) : courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No courses found"
              description={courseSearch ? 'Try a different search term.' : 'No courses have been created yet.'}
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Course</th>
                      <th className="hidden px-4 py-3 font-medium md:table-cell">Instructor</th>
                      <th className="hidden px-4 py-3 font-medium sm:table-cell">Enrollments</th>
                      <th className="px-4 py-3 font-medium">Visibility</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses.map((course) => (
                      <tr key={course.id} className="border-b last:border-0 hover:bg-muted/20">
                        <td className="max-w-xs px-4 py-3">
                          <p className="truncate font-medium text-foreground">{course.title}</p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {course.category} · {course.level}
                          </p>
                        </td>
                        <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">
                          {course.author?.name || '—'}
                        </td>
                        <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                          {course._count?.enrollments ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={course.published ? 'green' : 'amber'}>
                            {course.published ? 'Published' : 'Draft'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            <Link to={`/courses/${course.id}`}>
                              <Button size="sm" variant="ghost" className="h-8 px-2 text-xs">
                                View <ExternalLink className="ml-1 h-3 w-3" />
                              </Button>
                            </Link>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              disabled={busyCourseId === course.id}
                              onClick={() => handlePublishToggle(course)}
                            >
                              {course.published ? 'Unpublish' : 'Publish'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  HelpCircle,
  MessageSquare,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { Badge, Card, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { formatRelative } from '../lib/format';

interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  linkUrl?: string | null;
  readAt?: string | null;
  createdAt: string;
}

type Filter = 'all' | 'unread' | 'read';

const kindMeta: Record<string, { icon: LucideIcon; tone: string }> = {
  ENROLLMENT: { icon: BookOpen, tone: 'bg-primary/10 text-primary' },
  PROGRESS: { icon: CheckCheck, tone: 'bg-accent text-accent-foreground' },
  QUIZ: { icon: ClipboardList, tone: 'bg-primary/10 text-primary' },
  GOAL: { icon: Target, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200' },
  DEADLINE: { icon: CalendarClock, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200' },
  MESSAGE: { icon: MessageSquare, tone: 'bg-primary/10 text-primary' },
  MENTOR: { icon: HelpCircle, tone: 'bg-accent text-accent-foreground' },
  ACHIEVEMENT: { icon: Award, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200' },
  SYSTEM: { icon: Bell, tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
};

export default function Notifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [marking, setMarking] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.notifications || []);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load notifications'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const unread = useMemo(() => notifications.filter((n) => !n.readAt).length, [notifications]);

  const filtered = useMemo(
    () =>
      notifications.filter((n) => {
        if (filter === 'unread') return !n.readAt;
        if (filter === 'read') return !!n.readAt;
        return true;
      }),
    [notifications, filter]
  );

  const markAllRead = async (notify = true) => {
    if (unread === 0) return;
    setMarking(true);
    try {
      await api.post('/notifications/read');
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
      if (notify) toast.success('All notifications marked as read.');
    } catch (error) {
      if (notify) toast.error(getErrorMessage(error, 'Failed to mark notifications as read'));
    } finally {
      setMarking(false);
    }
  };

  const handleOpen = async (notification: Notification) => {
    if (!notification.readAt) {
      await markAllRead(false);
    }
    if (notification.linkUrl) {
      if (notification.linkUrl.startsWith('/')) navigate(notification.linkUrl);
      else window.open(notification.linkUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (loading) return <LoadingState label="Loading notifications..." />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}.` : "You're all caught up."}
      >
        <Button variant="outline" onClick={() => markAllRead()} disabled={unread === 0 || marking}>
          <CheckCheck className="mr-1.5 h-4 w-4" />
          {marking ? 'Marking...' : 'Mark all as read'}
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-full border bg-card p-1">
          {(
            [
              { key: 'all', label: `All (${notifications.length})` },
              { key: 'unread', label: `Unread (${unread})` },
              { key: 'read', label: `Read (${notifications.length - unread})` },
            ] as Array<{ key: Filter; label: string }>
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                filter === item.key
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {unread > 0 && (
          <Badge tone="red">
            <BellRing className="h-3 w-3" /> {unread} new
          </Badge>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'No unread notifications' : filter === 'read' ? 'Nothing read yet' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? "You're all caught up. We'll let you know when something new happens."
              : 'Updates about your courses, goals, quizzes and mentor replies will appear here.'
          }
          action={
            filter !== 'all' ? (
              <Button variant="outline" onClick={() => setFilter('all')}>
                View all notifications
              </Button>
            ) : (
              <Link to="/courses">
                <Button>Explore courses</Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((notification) => {
            const meta = kindMeta[notification.kind] || kindMeta.SYSTEM;
            const Icon = meta.icon;
            const isUnread = !notification.readAt;
            const clickable = !!notification.linkUrl;
            return (
              <Card
                key={notification.id}
                className={`flex items-start gap-3.5 p-4 transition ${
                  isUnread ? 'border-primary/30 bg-primary/[0.03]' : ''
                } ${clickable ? 'cursor-pointer hover:border-primary/50 hover:shadow-md' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => (clickable ? handleOpen(notification) : markAllRead(false))}
                  className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
                  disabled={!clickable && !isUnread}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm ${isUnread ? 'font-bold text-foreground' : 'font-semibold text-foreground/80'}`}>
                        {notification.title}
                      </span>
                      {isUnread && <span className="h-2 w-2 rounded-full bg-primary" />}
                      <Badge tone="gray">{notification.kind.toLowerCase()}</Badge>
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                      {notification.body}
                    </span>
                    <span className="mt-1.5 block text-xs text-muted-foreground/80">
                      {formatRelative(notification.createdAt)}
                    </span>
                  </span>
                  {clickable && <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground" />}
                </button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

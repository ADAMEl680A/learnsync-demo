import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  Target,
  StickyNote,
  MessageSquare,
  HelpCircle,
  Bell,
  UserCircle,
  ShieldCheck,
  BookMarked,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { Button } from './ui/button';
import { Avatar, AvatarFallback } from './ui/avatar';
import { cn } from '../lib/utils';
import { initials } from '../lib/format';
import api from '../lib/api';

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

const learnerNav: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/courses', label: 'Explore Courses', icon: BookOpen },
  { path: '/my-learning', label: 'My Learning', icon: GraduationCap },
  { path: '/goals', label: 'Goals', icon: Target },
  { path: '/notes', label: 'Notes', icon: StickyNote },
  { path: '/chat', label: 'Messages & Rooms', icon: MessageSquare },
  { path: '/mentor-qa', label: 'Mentor Q&A', icon: HelpCircle },
  { path: '/notifications', label: 'Notifications', icon: Bell },
  { path: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api
      .get('/notifications/unread/count')
      .then((res) => {
        if (!cancelled) setUnread(res.data.count ?? 0);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, location.pathname]);

  // Close the mobile drawer on navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const navItems: NavItem[] =
    user?.role === 'ADMIN'
      ? [...learnerNav, { path: '/admin', label: 'Admin Panel', icon: ShieldCheck }]
      : learnerNav;

  const currentLabel =
    navItems.find(
      (item) =>
        location.pathname === item.path ||
        (item.path !== '/dashboard' && location.pathname.startsWith(`${item.path}/`))
    )?.label || 'Learning Platform';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b px-5">
        <NavLink to={user?.role === 'ADMIN' ? '/admin' : '/dashboard'} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookMarked className="h-[18px] w-[18px]" />
          </div>
          <div className="leading-tight">
            <p className="font-display text-sm font-extrabold tracking-tight text-foreground">LearnSync</p>
            <p className="text-[11px] text-muted-foreground">University learning</p>
          </div>
        </NavLink>
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
          Your workspace
        </p>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 border-l-2 border-transparent px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-primary bg-primary/8 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className={cn('h-[18px] w-[18px]', isActive ? 'text-primary' : '')} />
                  <span className="flex-1">{item.label}</span>
                  {item.path === '/notifications' && unread > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t p-3">
        <div className="mb-2 flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
              {initials(user?.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
            <p className="truncate text-xs capitalize text-muted-foreground">
              {user?.role?.toLowerCase()}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start gap-2 text-muted-foreground hover:text-destructive"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] border-r bg-card lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r bg-card shadow-xl">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-[252px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-background px-4 lg:px-9">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            <span className="text-sm font-semibold text-foreground">{currentLabel}</span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle theme">
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => navigate('/notifications')}
              title="Notifications"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-background" />
              )}
            </Button>
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="ml-1 rounded-full ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              title="Profile"
            >
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {initials(user?.name)}
                </AvatarFallback>
              </Avatar>
            </button>
          </div>
        </header>

        <main className="page-enter flex-1 px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
          <div className="mx-auto w-full max-w-[1320px]">
            <Outlet />
          </div>
        </main>

        <footer className="border-t px-4 py-5 text-center text-xs text-muted-foreground lg:px-9">
          © 2026 LearnSync · Self-Directed Learning &amp; Synchronous Communication Platform
        </footer>
      </div>
    </div>
  );
}

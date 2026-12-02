import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Award, BookOpen, Compass, LogOut, Moon, Presentation, Sun, Target, UserRound } from 'lucide-react';
import { useAuth, useSession } from '../lib/auth';
import { useProfile } from '../api/queries';
import type { Role } from '../api/types';
import { Avatar, cx } from './ui';

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-ink" aria-label="Курсор — на главную">
      <img src="/favicon.svg" alt="" className="size-8 rounded-[9px] dark:ring-1 dark:ring-line" />
      <span className="font-display text-[17px] font-bold tracking-[-0.03em] lowercase">
        курсор<span className="animate-caret text-accent">_</span>
      </span>
    </Link>
  );
}

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('kursor-theme', dark ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button onClick={toggle} className="grid place-items-center size-9 rounded-xl text-muted hover:text-ink hover:bg-surface-2 transition" aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}>
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}

const NAV: Record<Role, { to: string; label: string; icon: typeof Compass }[]> = {
  STUDENT: [
    { to: '/courses', label: 'Каталог', icon: Compass },
    { to: '/learning', label: 'Обучение', icon: BookOpen },
    { to: '/skills', label: 'Навыки', icon: Target },
    { to: '/certificates', label: 'Сертификаты', icon: Award },
    { to: '/profile', label: 'Профиль', icon: UserRound },
  ],
  TEACHER: [
    { to: '/courses', label: 'Каталог', icon: Compass },
    { to: '/teaching', label: 'Мои курсы', icon: Presentation },
    { to: '/profile', label: 'Профиль', icon: UserRound },
  ],
  ADMIN: [{ to: '/courses', label: 'Каталог', icon: Compass }],
};

const ROLE_LABEL: Record<Role, string> = { STUDENT: 'Студент', TEACHER: 'Преподаватель', ADMIN: 'Администратор' };

export function useLogout() {
  const signOut = useAuth((s) => s.signOut);
  const qc = useQueryClient();
  const navigate = useNavigate();
  return () => {
    signOut();
    qc.clear();
    navigate('/login');
  };
}

export function AppShell() {
  const session = useSession()!;
  const profile = useProfile();
  const logout = useLogout();
  const name = profile.data?.data.fullName || session.email;
  const items = NAV[session.role];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[248px_1fr]">
      {/* Sidebar */}
      <aside className="hidden md:flex flex-col sticky top-0 h-screen border-r border-line bg-surface/60 px-4 py-5">
        <div className="px-2 mb-10">
          <Brand to="/courses" />
        </div>
        <nav className="flex flex-col gap-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 h-10 px-3 rounded-xl text-sm font-semibold transition',
                  isActive ? 'bg-ink text-bg shadow-card' : 'text-muted hover:text-ink hover:bg-surface-2',
                )
              }
            >
              <Icon className="size-[18px]" strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="flex items-center gap-3 p-2 rounded-2xl">
            <Avatar name={name} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate">{name}</div>
              <div className="text-xs text-muted">{ROLE_LABEL[session.role]}</div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1">
            <ThemeToggle />
            <button onClick={logout} className="flex-1 flex items-center gap-2 h-9 px-3 rounded-xl text-sm font-semibold text-muted hover:text-ink hover:bg-surface-2 transition">
              <LogOut className="size-4" /> Выйти
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 border-b border-line bg-bg/90 backdrop-blur">
        <Brand to="/courses" />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button onClick={logout} className="grid place-items-center size-9 rounded-xl text-muted hover:bg-surface-2" aria-label="Выйти">
            <LogOut className="size-[18px]" />
          </button>
        </div>
      </header>

      <main className="min-w-0 px-4 sm:px-8 lg:px-12 py-6 sm:py-10 pb-28 md:pb-12">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      {/* Mobile tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('relative flex flex-col items-center gap-1 pt-2.5 pb-3 text-xs font-semibold', isActive ? 'text-ink' : 'text-muted')}>
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-accent" aria-hidden />}
                <Icon className="size-5" />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Пускает только авторизованных (и, опционально, с нужной ролью) */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const session = useSession();
  const loc = useLocation();
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (roles && !roles.includes(session.role)) return <Navigate to="/courses" replace />;
  return <>{children}</>;
}

export function GuestOnly({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const loc = useLocation();
  if (session) {
    const next = new URLSearchParams(loc.search).get('next');
    // Стартовый экран по роли: ученик — «Обучение» (продолжить или «с чего начать»), преподаватель — свои курсы
    const home = session.role === 'STUDENT' ? '/learning' : session.role === 'TEACHER' ? '/teaching' : '/courses';
    return <Navigate to={next && next.startsWith('/') && !next.startsWith('//') ? next : home} replace />;
  }
  return <>{children}</>;
}


import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GraduationCap, Presentation } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage, statusOf } from '../api/http';
import { useAuth } from '../lib/auth';
import { Brand, ThemeToggle } from '../components/AppShell';
import { Button, Input, cx } from '../components/ui';

// Те же правила, что в RegisterRequest на бэке — чтобы ошибка ловилась до запроса
const NAME_RE = /^[а-яА-ЯёЁa-zA-Z\s-]+$/;
const PHONE_RE = /^(\+7|7|8)?[\s-]?\(?[489][0-9]{2}\)?[\s-]?[0-9]{3}[\s-]?[0-9]{2}[\s-]?[0-9]{2}$/;

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const [params] = useSearchParams();
  const signIn = useAuth((s) => s.signIn);
  const isRegister = mode === 'register';

  const [role, setRole] = useState<'ROLE_STUDENT' | 'ROLE_TEACHER'>(params.get('role') === 'teacher' ? 'ROLE_TEACHER' : 'ROLE_STUDENT');
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Введите корректный email';
    if (isRegister && form.password.length < 6) e.password = 'Минимум 6 символов';
    if (!isRegister && !form.password) e.password = 'Введите пароль';
    if (isRegister) {
      if (!form.fullName.trim()) e.fullName = 'Укажите имя';
      else if (!NAME_RE.test(form.fullName.trim())) e.fullName = 'Только буквы, пробелы и дефис';
      if (form.phone && !PHONE_RE.test(form.phone)) e.phone = 'Формат: +7 999 123-45-67';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      if (isRegister) {
        await api.auth.register({
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          phoneNumber: form.phone.trim() || undefined,
          role,
        });
      }
      const token = await api.auth.login({ email: form.email.trim(), password: form.password });
      // Редирект (с учётом ?next=) делает GuestOnly, как только появится сессия
      signIn(token);
    } catch (err) {
      // Неверный email на бэке сейчас даёт 500 (UsernameNotFoundException не обработан) — показываем общий текст
      const s = statusOf(err);
      if (!isRegister && (s === 401 || s === 500)) setServerError('Неверный email или пароль');
      else setServerError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 sm:px-10 py-6">
        <div className="flex items-center justify-between">
          <Brand />
          <ThemeToggle />
        </div>

        <div className="flex-1 flex items-center justify-center py-10">
          <form onSubmit={onSubmit} noValidate className="w-full max-w-sm animate-rise">
            <h1 className="text-[28px] font-bold">{isRegister ? 'Создайте аккаунт' : 'С возвращением'}</h1>
            <p className="mt-2 text-muted text-sm">
              {isRegister ? 'Уже есть аккаунт? ' : 'Ещё нет аккаунта? '}
              <Link to={isRegister ? '/login' : '/register'} className="font-semibold text-accent hover:underline">
                {isRegister ? 'Войти' : 'Зарегистрироваться'}
              </Link>
            </p>

            {isRegister && (
              <div className="mt-7 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Роль">
                {(
                  [
                    ['ROLE_STUDENT', 'Я студент', GraduationCap],
                    ['ROLE_TEACHER', 'Я преподаватель', Presentation],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={role === value}
                    onClick={() => setRole(value)}
                    className={cx(
                      'flex flex-col items-start gap-3 p-4 rounded-2xl border text-left transition',
                      role === value ? 'border-ink bg-surface shadow-card' : 'border-line text-muted hover:border-faint',
                    )}
                  >
                    <Icon className="size-5" />
                    <span className="text-sm font-bold">{label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-6 space-y-4">
              {isRegister && <Input label="Имя и фамилия" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} placeholder="Анна Смирнова" />}
              <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} placeholder="you@example.com" />
              {isRegister && (
                <Input label="Телефон" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} hint="Необязательно" placeholder="+7 999 123-45-67" />
              )}
              <Input
                label="Пароль"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={form.password}
                onChange={set('password')}
                error={errors.password}
                hint={isRegister ? 'Не меньше 6 символов' : undefined}
              />
            </div>

            {serverError && <div className="mt-5 rounded-xl bg-danger-soft text-danger text-sm font-medium px-4 py-3">{serverError}</div>}

            <Button type="submit" size="lg" loading={loading} className="mt-6 w-full">
              {isRegister ? 'Создать аккаунт' : 'Войти'}
            </Button>

            {import.meta.env.VITE_MOCK === 'true' && (
              <p className="mt-5 text-xs text-muted leading-relaxed">
                Демо-режим: <b>student@demo.ru</b> или <b>teacher@demo.ru</b>, пароль <b>demo123</b>.
              </p>
            )}
          </form>
        </div>
      </div>

      <div className="hidden lg:flex relative overflow-hidden m-3 rounded-[36px] bg-[#3b37e6] text-white p-12 flex-col justify-between" aria-hidden>
        <div className="absolute -right-28 -top-28 size-[460px] rounded-full border-[64px] border-white/10" />
        <div className="absolute -left-20 bottom-24 size-72 rounded-full bg-[#d7f24a]/25 blur-3xl" />
        <div className="relative text-xs font-bold uppercase tracking-[0.16em] text-white/80">
          {role === 'ROLE_TEACHER' && isRegister ? 'Для преподавателей' : 'Для студентов'}
        </div>
        <div className="relative">
          <h2 className="text-[44px] leading-[1.04] font-bold tracking-[-0.04em] max-w-md">
            {role === 'ROLE_TEACHER' && isRegister ? (
              <>Домашку проверят <span className="text-[#d7f24a]">тесты</span>, а не вы</>
            ) : (
              <>Пишите код — тесты <span className="text-[#d7f24a]">ответят</span> сразу</>
            )}
          </h2>
          <ol className="mt-10 grid grid-cols-2 gap-3 max-w-md">
            {(role === 'ROLE_TEACHER' && isRegister ? ['Создайте курс', 'Добавьте теорию', 'Соберите задачи', 'Проверка — сама'] : ['Выберите курс', 'Разберите тему', 'Решайте задачи', 'Получите сертификат']).map((t, i) => (
              <li key={t} className={cx('rounded-2xl px-4 py-3 border', i === 3 ? 'bg-[#d7f24a] text-[#121117] border-[#d7f24a]' : 'border-white/20 bg-white/5')}>
                <div className="font-mono text-[11px] opacity-70">0{i + 1}</div>
                <div className="mt-0.5 font-bold text-sm">{t}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

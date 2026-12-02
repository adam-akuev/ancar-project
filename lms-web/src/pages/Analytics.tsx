import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, BarChart3, ChevronDown, Code2, Lightbulb, Pencil, RotateCcw, Users } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { useCourse } from '../api/queries';
import type { StuckStudent, TaskStats } from '../api/types';
import { useSession } from '../lib/auth';
import { fmtDateTime, plural } from '../lib/format';
import { LANGUAGE_LABEL } from '../lib/runner';
import { Badge, ButtonLink, Card, EmptyState, ErrorState, PageHeader, Skeleton, cx } from '../components/ui';

/** Задача «сложная», если её решили меньше половины пробовавших (и пробовали хотя бы двое) */
const isHard = (t: TaskStats) => t.students >= 2 && t.solved / t.students < 0.5;
const rate = (t: TaskStats) => (t.students ? t.solved / t.students : 0);
/** «Задача: сумма двух» → «Сумма двух»: в аналитике и так понятно, что это задачи */
const shortTitle = (s: string) => {
  const t = s.replace(/^Задача:\s*/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function AnalyticsPage() {
  const id = Number(useParams().courseId);
  const session = useSession()!;
  const course = useCourse(id);
  const stats = useQuery({ queryKey: ['practice', 'stats', id], queryFn: () => api.practice.courseStats(id) });
  const [order, setOrder] = useState<'course' | 'hard'>('hard');

  const tasks = useMemo(() => {
    const list = [...(stats.data?.tasks ?? [])];
    // Сложные — сверху: меньше доля решивших, затем больше попыток; без попыток — в конце
    if (order === 'hard') list.sort((a, b) => Number(b.students > 0) - Number(a.students > 0) || rate(a) - rate(b) || b.avgAttempts - a.avgAttempts);
    return list;
  }, [stats.data, order]);

  if (course.isError) return <ErrorState text={errorMessage(course.error)} />;
  if (course.data && session.role !== 'ADMIN' && course.data.teacher?.id !== session.userId) return <Navigate to={`/courses/${id}`} replace />;

  const d = stats.data;
  const tried = d?.tasks.reduce((s, t) => s + t.students, 0) ?? 0;
  const solvedSum = d?.tasks.reduce((s, t) => s + t.solved, 0) ?? 0;
  const hardCount = d?.tasks.filter(isHard).length ?? 0;

  return (
    <>
      <Link to={`/courses/${id}/manage`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink mb-6">
        <ArrowLeft className="size-4" /> {course.data?.title ?? 'К курсу'}
      </Link>
      <PageHeader
        eyebrow="Аналитика"
        title="Как ученики решают задачи"
        subtitle="Где чаще ошибаются, сколько попыток и подсказок уходит на задачу и кому нужна помощь."
        actions={
          <ButtonLink to={`/courses/${id}/manage`} variant="secondary">
            <Pencil className="size-4" /> Редактировать задачи
          </ButtonLink>
        }
      />

      {stats.isError ? (
        <ErrorState text={errorMessage(stats.error)} onRetry={() => stats.refetch()} />
      ) : !d ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : d.tasks.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Code2 className="size-5" />}
            title="В курсе пока нет задач"
            text="Добавьте задачу с автопроверкой — здесь появится статистика решений."
            action={<ButtonLink to={`/courses/${id}/manage`}>Добавить задачу</ButtonLink>}
          />
        </Card>
      ) : (
        <div className="space-y-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile icon={<Users className="size-4" />} label="Учеников решали задачи" value={d.activeStudents} />
            <StatTile icon={<BarChart3 className="size-4" />} label="Доля решённых" value={tried ? `${Math.round((solvedSum / tried) * 100)}%` : '—'} hint={tried ? `${solvedSum} из ${tried} пар «ученик — задача»` : 'пока никто не пробовал'} />
            <StatTile icon={<RotateCcw className="size-4" />} label="Попыток всего" value={d.submissions} />
            <StatTile
              icon={<AlertTriangle className="size-4" />}
              label="Требуют внимания"
              value={d.stuck.length}
              hint={`${plural(d.stuck.length, 'ученик застрял', 'ученика застряли', 'учеников застряли')} · ${hardCount} ${plural(hardCount, 'сложная задача', 'сложные задачи', 'сложных задач')}`}
              alert={d.stuck.length > 0}
            />
          </div>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
              <div>
                <h2 className="text-lg font-extrabold">Задачи</h2>
                <p className="text-sm text-muted">Полоса — доля учеников, которые решили задачу, от тех, кто пробовал.</p>
              </div>
              <div role="radiogroup" aria-label="Порядок задач" className="inline-flex p-1 rounded-xl bg-surface-2 gap-1 text-sm font-semibold">
                {(
                  [
                    ['hard', 'Сначала сложные'],
                    ['course', 'Как в курсе'],
                  ] as const
                ).map(([v, label]) => (
                  <button key={v} role="radio" aria-checked={order === v} onClick={() => setOrder(v)} className={cx('h-8 px-3 rounded-lg transition', order === v ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="hidden lg:grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_90px_90px] gap-4 px-3 pb-2 text-[11px] font-bold uppercase tracking-wide text-faint border-b border-line">
              <span>Задача</span>
              <span>Решили</span>
              <span className="text-right">Попыток</span>
              <span className="text-right">Подсказок</span>
            </div>
            <ul className="divide-y divide-line">
              {tasks.map((t) => (
                <TaskRow key={t.lessonId} t={t} courseId={id} />
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">
              Попытки у решивших считаются до первого успеха. Подсказки — сколько ступеней ученик открыл, от 0 до 3.
            </p>
          </Card>

          <section>
            <h2 className="text-lg font-extrabold">Кто застрял</h2>
            <p className="text-sm text-muted mb-4">Ученики, которые сделали две попытки и больше, но задачу пока не решили. Посмотрите их последний код и решите, что объяснить ещё раз.</p>
            {d.stuck.length === 0 ? (
              <Card>
                <EmptyState icon={<Users className="size-5" />} title="Никто не застрял" text="Все, кто пробовал задачи, либо решили их, либо сделали только одну попытку." />
              </Card>
            ) : (
              <div className="space-y-3">
                {d.stuck.map((s) => (
                  <StuckCard key={`${s.studentId}-${s.lessonId}`} s={s} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function StatTile({ icon, label, value, hint, alert }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string; alert?: boolean }) {
  return (
    <Card className="p-5">
      <div className={cx('flex items-center gap-2 text-[13px] font-semibold', alert ? 'text-danger' : 'text-muted')}>
        {icon} {label}
      </div>
      <div className="mt-3 font-display text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums">{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

function TaskRow({ t, courseId }: { t: TaskStats; courseId: number }) {
  const pct = Math.round(rate(t) * 100);
  const hard = isHard(t);
  return (
    <li className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_90px_90px] gap-x-4 gap-y-2 items-center px-3 py-3.5">
      <div className="min-w-0">
        <Link to={`/courses/${courseId}/manage`} className="font-semibold hover:text-accent line-clamp-2">
          {shortTitle(t.title)}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {t.language && <Badge>{LANGUAGE_LABEL[t.language]}</Badge>}
          {hard && (
            <Badge tone="danger">
              <AlertTriangle className="size-3" /> Сложная
            </Badge>
          )}
        </div>
      </div>
      {t.students === 0 ? (
        <span className="text-sm text-faint lg:col-span-3">Ещё никто не пробовал</span>
      ) : (
        <>
          <div className="min-w-0" title={`Решили ${t.solved} из ${t.students} · ${t.submissions} ${plural(t.submissions, 'попытка', 'попытки', 'попыток')}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-bold tabular-nums">{pct}%</span>
              <span className="text-xs text-muted tabular-nums">
                {t.solved} из {t.students}
              </span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-surface-2 overflow-hidden" role="img" aria-label={`Решили ${pct}%`}>
              <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
          </div>
          <div className="flex lg:block justify-between text-sm lg:text-right">
            <span className="lg:hidden text-muted">Попыток</span>
            <span className={cx('font-bold tabular-nums', t.avgAttempts >= 3 && 'text-danger')}>{t.avgAttempts.toLocaleString('ru-RU')}</span>
          </div>
          <div className="flex lg:block justify-between text-sm lg:text-right">
            <span className="lg:hidden text-muted">Подсказок</span>
            <span className="font-bold tabular-nums">{t.avgHints.toLocaleString('ru-RU')}</span>
          </div>
        </>
      )}
    </li>
  );
}

function StuckCard({ s }: { s: StuckStudent }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col lg:flex-row lg:items-center gap-x-4 gap-y-2">
        <div className="min-w-0 lg:flex-1">
          <div className="font-bold">{s.name}</div>
          <div className="text-sm text-muted truncate">{shortTitle(s.lessonTitle)}</div>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-danger-soft text-danger">
            <RotateCcw className="size-3" /> {s.attempts} {plural(s.attempts, 'попытка', 'попытки', 'попыток')}
          </span>
          <span className="inline-flex items-center h-7 px-2.5 rounded-full bg-surface-2 tabular-nums">
            Лучший результат: {s.bestPassed} из {s.total}
          </span>
          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-surface-2">
            <Lightbulb className="size-3" /> {s.hintsUsed} из 3
          </span>
        </div>
        <span className="text-xs text-faint">{fmtDateTime(s.lastAt)}</span>
      </div>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
      >
        <ChevronDown className={cx('size-4 transition', open && 'rotate-180')} /> {open ? 'Скрыть код' : 'Последний код'}
      </button>
      {open && <pre className="mt-2 rounded-xl bg-surface-2 border border-line p-4 font-mono text-[13px] leading-relaxed overflow-x-auto whitespace-pre">{s.lastCode}</pre>}
    </Card>
  );
}

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, CalendarDays, CheckCircle2, Code2, Flame, RotateCcw, Target } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import type { CourseSkill, DayActivity, SkillProfile } from '../api/types';
import { plural } from '../lib/format';
import { LANGUAGE_LABEL } from '../lib/runner';
import { ButtonLink, Card, EmptyState, ErrorState, PageHeader, Skeleton, cx } from '../components/ui';

/** Профиль навыков ученика: что освоено, где трудно, как часто занимается. Данные — GET /api/practice/me/skills */
export function SkillsPage() {
  const q = useQuery({ queryKey: ['practice', 'skills'], queryFn: api.practice.skills });
  const d = q.data;

  return (
    <>
      <PageHeader eyebrow="Навыки" title="Мои навыки" subtitle="Что вы уже умеете, где было трудно и как часто вы занимаетесь." />
      {q.isError ? (
        <ErrorState text={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : !d ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : d.submissions === 0 && d.courses.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Target className="size-5" />}
            title="Здесь появятся ваши навыки"
            text="Запишитесь на курс и решите первую задачу — профиль начнёт заполняться."
            action={<ButtonLink to="/courses">Выбрать курс</ButtonLink>}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Tile icon={<CheckCircle2 className="size-4" />} label="Решено задач" value={d.solvedTasks} />
            <Tile icon={<Flame className="size-4" />} label="Серия" value={d.streakDays} hint={`${plural(d.streakDays, 'день', 'дня', 'дней')} подряд · лучшая ${d.bestStreak}`} />
            <Tile icon={<CalendarDays className="size-4" />} label="Дней с практикой" value={d.activeDays} />
            <Tile icon={<RotateCcw className="size-4" />} label="Попыток" value={d.submissions} />
          </div>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Activity className="size-4 text-accent" /> Активность за 12 недель
                </h2>
                <p className="text-sm text-muted">Каждая клетка — день. Чем насыщеннее цвет, тем больше попыток.</p>
              </div>
              <HeatLegend />
            </div>
            <Heatmap days={d.activity} />
          </Card>

          <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-extrabold">Освоение курсов</h2>
              <p className="text-sm text-muted mb-4">«Уверенно» — решено с 1–2 попытки без подсказок. «С трудом» — такие задачи вернутся в «Повторить сегодня».</p>
              <MasteryLegend />
              <ul className="mt-4 space-y-5">
                {d.courses.map((c) => (
                  <CourseRow key={c.courseId} c={c} />
                ))}
              </ul>
            </Card>
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Code2 className="size-4 text-accent" /> Языки
              </h2>
              <p className="text-sm text-muted mb-4">Решено задач из тех, что вы пробовали.</p>
              <Languages d={d} />
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function Tile({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-muted">
        {icon} {label}
      </div>
      <div className="mt-3 font-display text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums">{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

/* ---------- календарь активности ---------- */

const LEVELS = ['bg-surface-2', 'bg-accent/25', 'bg-accent/50', 'bg-accent/75', 'bg-accent'] as const;
const level = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);
const WEEKDAYS = ['Пн', '', 'Ср', '', 'Пт', '', ''];
const dayLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' });
const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'short' });

function Heatmap({ days }: { days: DayActivity[] }) {
  // Колонки — недели с понедельника; пустые клетки до первого дня
  const weeks = useMemo(() => {
    if (!days.length) return [];
    const first = new Date(days[0].date + 'T12:00');
    const pad = (first.getDay() + 6) % 7; // Пн = 0
    const cells: (DayActivity | null)[] = [...Array(pad).fill(null), ...days];
    const out: (DayActivity | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  }, [days]);

  return (
    <div className="overflow-x-auto pb-1">
      <div className="inline-flex gap-[3px]">
        <div className="grid grid-rows-[16px_repeat(7,14px)] gap-[3px] pr-1 text-[10px] text-faint">
          <span />
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="leading-[14px]">
              {w}
            </span>
          ))}
        </div>
        {weeks.map((week, wi) => {
          const firstReal = week.find(Boolean);
          const showMonth = firstReal && (wi === 0 || new Date(firstReal.date + 'T12:00').getDate() <= 7);
          return (
            <div key={wi} className="grid grid-rows-[16px_repeat(7,14px)] gap-[3px]">
              <span className="text-[10px] text-faint whitespace-nowrap leading-4">{showMonth ? monthLabel.format(new Date(firstReal!.date + 'T12:00')) : ''}</span>
              {Array.from({ length: 7 }, (_, di) => {
                const day = week[di];
                if (!day) return <span key={di} />;
                const text = `${dayLabel.format(new Date(day.date + 'T12:00'))}: ${day.submissions ? `${day.submissions} ${plural(day.submissions, 'попытка', 'попытки', 'попыток')}, решено ${day.solved}` : 'без практики'}`;
                return <span key={di} title={text} aria-label={text} className={cx('size-[14px] rounded-[3px]', LEVELS[level(day.submissions)])} />;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HeatLegend() {
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted" aria-hidden>
      меньше
      {LEVELS.map((c) => (
        <span key={c} className={cx('size-3 rounded-[3px]', c)} />
      ))}
      больше
    </div>
  );
}

/* ---------- освоение курсов ---------- */

const SEGMENTS = [
  { key: 'confident', label: 'Уверенно', cls: 'bg-success' },
  { key: 'struggled', label: 'С трудом', cls: 'bg-highlight' },
  { key: 'unsolved', label: 'Не решено', cls: 'bg-danger' },
  { key: 'rest', label: 'Не начато', cls: 'bg-surface-2' },
] as const;

function MasteryLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {SEGMENTS.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className={cx('size-2.5 rounded-sm', s.cls, s.key === 'rest' && 'border border-line')} /> {s.label}
        </span>
      ))}
    </div>
  );
}

function CourseRow({ c }: { c: CourseSkill }) {
  const rest = Math.max(0, c.tasks - c.confident - c.struggled - c.unsolved);
  const values = { confident: c.confident, struggled: c.struggled, unsolved: c.unsolved, rest };
  const solved = c.confident + c.struggled;
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <span className="font-bold truncate">{c.title}</span>
        <span className="text-sm text-muted tabular-nums shrink-0">{c.tasks ? `${solved} из ${c.tasks}` : 'без задач'}</span>
      </div>
      {c.tasks > 0 ? (
        <>
          <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`Уверенно ${c.confident}, с трудом ${c.struggled}, не решено ${c.unsolved}, не начато ${rest}`}>
            {SEGMENTS.map((s) => (values[s.key] > 0 ? <span key={s.key} className={cx('h-full first:rounded-l-full last:rounded-r-full', s.cls)} style={{ flexGrow: values[s.key] }} title={`${s.label}: ${values[s.key]}`} /> : null))}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {[c.confident && `уверенно ${c.confident}`, c.struggled && `с трудом ${c.struggled}`, c.unsolved && `не решено ${c.unsolved}`, rest && `не начато ${rest}`].filter(Boolean).join(' · ')}
          </div>
        </>
      ) : (
        <div className="text-xs text-faint">В курсе только теория</div>
      )}
    </li>
  );
}

function Languages({ d }: { d: SkillProfile }) {
  if (!d.languages.length) return <p className="text-sm text-faint">Решите первую задачу — здесь появятся языки.</p>;
  return (
    <ul className="space-y-4">
      {d.languages.map((l) => (
        <li key={l.language}>
          <div className="flex items-baseline justify-between text-sm mb-1.5">
            <span className="font-bold">{LANGUAGE_LABEL[l.language] ?? l.language}</span>
            <span className="text-muted tabular-nums">
              {l.solved} из {l.attempted}
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
            <div className="h-full rounded-full bg-accent" style={{ width: `${l.attempted ? Math.max(4, (l.solved / l.attempted) * 100) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

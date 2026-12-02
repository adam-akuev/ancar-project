import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Code2, Compass, Plus, Presentation, RotateCcw } from 'lucide-react';
import { plural } from '../lib/format';
import { LANGUAGE_LABEL } from '../lib/runner';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { useCourseSearch, useMyCourses } from '../api/queries';
import { useSession } from '../lib/auth';
import { CourseCard, Cover } from '../components/course';
import { CourseFormModal } from '../components/CourseForm';
import { Button, ButtonLink, Card, EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, cx } from '../components/ui';

export function MyLearningPage() {
  const my = useMyCourses();
  const list = my.data ?? [];
  const inProgress = list.filter((c) => (c.progressPercentage ?? 0) < 100);
  const done = list.filter((c) => (c.progressPercentage ?? 0) >= 100);
  const current = [...inProgress].sort((a, b) => (b.progressPercentage ?? 0) - (a.progressPercentage ?? 0))[0];

  return (
    <>
      <PageHeader
        eyebrow="Обучение"
        title="Моё обучение"
        subtitle={list.length ? 'Продолжайте с того места, где остановились: код и прогресс сохраняются сами.' : 'Три шага до первой решённой задачи.'}
      />

      {my.isError ? (
        <ErrorState text={errorMessage(my.error)} onRetry={() => my.refetch()} />
      ) : my.isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : list.length === 0 ? (
        <StartHere />
      ) : (
        <div className="space-y-12">
          <ReviewToday />
          {current && (
            <Card className="overflow-hidden grid sm:grid-cols-[220px_1fr]">
              <Cover course={current} className="h-36 sm:h-full" />
              <div className="p-6 sm:p-8">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent mb-2">Продолжить</div>
                <h2 className="text-xl font-bold">{current.title}</h2>
                <div className="mt-5 flex items-center gap-4">
                  <ProgressBar value={current.progressPercentage ?? 0} className="flex-1" />
                  <span className="text-sm font-bold tabular-nums">{current.progressPercentage ?? 0}%</span>
                </div>
                <ButtonLink to={`/courses/${current.id}/learn`} variant="accent" className="mt-6">
                  Продолжить обучение <ArrowRight className="size-4" />
                </ButtonLink>
              </div>
            </Card>
          )}

          {inProgress.length > 0 && (
            <section>
              <h2 className="text-lg font-extrabold mb-4">В процессе · {inProgress.length}</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {inProgress.map((c) => <CourseCard key={c.id} course={c} showProgress />)}
              </div>
            </section>
          )}
          {done.length > 0 && (
            <section>
              <h2 className="text-lg font-extrabold mb-4">Завершённые · {done.length}</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {done.map((c) => <CourseCard key={c.id} course={c} showProgress />)}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

const shortTitle = (s: string) => {
  const t = s.replace(/^Задача:\s*/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** «сегодня», «завтра», «через 3 дня» — для ближайших повторов */
function whenLabel(iso: string) {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date(iso)) - startOf(new Date())) / 86400_000);
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'завтра';
  return `через ${days} ${plural(days, 'день', 'дня', 'дней')}`;
}

/** Интервальное повторение: задачи, которые дались с трудом, возвращаются через 1, 3 и 7 дней */
function ReviewToday() {
  const q = useQuery({ queryKey: ['practice', 'review'], queryFn: api.practice.review });
  const d = q.data;
  if (!d || (!d.due.length && !d.upcoming.length)) return null;
  return (
    <Card className="p-5 sm:p-7 border-accent/40">
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid place-items-center size-11 rounded-2xl bg-highlight text-on-highlight shrink-0">
          <RotateCcw className="size-5" />
        </span>
        <div className="flex-1 min-w-56">
          <h2 className="text-xl font-extrabold flex items-center gap-2.5">
            Повторить сегодня
            {d.due.length > 0 && <span className="h-6 min-w-6 px-2 inline-flex items-center justify-center rounded-full bg-accent text-on-accent text-xs font-bold tabular-nums">{d.due.length}</span>}
          </h2>
          <p className="mt-1 text-sm text-muted">Задачи, которые дались с трудом, возвращаются через 1, 3 и 7 дней — так решение запоминается надолго. Решайте с чистого листа.</p>
        </div>
      </div>

      {d.due.length > 0 ? (
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {d.due.map((r) => (
            <li key={r.lessonId} className="flex items-center gap-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="font-bold truncate">{shortTitle(r.lessonTitle)}</div>
                <div className="text-[13px] font-semibold text-accent">{r.reason}</div>
                <div className="text-xs text-muted truncate">
                  {r.courseTitle}
                  {r.language && <> · {LANGUAGE_LABEL[r.language]}</>}
                </div>
              </div>
              <ButtonLink to={`/courses/${r.courseId}/learn/${r.lessonId}?review=1`} variant="accent" size="sm">
                Решить заново <ArrowRight className="size-3.5" />
              </ButtonLink>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-sm font-semibold">На сегодня всё повторено. Отличная работа!</p>
      )}

      {d.upcoming.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          Дальше:{' '}
          {d.upcoming.map((r, i) => (
            <span key={r.lessonId}>
              {i > 0 && ', '}
              <span className="text-ink font-semibold">{shortTitle(r.lessonTitle)}</span> — {whenLabel(r.dueAt)}
            </span>
          ))}
        </p>
      )}
    </Card>
  );
}

const START_STEPS = [
  { icon: Compass, title: 'Выберите курс', text: 'Python, Java или JavaScript — с нуля или подготовка к собеседованию.' },
  { icon: BookOpen, title: 'Разберите тему', text: 'Короткая теория с примерами кода перед каждой серией задач.' },
  { icon: Code2, title: 'Решите задачу', text: 'Пишите код в браузере — тесты ответят сразу. Застряли — откройте подсказку.' },
];

/** Первый экран нового ученика: как тут всё устроено + курсы, с которых можно начать */
function StartHere() {
  const courses = useCourseSearch({ page: 0, size: 3 });
  return (
    <div className="space-y-10">
      <ol className="grid lg:grid-cols-3 gap-4">
        {START_STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title}>
            <Card className={cx('h-full p-6', i === 0 && 'border-accent ring-4 ring-accent/10')}>
              <div className="flex items-center gap-3">
                <span className={cx('grid place-items-center size-10 rounded-xl', i === 0 ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted')}>
                  <Icon className="size-5" />
                </span>
                <span className="font-mono text-xs text-faint">шаг {i + 1}</span>
              </div>
              <h2 className="mt-5 font-bold text-lg">{title}</h2>
              <p className="mt-1.5 text-sm text-muted leading-relaxed">{text}</p>
            </Card>
          </li>
        ))}
      </ol>

      <section>
        <div className="flex items-end justify-between gap-4 mb-4">
          <h2 className="text-lg font-extrabold">С чего начать</h2>
          <ButtonLink to="/courses" variant="ghost" size="sm">
            Весь каталог <ArrowRight className="size-3.5" />
          </ButtonLink>
        </div>
        {courses.isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
          </div>
        ) : courses.data?.content.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.data.content.map((c) => <CourseCard key={c.id} course={c} />)}
          </div>
        ) : (
          <Card>
            <EmptyState icon={<BookOpen className="size-5" />} title="Курсов пока нет" text="Скоро преподаватели опубликуют первые курсы." />
          </Card>
        )}
      </section>
    </div>
  );
}

export function TeachingPage() {
  const session = useSession()!;
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  // На бэке нет эндпоинта «курсы преподавателя» — берём большую страницу каталога и фильтруем
  const q = useQuery({
    queryKey: ['courses', 'teaching', session.userId],
    queryFn: async () => (await api.courses.search({ page: 0, size: 200 })).content.filter((c) => c.teacher?.id === session.userId),
  });

  return (
    <>
      <PageHeader
        eyebrow="Преподавание"
        title="Мои курсы"
        subtitle="Курсы, которые вы ведёте: теория, задачи с автопроверкой и итоговый тест."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Новый курс</Button>}
      />
      {q.isError ? (
        <ErrorState text={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
      ) : !q.data?.length ? (
        <Card>
          <EmptyState
            icon={<Presentation className="size-5" />}
            title="У вас пока нет курсов"
            text="Создайте курс, добавьте теорию и задачи: тесты будут проверять решения учеников за вас."
            action={<Button onClick={() => setCreating(true)}>Создать курс</Button>}
          />
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {q.data.map((c) => <CourseCard key={c.id} course={c} />)}
        </div>
      )}
      <CourseFormModal open={creating} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/courses/${c.id}/manage`)} />
    </>
  );
}

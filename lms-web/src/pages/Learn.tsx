import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Award, Check, Bot, ChevronDown, Code2, ListOrdered, RotateCcw } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { qk, useCourse, useIsEnrolled, useLessons, useProgress } from '../api/queries';
import { useSession } from '../lib/auth';
import { markCompleted, readCompleted } from '../lib/completed';
import { Markdown } from '../components/course';
import { BugHuntPanel, PracticePanel } from '../components/LazyPracticePanel';
import { getRunner } from '../lib/runner';
import { Button, ButtonLink, Card, EmptyState, ErrorState, ProgressBar, Spinner, cx, toast } from '../components/ui';

export function LearnPage() {
  const { courseId, lessonId } = useParams();
  // ?review=1 — пришли из «Повторить сегодня»: задача открывается со стартовым кодом
  const isReview = useSearchParams()[0].get('review') === '1';
  const id = Number(courseId);
  const session = useSession()!;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isStudent = session.role === 'STUDENT';

  const course = useCourse(id);
  const { enrolled, isLoading: enrollLoading } = useIsEnrolled(id);
  const lessons = useLessons(id, !isStudent || enrolled);
  const progress = useProgress(id, isStudent && enrolled);
  const [localDone, setLocalDone] = useState(() => readCompleted(session.userId, id));
  const [tocOpen, setTocOpen] = useState(false);
  const [solvedNow, setSolvedNow] = useState<Set<number>>(() => new Set());
  // Режим задачи: решить самому или «Найди ошибку у ИИ» (если у задачи есть buggyCode)
  const [mode, setMode] = useState<'solve' | 'bug'>('solve');
  useEffect(() => setMode('solve'), [lessonId]);

  const list = useMemo(() => lessons.data ?? [], [lessons.data]);
  const pct = progress.data?.progressPercent ?? 0;

  // Пройденные = сервер ∪ локальный кеш; при 100% — все.
  // Пока бэк не отдаёт completedLessonIds, считаем пройденными все уроки до lastCompletedLessonId включительно.
  const done = useMemo(() => {
    const s = new Set<number>(localDone);
    const ids = progress.data?.completedLessonIds;
    if (ids) ids.forEach((x) => s.add(x));
    else {
      const lastIdx = list.findIndex((l) => l.id === progress.data?.lastCompletedLessonId);
      list.slice(0, lastIdx + 1).forEach((l) => s.add(l.id));
    }
    if (pct >= 100) list.forEach((l) => s.add(l.id));
    return s;
  }, [localDone, progress.data, pct, list]);

  const currentIdx = lessonId ? list.findIndex((l) => l.id === Number(lessonId)) : -1;
  const current = currentIdx >= 0 ? list[currentIdx] : undefined;
  const next = list[currentIdx + 1];
  const prev = list[currentIdx - 1];

  // Без lessonId — открываем первый непройденный
  useEffect(() => {
    if (lessonId || !list.length || (isStudent && !progress.data)) return;
    const last = progress.data?.lastCompletedLessonId;
    const firstOpen = list.find((l) => !done.has(l.id)) ?? (last ? list.find((l) => l.id === last) : undefined) ?? list[0];
    navigate(`/courses/${id}/learn/${firstOpen.id}`, { replace: true });
  }, [lessonId, list, done, progress.data, id, navigate, isStudent]);

  // Pyodide грузится несколько секунд — начинаем сразу, как только в курсе есть задачи
  useEffect(() => {
    new Set(list.filter((l) => l.type === 'PRACTICE').map((l) => l.language ?? 'python')).forEach((lang) => getRunner(lang));
  }, [list]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setTocOpen(false);
  }, [lessonId]);

  const complete = useMutation({
    mutationFn: (lid: number) => api.progress.complete(lid),
    onSuccess: (newPct, lid) => {
      markCompleted(session.userId, id, lid);
      setLocalDone(readCompleted(session.userId, id));
      qc.setQueryData(qk.progress(id), (old: typeof progress.data) => (old ? { ...old, progressPercent: newPct, lastCompletedLessonId: lid } : old));
      qc.invalidateQueries({ queryKey: qk.myCourses });
      qc.invalidateQueries({ queryKey: qk.course(id) });
      if (newPct >= 100) toast.success('Все уроки пройдены — можно сдавать итоговый тест!');
      if (next) navigate(`/courses/${id}/learn/${next.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isStudent && !enrollLoading && !enrolled) return <Navigate to={`/courses/${id}`} replace />;
  if (lessons.isError) return <ErrorState text={errorMessage(lessons.error)} onRetry={() => lessons.refetch()} />;
  if (!lessons.data || !course.data) return <Spinner />;
  if (!list.length)
    return (
      <EmptyState
        icon={<ListOrdered className="size-5" />}
        title="В курсе пока нет уроков"
        action={<ButtonLink to={`/courses/${id}`} variant="secondary">К курсу</ButtonLink>}
      />
    );
  if (!current) return lessonId ? <Navigate to={`/courses/${id}/learn`} replace /> : <Spinner />;

  const isDone = done.has(current.id);
  const isPractice = current.type === 'PRACTICE';
  const canComplete = !isPractice || solvedNow.has(current.id);

  const toc = (
    <nav className="space-y-0.5">
      {list.map((l, i) => {
        const active = l.id === current.id;
        const ok = done.has(l.id);
        return (
          <Link
            key={l.id}
            to={`/courses/${id}/learn/${l.id}`}
            aria-current={active ? 'page' : undefined}
            className={cx('flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition', active ? 'bg-ink text-bg font-bold' : 'hover:bg-surface-2 font-semibold text-muted')}
          >
            <span
              className={cx(
                'grid place-items-center size-6 rounded-full text-[11px] font-bold shrink-0 tabular-nums',
                ok ? 'bg-success text-on-success' : active ? 'bg-bg/20 text-bg' : 'bg-surface-2 text-muted',
              )}
            >
              {ok ? <Check className="size-3.5" strokeWidth={3} /> : l.type === 'PRACTICE' ? <Code2 className="size-3.5" /> : i + 1}
            </span>
            <span className="truncate">{l.title}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-8 items-start">
      <aside className="lg:sticky lg:top-8 space-y-4">
        <Link to={`/courses/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> К курсу
        </Link>
        <Card className="p-4">
          <div className="px-1 mb-3">
            <div className="text-sm font-extrabold leading-snug line-clamp-2">{course.data.title}</div>
            {isStudent && (
              <div className="mt-3 flex items-center gap-3">
                <ProgressBar value={pct} className="flex-1" />
                <span className="text-xs font-bold tabular-nums">{pct}%</span>
              </div>
            )}
          </div>
          <button onClick={() => setTocOpen((o) => !o)} aria-expanded={tocOpen} aria-controls="lesson-toc" className="lg:hidden w-full flex items-center justify-between px-3 h-10 rounded-xl bg-surface-2 text-sm font-semibold">
            Урок {currentIdx + 1} из {list.length}
            <ChevronDown className={cx('size-4 transition', tocOpen && 'rotate-180')} />
          </button>
          <div id="lesson-toc" className={cx('lg:block mt-2 lg:mt-0', tocOpen ? 'block' : 'hidden')}>{toc}</div>
          {isStudent && pct >= 100 && (
            <ButtonLink to={`/courses/${id}/quiz`} variant="accent" className="w-full mt-4">
              <Award className="size-4" /> Итоговый тест
            </ButtonLink>
          )}
        </Card>
      </aside>

      <article key={current.id} className="min-w-0 animate-rise">
        <div className="inline-flex items-center gap-2 h-7 px-3 rounded-full bg-accent-soft text-accent text-xs font-bold mb-4 tabular-nums">
          {isPractice ? 'Задача' : 'Урок'} {currentIdx + 1} из {list.length}
        </div>
        <h1 className="text-[26px] sm:text-[38px] leading-[1.08] mb-8">{current.title}</h1>
        {isPractice ? (
          <div className="space-y-4">
            {isReview && (
              <div className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-sm">
                <RotateCcw className="size-5 text-accent shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Повторение</div>
                  <div className="text-muted">Решите задачу заново с чистого листа — прошлое решение скрыто. Так навык закрепляется, а не просто вспоминается.</div>
                </div>
              </div>
            )}
            <Card className="p-5 sm:p-7">
              <Markdown>{current.content}</Markdown>
            </Card>
            {current.buggyCode && !isReview && (
              <div role="tablist" aria-label="Режим задачи" className="flex p-1 rounded-2xl bg-surface-2 gap-1">
                {(
                  [
                    ['solve', 'Решить самому', <Code2 key="s" className="size-4" />],
                    ['bug', 'Найди ошибку у ИИ', <Bot key="b" className="size-4" />],
                  ] as const
                ).map(([m, label, icon]) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => setMode(m)}
                    className={cx('flex-1 min-w-0 inline-flex items-center justify-center gap-2 h-10 px-2 rounded-xl text-[13px] sm:text-sm font-bold transition', mode === m ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}
                  >
                    {icon} <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            )}
            {mode === 'bug' && current.buggyCode && !isReview ? (
              <BugHuntPanel key={current.id} lesson={current} userId={session.userId} onSolved={() => setSolvedNow((s) => new Set(s).add(current.id))} />
            ) : (
              <PracticePanel key={`${current.id}-${isReview}`} lesson={current} userId={session.userId} fresh={isReview} onSolved={() => setSolvedNow((s) => new Set(s).add(current.id))} />
            )}
          </div>
        ) : (
          <Card className="p-6 sm:p-10">
            <Markdown className="sm:prose-lg">{current.content}</Markdown>
          </Card>
        )}

        <div className="mt-6 flex flex-col-reverse sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="min-w-0">
            {prev && (
              <ButtonLink to={`/courses/${id}/learn/${prev.id}`} variant="ghost" className="max-w-full" title={prev.title}>
                <ArrowLeft className="size-4 shrink-0" /> <span className="truncate">{prev.title}</span>
              </ButtonLink>
            )}
          </div>
          {isStudent ? (
            isDone ? (
              next ? (
                <ButtonLink to={`/courses/${id}/learn/${next.id}`} size="lg">
                  Следующий урок <ArrowRight className="size-4" />
                </ButtonLink>
              ) : pct >= 100 ? (
                <ButtonLink to={`/courses/${id}/quiz`} variant="accent" size="lg">
                  <Award className="size-4" /> К итоговому тесту
                </ButtonLink>
              ) : (
                <span className="text-sm text-muted">Остались непройденные уроки — проверьте список слева.</span>
              )
            ) : (
              <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                <Button size="lg" loading={complete.isPending} disabled={!canComplete} onClick={() => complete.mutate(current.id)} icon={<Check className="size-4" />}>
                  {isPractice ? (next ? 'Задача решена, дальше' : 'Завершить курс') : next ? 'Пройдено, дальше' : 'Завершить урок'}
                </Button>
                {!canComplete && <span className="text-xs text-muted">Станет доступно, когда пройдут все тесты</span>}
              </div>
            )
          ) : (
            next && (
              <ButtonLink to={`/courses/${id}/learn/${next.id}`} size="lg">
                Следующий <ArrowRight className="size-4" />
              </ButtonLink>
            )
          )}
        </div>
      </article>
    </div>
  );
}

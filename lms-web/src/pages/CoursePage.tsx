import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Award, BarChart3, CheckCircle2, ClipboardList, Lock, MessageSquare, Pencil, Settings2, Trash2 } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage, statusOf } from '../api/http';
import { qk, useCourse, useIsEnrolled, useLessons, useProgress } from '../api/queries';
import { useSession } from '../lib/auth';
import { fmtDate, fmtPrice, lessonsWord } from '../lib/format';
import { Cover, Markdown } from '../components/course';
import { CourseFormModal } from '../components/CourseForm';
import { Avatar, Badge, Button, confirmDialog, ButtonLink, Card, EmptyState, ErrorState, ProgressBar, Skeleton, Spinner, Stars, Textarea, toast } from '../components/ui';

export function CoursePage() {
  const id = Number(useParams().courseId);
  const session = useSession()!;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const course = useCourse(id);
  const { enrolled, isLoading: enrollLoading } = useIsEnrolled(id);
  const [editing, setEditing] = useState(false);

  const isStudent = session.role === 'STUDENT';
  const isOwner = session.role === 'ADMIN' || (session.role === 'TEACHER' && course.data?.teacher?.id === session.userId);
  const canSeeLessons = !isStudent || enrolled;
  const lessons = useLessons(id, !!course.data && canSeeLessons);
  const progress = useProgress(id, isStudent && enrolled);

  const enroll = useMutation({
    mutationFn: () => api.enrollments.enroll(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.myCourses });
      toast.success('Вы записаны на курс!');
      navigate(`/courses/${id}/learn`);
    },
    onError: (e) => {
      if (statusOf(e) === 409) {
        qc.invalidateQueries({ queryKey: qk.myCourses });
        toast.info('Вы уже записаны на этот курс');
      } else toast.error(errorMessage(e));
    },
  });

  const remove = useMutation({
    mutationFn: () => api.courses.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      toast.success('Курс удалён');
      navigate('/courses');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (course.isError) return <ErrorState text={errorMessage(course.error, 'Курс не найден')} onRetry={() => course.refetch()} />;
  if (!course.data) return <Spinner />;
  const c = course.data;
  const pct = progress.data?.progressPercent ?? c.progressPercentage ?? 0;

  const panel = (
          <Card className="p-6">
            <div className="font-display text-[30px] font-bold tracking-[-0.03em]">{fmtPrice(c.price)}</div>

            {isStudent && (enrollLoading ? (
              <Skeleton className="h-12 mt-5" />
            ) : enrolled ? (
              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex justify-between text-sm font-semibold mb-2">
                    <span className="text-muted">Ваш прогресс</span>
                    <span>{pct}%</span>
                  </div>
                  <ProgressBar value={pct} />
                </div>
                <ButtonLink to={`/courses/${id}/learn`} size="lg" className="w-full">
                  {pct > 0 ? 'Продолжить' : 'Начать обучение'} <ArrowRight className="size-4" />
                </ButtonLink>
                {pct >= 100 ? (
                  <ButtonLink to={`/courses/${id}/quiz`} variant="accent" size="lg" className="w-full">
                    <Award className="size-4" /> Итоговый тест
                  </ButtonLink>
                ) : (
                  <p className="text-xs text-muted leading-relaxed">Итоговый тест откроется, когда вы пройдёте все уроки. После успешной сдачи — сертификат.</p>
                )}
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <Button size="lg" className="w-full" loading={enroll.isPending} onClick={() => enroll.mutate()}>
                  Записаться на курс
                </Button>
                <ul className="text-sm text-muted space-y-2 pt-2">
                  {['Доступ ко всем урокам', 'Отслеживание прогресса', 'Итоговый тест и сертификат'].map((t) => (
                    <li key={t} className="flex gap-2"><CheckCircle2 className="size-4 text-success shrink-0 mt-0.5" /> {t}</li>
                  ))}
                </ul>
              </div>
            ))}

            {isOwner && (
              <div className="mt-5 space-y-2">
                <ButtonLink to={`/courses/${id}/manage`} size="lg" className="w-full">
                  <Settings2 className="size-4" /> Уроки курса
                </ButtonLink>
                <ButtonLink to={`/courses/${id}/analytics`} variant="accent" className="w-full">
                  <BarChart3 className="size-4" /> Аналитика решений
                </ButtonLink>
                <ButtonLink to={`/courses/${id}/quiz/edit`} variant="secondary" className="w-full">
                  <ClipboardList className="size-4" /> Итоговый тест
                </ButtonLink>
                <Button variant="secondary" className="w-full" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
                  Описание и цена
                </Button>
                {session.role === 'ADMIN' && (
                  <Button variant="danger" className="w-full" icon={<Trash2 className="size-4" />} loading={remove.isPending} onClick={async () => (await confirmDialog({ title: 'Удалить курс?', text: 'Курс, уроки, тест и отзывы удалятся безвозвратно.', confirmLabel: 'Удалить курс', danger: true })) && remove.mutate()}>
                    Удалить курс
                  </Button>
                )}
              </div>
            )}

            {session.role === 'TEACHER' && !isOwner && <p className="mt-4 text-sm text-muted">Этот курс ведёт другой преподаватель.</p>}
          </Card>
  );

  return (
    <div className="animate-rise">
      <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink mb-6">
        <ArrowLeft className="size-4" /> Каталог
      </Link>

      <div className="grid lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div className="min-w-0 space-y-8">
          <Card className="overflow-hidden">
            <Cover course={c} className="h-40 sm:h-52" />
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap gap-2 mb-3">
                {c.category && <Badge>{c.category.name}</Badge>}
                {lessons.data && <Badge>{lessonsWord(lessons.data.length)}</Badge>}
              </div>
              <h1 className="text-[26px] sm:text-[34px] leading-tight font-bold">{c.title}</h1>
              {c.teacher && (
                <div className="mt-5 flex items-center gap-3">
                  <Avatar name={c.teacher.fullName} />
                  <div>
                    <div className="text-sm font-bold">{c.teacher.fullName}</div>
                    <div className="text-xs text-muted">
                      {[c.teacher.qualification, c.teacher.experienceYears ? `опыт ${c.teacher.experienceYears} лет` : null].filter(Boolean).join(' · ') || 'Преподаватель'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <div className="lg:hidden">{panel}</div>

          <section>
            <h2 className="text-lg font-extrabold mb-3">О курсе</h2>
            <Card className="p-6 sm:p-8">
              {c.description?.trim() ? <Markdown>{c.description}</Markdown> : <p className="text-muted">Преподаватель пока не добавил описание.</p>}
            </Card>
          </section>

          <section>
            <h2 className="text-lg font-extrabold mb-3">Программа</h2>
            <Card className="divide-y divide-line">
              {!canSeeLessons ? (
                <EmptyState icon={<Lock className="size-5" />} title="Программа откроется после записи" text="Запишитесь на курс, чтобы увидеть уроки." />
              ) : lessons.isLoading ? (
                <div className="p-6 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-6" />)}</div>
              ) : lessons.isError ? (
                <ErrorState text={errorMessage(lessons.error)} onRetry={() => lessons.refetch()} />
              ) : !lessons.data?.length ? (
                <EmptyState icon={<ClipboardList className="size-5" />} title="Уроков пока нет" text={isOwner ? 'Добавьте первый урок в разделе управления.' : undefined} />
              ) : (
                lessons.data.map((l, i) => (
                  <Link key={l.id} to={`/courses/${id}/learn/${l.id}`} className="flex items-center gap-4 px-5 sm:px-6 py-4 hover:bg-surface-2/60 transition first:rounded-t-2xl last:rounded-b-2xl">
                    <span className="grid place-items-center size-8 rounded-full bg-surface-2 text-xs font-bold text-muted tabular-nums">{i + 1}</span>
                    <span className="font-semibold flex-1 min-w-0 truncate">{l.title}</span>
                    <ArrowRight className="size-4 text-faint" />
                  </Link>
                ))
              )}
            </Card>
          </section>

          <Reviews courseId={id} canWrite={isStudent && enrolled} />
        </div>

        {/* Боковая панель действий */}
        <aside className="hidden lg:block lg:sticky lg:top-8">{panel}</aside>
      </div>

      <CourseFormModal open={editing} onClose={() => setEditing(false)} course={c} />
    </div>
  );
}

function Reviews({ courseId, canWrite }: { courseId: number; canWrite: boolean }) {
  const session = useSession()!;
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const reviews = useQuery({ queryKey: qk.reviews(courseId, page), queryFn: () => api.reviews.byCourse(courseId, page, 5) });
  const mine = reviews.data?.content.some((r) => r.studentId === session.userId);

  const add = useMutation({
    mutationFn: () => api.reviews.create(courseId, { rating, text: text.trim() }),
    onSuccess: () => {
      setText('');
      setPage(0);
      qc.invalidateQueries({ queryKey: ['reviews', courseId] });
      toast.success('Спасибо за отзыв!');
    },
    onError: (e) => toast.error(errorMessage(e, 'Не удалось отправить отзыв. Возможно, вы уже оставляли отзыв к этому курсу.')),
  });

  const data = reviews.data;
  return (
    <section>
      <h2 className="text-lg font-extrabold mb-3">
        Отзывы {data && data.totalElements > 0 && <span className="text-muted font-semibold">· {data.totalElements}</span>}
      </h2>

      {canWrite && !mine && (
        <Card className="p-5 sm:p-6 mb-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold">Ваша оценка</span>
            <Stars value={rating} onChange={setRating} size={22} />
          </div>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Что понравилось, что можно улучшить?" rows={3} />
          <div className="mt-3 flex justify-end">
            <Button onClick={() => add.mutate()} loading={add.isPending} disabled={!text.trim()}>Опубликовать</Button>
          </div>
        </Card>
      )}

      <Card className="divide-y divide-line">
        {reviews.isError ? (
          <ErrorState text={errorMessage(reviews.error)} onRetry={() => reviews.refetch()} />
        ) : !data ? (
          <div className="p-6"><Skeleton className="h-16" /></div>
        ) : data.content.length === 0 ? (
          <EmptyState icon={<MessageSquare className="size-5" />} title="Отзывов пока нет" text={canWrite ? 'Будьте первым!' : undefined} />
        ) : (
          data.content.map((r) => (
            <div key={r.id} className="px-5 sm:px-6 py-5">
              <div className="flex items-center gap-3">
                <Avatar name={r.studentId === session.userId ? 'Вы' : `Студент ${r.studentId}`} className="size-8 text-xs" />
                <div className="flex-1 min-w-0">
                  {/* В ReviewResponseDto нет имени автора — показываем id */}
                  <div className="text-sm font-bold">{r.studentId === session.userId ? 'Ваш отзыв' : `Студент #${r.studentId}`}</div>
                  <div className="text-xs text-muted">{fmtDate(r.createdAt)}</div>
                </div>
                <Stars value={r.rating} size={14} />
              </div>
              <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line">{r.text}</p>
            </div>
          ))
        )}
      </Card>
      {data && data.totalPages > 1 && (
        <div className="mt-4 flex justify-center gap-2">
          <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Новее</Button>
          <Button size="sm" variant="secondary" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Старше</Button>
        </div>
      )}
    </section>
  );
}

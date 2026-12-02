import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Award, CheckCircle2, Circle, CircleCheck, Lock, Plus, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { qk, useCourse, useIsEnrolled, useProgress } from '../api/queries';
import type { QuizResult, QuizUpsertRequest } from '../api/types';
import { useSession } from '../lib/auth';
import { fmtDateTime } from '../lib/format';
import { Badge, Button, confirmDialog, ButtonLink, Card, EmptyState, ErrorState, Input, PageHeader, ProgressBar, Spinner, cx, toast } from '../components/ui';

/* =================== Студент: прохождение =================== */
export function QuizTakePage() {
  const id = Number(useParams().courseId);
  const qc = useQueryClient();
  const course = useCourse(id);
  const { enrolled, isLoading: enrollLoading } = useIsEnrolled(id);
  const progress = useProgress(id, enrolled);
  const ready = (progress.data?.progressPercent ?? 0) >= 100;

  // Бэк кидает IllegalStateException (=500), если уроки не пройдены — поэтому не ходим за тестом раньше времени
  const quiz = useQuery({ queryKey: ['quiz', id], queryFn: () => api.quiz.forStudent(id), enabled: ready, retry: false });
  const attempts = useQuery({ queryKey: qk.attempts(id), queryFn: () => api.quiz.attempts(id), enabled: ready && quiz.isSuccess });

  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);

  const submit = useMutation({
    mutationFn: () => api.quiz.submit(id, { answers: Object.entries(answers).map(([q, o]) => ({ questionId: Number(q), selectedOptionId: o })) }),
    onSuccess: (r) => {
      setResult(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      qc.invalidateQueries({ queryKey: qk.attempts(id) });
      if (r.isPassed) setTimeout(() => qc.invalidateQueries({ queryKey: qk.certificates }), 1500);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!enrollLoading && !enrolled) return <Navigate to={`/courses/${id}`} replace />;
  if (!course.data || progress.isLoading || enrollLoading) return <Spinner />;

  const back = (
    <Link to={`/courses/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink mb-6">
      <ArrowLeft className="size-4" /> {course.data.title}
    </Link>
  );

  if (!ready)
    return (
      <>
        {back}
        <Card>
          <EmptyState
            icon={<Lock className="size-5" />}
            title="Тест пока закрыт"
            text={`Пройдите все уроки курса — сейчас пройдено ${progress.data?.progressPercent ?? 0}%.`}
            action={<ButtonLink to={`/courses/${id}/learn`}>Продолжить уроки</ButtonLink>}
          />
        </Card>
      </>
    );

  if (quiz.isLoading) return <Spinner label="Загружаем тест…" />;
  if (quiz.isError)
    return (
      <>
        {back}
        <Card>
          <EmptyState icon={<Award className="size-5" />} title="Итоговый тест ещё не опубликован" text="Преподаватель пока не добавил тест к этому курсу. Загляните позже." />
        </Card>
      </>
    );

  const q = quiz.data!;
  const total = q.questions.length;
  const answered = Object.keys(answers).length;
  const passedBefore = attempts.data?.some((a) => a.isPassed);

  return (
    <div className="max-w-3xl">
      {back}
      <PageHeader eyebrow="Итоговый тест" title={q.title} subtitle={`${total} вопросов · один правильный ответ в каждом`} />

      {result && (
        <Card className={cx('p-6 sm:p-8 mb-8 border-2 animate-rise', result.isPassed ? 'border-success/40' : 'border-danger/30')}>
          <div className="flex items-start gap-4">
            {result.isPassed ? <CheckCircle2 className="size-10 text-success shrink-0" /> : <XCircle className="size-10 text-danger shrink-0" />}
            <div className="flex-1">
              <div className="font-display text-[48px] leading-none font-bold tabular-nums">{result.score}%</div>
              <p className="mt-2 font-semibold">{result.message}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {result.isPassed ? (
                  <ButtonLink to="/certificates" variant="accent"><Award className="size-4" /> Мои сертификаты</ButtonLink>
                ) : (
                  <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={() => { setAnswers({}); setResult(null); }}>
                    Попробовать снова
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {passedBefore && !result && (
        <div className="mb-6 rounded-2xl bg-success-soft text-success px-5 py-4 text-sm font-semibold">Вы уже сдали этот тест. Можно пройти ещё раз для практики.</div>
      )}

      {!result && (
        <>
          <div className="space-y-4">
            {q.questions.map((qn, i) => (
              <Card key={qn.id} className="p-5 sm:p-6">
                <div className="flex gap-3 mb-4">
                  <span className="text-sm font-bold text-faint tabular-nums">{i + 1}.</span>
                  <h3 id={`q-${qn.id}`} className="font-bold leading-snug">{qn.text}</h3>
                </div>
                <div className="space-y-2" role="radiogroup" aria-labelledby={`q-${qn.id}`}>
                  {qn.options.map((o) => {
                    const sel = answers[qn.id] === o.id;
                    return (
                      <button
                        key={o.id}
                        role="radio"
                        aria-checked={sel}
                        onClick={() => setAnswers((a) => ({ ...a, [qn.id]: o.id }))}
                        className={cx('w-full flex items-center gap-3 text-left px-4 py-3 rounded-xl border text-[15px] transition', sel ? 'border-ink bg-surface-2 font-semibold' : 'border-line hover:border-faint')}
                      >
                        {sel ? <CircleCheck className="size-5 shrink-0" /> : <Circle className="size-5 shrink-0 text-faint" />}
                        {o.text}
                      </button>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>

          <div className="sticky bottom-20 md:bottom-6 mt-6">
            <Card className="p-4 flex items-center gap-4">
              <div className="flex-1">
                <div className="text-xs font-semibold text-muted mb-1.5">Отвечено {answered} из {total}</div>
                <ProgressBar value={total ? (answered / total) * 100 : 0} />
              </div>
              <Button size="lg" loading={submit.isPending} disabled={answered < total} onClick={() => submit.mutate()}>
                Отправить
              </Button>
            </Card>
          </div>
        </>
      )}

      {!!attempts.data?.length && (
        <section className="mt-12">
          <h2 className="text-lg font-extrabold mb-3">История попыток</h2>
          <Card className="divide-y divide-line">
            {attempts.data.map((a) => (
              <div key={a.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="text-sm text-muted flex-1">{fmtDateTime(a.createdAt)}</span>
                <span className="font-bold tabular-nums">{a.score}%</span>
                <Badge tone={a.isPassed ? 'success' : 'danger'}>{a.isPassed ? 'Сдан' : 'Не сдан'}</Badge>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

/* =================== Преподаватель: конструктор =================== */
type QDraft = { text: string; options: { text: string; isCorrect: boolean }[] };
const newQuestion = (): QDraft => ({ text: '', options: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }] });

export function QuizEditPage() {
  const id = Number(useParams().courseId);
  const session = useSession()!;
  const qc = useQueryClient();
  const course = useCourse(id);
  // 500 = «теста нет» (RuntimeException на бэке) — считаем любую ошибку отсутствием теста
  const existing = useQuery({ queryKey: qk.quizManage(id), queryFn: () => api.quiz.manage(id), retry: false });
  const exists = existing.isSuccess;

  const [title, setTitle] = useState('Итоговый тест');
  const [passScore, setPassScore] = useState('70');
  const [questions, setQuestions] = useState<QDraft[]>([newQuestion()]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!existing.data) return;
    setTitle(existing.data.title);
    setPassScore(String(existing.data.passScore));
    setQuestions(existing.data.questions.map((q) => ({ text: q.text, options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })) })));
  }, [existing.data]);

  const save = useMutation({
    mutationFn: (body: QuizUpsertRequest) => (exists ? api.quiz.update(id, body) : api.quiz.create(id, body)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.quizManage(id) });
      toast.success(exists ? 'Тест обновлён' : 'Тест опубликован');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => api.quiz.remove(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: qk.quizManage(id) });
      setQuestions([newQuestion()]);
      toast.success('Тест удалён');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const upd = (qi: number, patch: Partial<QDraft>) => setQuestions((qs) => qs.map((q, i) => (i === qi ? { ...q, ...patch } : q)));
  const setOpt = (qi: number, oi: number, patch: Partial<QDraft['options'][number]>) =>
    upd(qi, {
      options: questions[qi].options.map((o, i) =>
        // Бэк засчитывает только один правильный вариант — делаем выбор радиокнопкой
        patch.isCorrect ? { ...o, isCorrect: i === oi } : i === oi ? { ...o, ...patch } : o,
      ),
    });

  const onSave = () => {
    const ps = Number(passScore);
    if (!title.trim()) return setError('Введите название теста');
    if (!Number.isInteger(ps) || ps < 1 || ps > 100) return setError('Проходной балл — от 1 до 100');
    for (const [i, q] of questions.entries()) {
      if (!q.text.trim()) return setError(`Вопрос ${i + 1}: введите текст`);
      if (q.options.length < 2) return setError(`Вопрос ${i + 1}: нужно минимум 2 варианта`);
      if (q.options.some((o) => !o.text.trim())) return setError(`Вопрос ${i + 1}: заполните все варианты`);
      if (!q.options.some((o) => o.isCorrect)) return setError(`Вопрос ${i + 1}: отметьте правильный ответ`);
    }
    setError(null);
    save.mutate({ title: title.trim(), passScore: ps, questions: questions.map((q) => ({ text: q.text.trim(), options: q.options.map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect })) })) });
  };

  if (!course.data || existing.isLoading) return <Spinner />;
  if (course.isError) return <ErrorState text={errorMessage(course.error)} />;
  const isOwner = session.role === 'ADMIN' || course.data.teacher?.id === session.userId;
  if (!isOwner) return <Navigate to={`/courses/${id}`} replace />;

  return (
    <div className="max-w-3xl">
      <Link to={`/courses/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink mb-6">
        <ArrowLeft className="size-4" /> {course.data.title}
      </Link>
      <PageHeader
        eyebrow="Итоговый тест"
        title={exists ? 'Редактирование теста' : 'Новый тест'}
        subtitle="Студенты увидят тест после прохождения всех уроков. Успешная сдача автоматически выдаёт сертификат."
        actions={exists ? <Badge tone="success">Опубликован</Badge> : <Badge>Черновик</Badge>}
      />

      <Card className="p-5 sm:p-6 grid sm:grid-cols-[1fr_160px] gap-4 mb-6">
        <Input label="Название" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input label="Проходной балл, %" inputMode="numeric" value={passScore} onChange={(e) => setPassScore(e.target.value)} />
      </Card>

      <div className="space-y-4">
        {questions.map((q, qi) => (
          <Card key={qi} className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="mt-3 text-sm font-bold text-faint tabular-nums w-6">{qi + 1}.</span>
              <div className="flex-1 space-y-3">
                <Input value={q.text} onChange={(e) => upd(qi, { text: e.target.value })} placeholder="Текст вопроса" aria-label={`Вопрос ${qi + 1}`} />
                {q.options.map((o, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOpt(qi, oi, { isCorrect: true })}
                      className={cx('grid place-items-center size-9 rounded-xl border shrink-0 transition', o.isCorrect ? 'bg-success text-on-success border-success' : 'border-line text-faint hover:border-faint')}
                      aria-pressed={o.isCorrect}
                      aria-label={`Вариант ${oi + 1} — правильный ответ`}
                      title="Отметить правильным"
                    >
                      <CheckCircle2 className="size-4" />
                    </button>
                    <input
                      value={o.text}
                      onChange={(e) => setOpt(qi, oi, { text: e.target.value })}
                      placeholder={`Вариант ${oi + 1}`}
                      className="flex-1 h-10 bg-surface border border-line rounded-xl px-3.5 text-sm focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
                    />
                    <button
                      type="button"
                      disabled={q.options.length <= 2}
                      onClick={() => {
                        const rest = q.options.filter((_, i) => i !== oi);
                        // Если удалили правильный вариант — правильным становится первый
                        if (!rest.some((x) => x.isCorrect)) rest[0] = { ...rest[0], isCorrect: true };
                        upd(qi, { options: rest });
                      }}
                      className="grid place-items-center size-9 rounded-xl text-faint hover:text-danger hover:bg-danger-soft disabled:opacity-30 disabled:pointer-events-none"
                      aria-label="Удалить вариант"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => upd(qi, { options: [...q.options, { text: '', isCorrect: false }] })} className="text-sm font-semibold text-accent hover:underline">
                    + Вариант ответа
                  </button>
                  {questions.length > 1 && (
                    <button type="button" onClick={() => setQuestions((qs) => qs.filter((_, i) => i !== qi))} className="text-sm font-semibold text-muted hover:text-danger">
                      Удалить вопрос
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Button variant="secondary" className="w-full mt-4" icon={<Plus className="size-4" />} onClick={() => setQuestions((qs) => [...qs, newQuestion()])}>
        Добавить вопрос
      </Button>

      {error && <div className="mt-5 rounded-xl bg-danger-soft text-danger text-sm font-medium px-4 py-3">{error}</div>}

      <div className="sticky bottom-20 md:bottom-6 mt-6">
        <Card className="p-4 flex items-center gap-3">
          <span className="text-sm text-muted flex-1">{questions.length} вопросов</span>
          {exists && session.role === 'ADMIN' && (
            <Button variant="danger" loading={remove.isPending} onClick={async () => (await confirmDialog({ title: 'Удалить итоговый тест?', text: 'Студенты не смогут его сдать, пока вы не создадите новый.', confirmLabel: 'Удалить', danger: true })) && remove.mutate()}>Удалить</Button>
          )}
          <Button size="lg" onClick={onSave} loading={save.isPending}>{exists ? 'Сохранить' : 'Опубликовать'}</Button>
        </Card>
      </div>
    </div>
  );
}

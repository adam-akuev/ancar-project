import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, BookOpen, ClipboardList, Code2, Eye, FileText, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { qk, useCourse, useLessons } from '../api/queries';
import type { Lesson, LessonRequest, LessonType } from '../api/types';
import { useSession } from '../lib/auth';
import { LessonEditor } from '../components/LazyLessonEditor';
import { TaskEditor, emptyTask, taskFromLesson, taskToRequest, type TaskDraft } from '../components/TaskEditor';
import { Button, ButtonLink, confirmDialog, Card, EmptyState, ErrorState, Input, PageHeader, Spinner, cx, toast } from '../components/ui';

type Draft = { id: number | null; title: string; content: string; type: LessonType; task: TaskDraft };
const emptyDraft = (type: LessonType = 'THEORY'): Draft => ({ id: null, title: '', content: '', type, task: emptyTask() });
const fromLesson = (l: Lesson): Draft => ({ id: l.id, title: l.title, content: l.content, type: l.type ?? 'THEORY', task: taskFromLesson(l) });

export function ManagePage() {
  const id = Number(useParams().courseId);
  const session = useSession()!;
  const qc = useQueryClient();
  const course = useCourse(id);
  const lessons = useLessons(id);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Редактор пересоздаётся при переходе к другому уроку — так в нём не остаётся текст предыдущего
  const [editorKey, setEditorKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);

  const list = lessons.data ?? [];

  // Открываем первый урок, когда список загрузился
  useEffect(() => {
    if (draft === null && lessons.data) setDraft(lessons.data[0] ? fromLesson(lessons.data[0]) : emptyDraft());
  }, [lessons.data, draft]);

  const pick = async (l: Lesson | null, type: LessonType = 'THEORY') => {
    if (dirty && !(await confirmDialog({ title: 'Уйти без сохранения?', text: 'В этом уроке есть несохранённые изменения — они пропадут.', confirmLabel: 'Не сохранять', cancelLabel: 'Остаться', danger: true }))) return;
    setDraft(l ? fromLesson(l) : emptyDraft(type));
    setEditorKey((k) => k + 1);
    setDirty(false);
    setTitleError(null);
  };

  const save = useMutation({
    mutationFn: ({ lessonId, body }: { lessonId: number | null; body: LessonRequest }) =>
      lessonId ? api.lessons.update(lessonId, body) : api.lessons.create(body),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: qk.lessons(id) });
      setDraft(fromLesson(saved));
      setDirty(false);
      toast.success(saved.type === 'PRACTICE' ? 'Задача сохранена' : 'Урок сохранён');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (lid: number) => api.lessons.remove(lid),
    onSuccess: (_, lid) => {
      const rest = list.filter((l) => l.id !== lid);
      qc.setQueryData(qk.lessons(id), rest);
      qc.invalidateQueries({ queryKey: qk.lessons(id) });
      setDraft(rest[0] ? fromLesson(rest[0]) : emptyDraft());
      setEditorKey((k) => k + 1);
      setDirty(false);
      toast.success('Урок удалён');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onSave = () => {
    if (!draft) return;
    const t = draft.title.trim();
    if (t.length < 3 || t.length > 150) return setTitleError('Название — от 3 до 150 символов');
    if (!draft.content.trim()) return toast.error(draft.type === 'PRACTICE' ? 'Добавьте условие задачи' : 'Добавьте текст урока');
    let body: LessonRequest = { title: t, content: draft.content, courseId: id, type: 'THEORY' };
    if (draft.type === 'PRACTICE') {
      const parsed = taskToRequest(draft.task);
      if ('error' in parsed) return toast.error(parsed.error);
      body = { ...body, ...parsed.fields };
    }
    setTitleError(null);
    save.mutate({ lessonId: draft.id, body });
  };

  if (course.isError) return <ErrorState text={errorMessage(course.error)} />;
  if (!course.data || !lessons.data) return <Spinner />;
  const isOwner = session.role === 'ADMIN' || course.data.teacher?.id === session.userId;
  if (!isOwner) return <Navigate to={`/courses/${id}`} replace />;

  const edit = (patch: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setDirty(true);
  };

  return (
    <>
      <Link to={`/courses/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink mb-6">
        <ArrowLeft className="size-4" /> {course.data.title}
      </Link>
      <PageHeader
        eyebrow="Управление курсом"
        title="Уроки"
        subtitle="Теория — в редакторе как в Word. Задачи — с тестами, эталоном и подсказками. Как ученики их решают, смотрите в «Аналитике»."
        actions={
          <>
            <ButtonLink to={`/courses/${id}/analytics`} variant="accent"><BarChart3 className="size-4" /> Аналитика</ButtonLink>
            <ButtonLink to={`/courses/${id}/learn`} variant="secondary"><Eye className="size-4" /> Как видит студент</ButtonLink>
            <ButtonLink to={`/courses/${id}/quiz/edit`} variant="secondary"><ClipboardList className="size-4" /> Итоговый тест</ButtonLink>
          </>
        }
      />

      <div className="grid lg:grid-cols-[280px_1fr] gap-6 items-start">
        <Card className="p-3 lg:sticky lg:top-8">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => pick(null, 'THEORY')}>
              Урок
            </Button>
            <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => pick(null, 'PRACTICE')}>
              Задача
            </Button>
          </div>
          {list.length === 0 && <p className="px-3 py-4 text-sm text-muted">Уроков пока нет</p>}
          <div className="space-y-0.5 max-h-[60vh] overflow-y-auto">
            {list.map((l, i) => (
              <button
                key={l.id}
                onClick={() => pick(l)}
                className={cx('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition', draft?.id === l.id ? 'bg-ink text-bg font-bold' : 'font-semibold text-muted hover:bg-surface-2')}
              >
                <span className="text-xs tabular-nums opacity-60 w-5">{l.type === 'PRACTICE' ? <Code2 className="size-3.5" /> : i + 1}</span>
                <span className="truncate">{l.title}</span>
              </button>
            ))}
            {draft && draft.id === null && (
              <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-accent-soft text-accent text-sm font-bold">
                {draft.type === 'PRACTICE' ? <Code2 className="size-4" /> : <FileText className="size-4" />} {draft.title.trim() || (draft.type === 'PRACTICE' ? 'Новая задача' : 'Новый урок')}
              </div>
            )}
          </div>
        </Card>

        {draft ? (
          <Card className="p-5 sm:p-7 space-y-5">
            <div role="radiogroup" aria-label="Тип урока" className="inline-flex p-1 rounded-xl bg-surface-2 gap-1">
              {(
                [
                  ['THEORY', 'Теория', <BookOpen key="t" className="size-4" />],
                  ['PRACTICE', 'Задача с автопроверкой', <Code2 key="p" className="size-4" />],
                ] as const
              ).map(([t, label, icon]) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={draft.type === t}
                  onClick={() => edit({ type: t })}
                  className={cx('inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-sm font-semibold transition', draft.type === t ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink')}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
            <Input
              label={draft.type === 'PRACTICE' ? 'Название задачи' : 'Название урока'}
              value={draft.title}
              onChange={(e) => edit({ title: e.target.value })}
              error={titleError}
              placeholder={draft.type === 'PRACTICE' ? 'Например, Задача: сумма двух' : 'Например, Введение в Stream API'}
            />
            <div className="space-y-1.5">
              <span className="block text-[13px] font-semibold">{draft.type === 'PRACTICE' ? 'Условие задачи' : 'Содержание урока'}</span>
              <LessonEditor
                key={editorKey}
                value={draft.content}
                onChange={(v) => edit({ content: v })}
                onImportTitle={(t) => {
                  if (!draft.title.trim()) edit({ title: t });
                }}
              />
            </div>
            {draft.type === 'PRACTICE' && <TaskEditor value={draft.task} onChange={(task) => edit({ task })} />}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button onClick={onSave} loading={save.isPending} disabled={!dirty && !!draft.id}>
                {draft.id ? 'Сохранить изменения' : draft.type === 'PRACTICE' ? 'Создать задачу' : 'Создать урок'}
              </Button>
              {dirty && <span className="text-xs text-muted">Есть несохранённые изменения</span>}
              {draft.id && (
                <Button
                  variant="danger"
                  className="ml-auto"
                  icon={<Trash2 className="size-4" />}
                  loading={remove.isPending}
                  onClick={async () => (await confirmDialog({ title: `Удалить урок «${draft.title}»?`, text: 'Отменить удаление будет нельзя.', confirmLabel: 'Удалить урок', danger: true })) && remove.mutate(draft.id!)}
                >
                  Удалить
                </Button>
              )}
            </div>
          </Card>
        ) : (
          <EmptyState title="Выберите урок" />
        )}
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { qk, useCategories } from '../api/queries';
import type { Course, CourseRequest } from '../api/types';
import { useSession } from '../lib/auth';
import { LessonEditor } from './LazyLessonEditor';
import { Button, Input, Modal, Select, toast } from './ui';

/** Модалка создания/редактирования курса */
export function CourseFormModal({ open, onClose, course, onSaved }: { open: boolean; onClose: () => void; course?: Course; onSaved?: (c: Course) => void }) {
  const qc = useQueryClient();
  const session = useSession()!;
  const cats = useCategories();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [teacherId, setTeacherId] = useState('');
  const [newCat, setNewCat] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Визуальный редактор берёт текст только при создании — пересоздаём его, когда форма заполнилась
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setTitle(course?.title ?? '');
    setDescription(course?.description ?? '');
    setPrice(course?.price != null ? String(course.price) : '');
    setCategoryId(course?.category ? String(course.category.id) : '');
    setTeacherId(course?.teacher?.id ? String(course.teacher.id) : '');
    setNewCat(null);
    setErrors({});
    setFormKey((k) => k + 1);
  }, [open, course]);

  const createCat = useMutation({
    mutationFn: (name: string) => api.categories.create(name),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: qk.categories });
      setCategoryId(String(c.id));
      setNewCat(null);
      toast.success(`Категория «${c.name}» создана`);
    },
    onError: (e) => toast.error(errorMessage(e, 'Не удалось создать категорию (возможно, такая уже есть)')),
  });

  const save = useMutation({
    mutationFn: (body: CourseRequest) => (course ? api.courses.update(course.id, body) : api.courses.create(body)),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      qc.setQueryData(qk.course(c.id), c);
      toast.success(course ? 'Курс сохранён' : 'Курс создан');
      onSaved?.(c);
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = () => {
    const e: Record<string, string> = {};
    const p = Number(price.replace(',', '.'));
    if (!title.trim()) e.title = 'Введите название';
    if (price.trim() === '' || !Number.isFinite(p) || p < 0) e.price = 'Укажите цену: 0 — бесплатный курс';
    if (session.role === 'ADMIN' && !teacherId) e.teacherId = 'Администратор должен указать преподавателя';
    setErrors(e);
    if (Object.keys(e).length) return;
    save.mutate({
      title: title.trim(),
      description,
      price: p,
      categoryId: categoryId ? Number(categoryId) : null,
      // PUT на бэке падает, если teacherId не передан — всегда отправляем текущего владельца
      teacherId: session.role === 'ADMIN' ? Number(teacherId) : (course?.teacher?.id ?? session.userId),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={course ? 'Редактирование курса' : 'Новый курс'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Отмена</Button>
          <Button onClick={submit} loading={save.isPending}>{course ? 'Сохранить' : 'Создать курс'}</Button>
        </>
      }
    >
      <div className="space-y-5">
        <Input label="Название" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="Например, Spring Boot с нуля" />
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Цена, ₽" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} placeholder="0 — бесплатно" />
          {newCat === null ? (
            <div>
              <Select label="Категория" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Без категории</option>
                {cats.data?.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
              {session.role !== 'STUDENT' && (
                <button type="button" onClick={() => setNewCat('')} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  <Plus className="size-3" /> Новая категория
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input label="Новая категория" autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Например, DevOps" />
              </div>
              <Button variant="secondary" onClick={() => setNewCat(null)}>✕</Button>
              <Button onClick={() => newCat.trim() && createCat.mutate(newCat.trim())} loading={createCat.isPending}>OK</Button>
            </div>
          )}
        </div>
        {session.role === 'ADMIN' && (
          <Input label="ID преподавателя" inputMode="numeric" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} error={errors.teacherId} />
        )}
        <div className="space-y-1.5">
          <span className="block text-[13px] font-semibold">Описание</span>
          <LessonEditor key={formKey} compact minHeight={180} value={description} onChange={setDescription} placeholder="Чему научится студент, для кого этот курс, что нужно знать заранее" />
        </div>
      </div>
    </Modal>
  );
}

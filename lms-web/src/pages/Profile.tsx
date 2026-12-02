import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import { errorMessage } from '../api/http';
import { qk, useMyCourses, useProfile } from '../api/queries';
import { useSession } from '../lib/auth';
import { Avatar, Button, Card, ErrorState, Input, PageHeader, Spinner, Textarea, toast } from '../components/ui';

export function ProfilePage() {
  const session = useSession()!;
  const qc = useQueryClient();
  const profile = useProfile();
  const my = useMyCourses();
  const isTeacher = session.role === 'TEACHER';

  const [f, setF] = useState({ fullName: '', phone: '', birthDate: '', bio: '', qualification: '', experienceYears: '' });
  useEffect(() => {
    const d = profile.data?.data;
    if (!d) return;
    setF({
      fullName: d.fullName ?? '',
      phone: d.phone ?? '',
      birthDate: d.birthDate ?? '',
      bio: 'bio' in d ? (d.bio ?? '') : '',
      qualification: 'qualification' in d ? (d.qualification ?? '') : '',
      experienceYears: 'experienceYears' in d && d.experienceYears != null ? String(d.experienceYears) : '',
    });
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () => {
      const base = { fullName: f.fullName.trim() || undefined, phone: f.phone.trim() || undefined, birthDate: f.birthDate || undefined };
      return isTeacher
        ? api.teachers.updateMe({ ...base, bio: f.bio, qualification: f.qualification, experienceYears: f.experienceYears ? Number(f.experienceYears) : undefined })
        : api.students.updateMe(base);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.me(session.role) });
      toast.success('Профиль сохранён');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (profile.isError) return <ErrorState text={errorMessage(profile.error, 'Профиль не найден. Если вы только что зарегистрировались, подождите пару секунд и обновите страницу.')} onRetry={() => profile.refetch()} />;
  if (!profile.data) return <Spinner />;

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const done = my.data?.filter((c) => (c.progressPercentage ?? 0) >= 100).length ?? 0;

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Аккаунт" title="Профиль" />
      <Card className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5 mb-6">
        <Avatar name={f.fullName || session.email} className="size-16 text-xl" />
        <div className="flex-1 min-w-0">
          <div className="text-xl font-extrabold truncate">{f.fullName || 'Без имени'}</div>
          <div className="text-sm text-muted truncate">{session.email}</div>
        </div>
        {!isTeacher && my.data && (
          <div className="flex gap-6 text-center">
            <div><div className="text-2xl font-extrabold tabular-nums">{my.data.length}</div><div className="text-xs text-muted font-semibold">курсов</div></div>
            <div><div className="text-2xl font-extrabold tabular-nums">{done}</div><div className="text-xs text-muted font-semibold">завершено</div></div>
          </div>
        )}
      </Card>

      <Card className="p-6 sm:p-8">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Имя и фамилия" value={f.fullName} onChange={set('fullName')} />
            <Input label="Телефон" type="tel" value={f.phone} onChange={set('phone')} placeholder="+7 999 123-45-67" />
            <Input label="Дата рождения" type="date" value={f.birthDate} onChange={set('birthDate')} max={new Date().toISOString().slice(0, 10)} />
            {isTeacher && <Input label="Опыт преподавания, лет" inputMode="numeric" value={f.experienceYears} onChange={set('experienceYears')} />}
          </div>
          {isTeacher && (
            <>
              <Input label="Квалификация" value={f.qualification} onChange={set('qualification')} placeholder="Senior Java Developer" hint="Показывается студентам на странице курса" />
              <Textarea label="О себе" value={f.bio} onChange={set('bio')} rows={4} placeholder="Пара предложений о вашем опыте" />
            </>
          )}
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>Сохранить</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

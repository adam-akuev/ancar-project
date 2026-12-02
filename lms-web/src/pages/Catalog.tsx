import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search, SearchX } from 'lucide-react';
import { errorMessage } from '../api/http';
import { useCategories, useCourseSearch } from '../api/queries';
import { useSession } from '../lib/auth';
import { plural } from '../lib/format';
import { CourseCard } from '../components/course';
import { CourseFormModal } from '../components/CourseForm';
import { Button, EmptyState, ErrorState, PageHeader, Skeleton, cx } from '../components/ui';

const PAGE_SIZE = 9;

export function CatalogPage() {
  const session = useSession()!;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const categoryId = params.get('cat') ? Number(params.get('cat')) : undefined;
  const page = Number(params.get('page') ?? 0);
  const [draft, setDraft] = useState(query);
  const [creating, setCreating] = useState(false);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // debounce поиска
  useEffect(() => {
    if (draft === query) return;
    const t = setTimeout(() => update({ q: draft.trim() || undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const cats = useCategories();
  const courses = useCourseSearch({ query: query || undefined, categoryId, page, size: PAGE_SIZE });
  const data = courses.data;

  return (
    <>
      <PageHeader
        eyebrow="Каталог"
        title="Чему научимся сегодня?"
        subtitle={data ? `${data.totalElements} ${plural(data.totalElements, 'курс', 'курса', 'курсов')} ${query || categoryId ? 'найдено' : 'в каталоге'}` : 'Подбираем курсы…'}
        actions={
          session.role !== 'STUDENT' && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Новый курс
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-4 mb-8">
        <label className="relative block">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-[18px] text-faint" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Поиск по названию и описанию"
            className="w-full h-12 pl-11 pr-4 bg-surface border border-line rounded-2xl text-[15px] placeholder:text-faint focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </label>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap pb-1 [scrollbar-width:none]">
          <Chip active={!categoryId} onClick={() => update({ cat: undefined })}>Все</Chip>
          {cats.data?.map((c) => (
            <Chip key={c.id} active={categoryId === c.id} onClick={() => update({ cat: String(c.id) })}>
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      {courses.isError ? (
        <ErrorState text={errorMessage(courses.error)} onRetry={() => courses.refetch()} />
      ) : !data ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : data.content.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-5" />}
          title="Ничего не нашлось"
          text="Попробуйте другой запрос или сбросьте фильтр категории."
          action={(query || categoryId) && <Button variant="secondary" onClick={() => { setDraft(''); setParams({}); }}>Сбросить фильтры</Button>}
        />
      ) : (
        <>
          <div className={cx('grid sm:grid-cols-2 lg:grid-cols-3 gap-5 transition-opacity', courses.isPlaceholderData && 'opacity-60')}>
            {data.content.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
          {data.totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => update({ page: String(page - 1) })} icon={<ChevronLeft className="size-4" />}>
                Назад
              </Button>
              <span className="text-sm text-muted font-semibold tabular-nums">
                {page + 1} / {data.totalPages}
              </span>
              <Button variant="secondary" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => update({ page: String(page + 1) })}>
                Вперёд <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </>
      )}

      <CourseFormModal open={creating} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/courses/${c.id}`)} />
    </>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx('h-9 px-4 rounded-full text-sm font-semibold border whitespace-nowrap transition', active ? 'bg-ink text-bg border-ink' : 'bg-surface border-line text-muted hover:text-ink hover:border-faint')}
    >
      {children}
    </button>
  );
}

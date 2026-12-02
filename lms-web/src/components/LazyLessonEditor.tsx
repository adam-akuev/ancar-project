import { lazy, Suspense, type ComponentProps } from 'react';
import { Skeleton } from './ui';

// Редактор (TipTap + конвертеры) весит ~500 КБ — студентам он не нужен, грузим только на страницах редактирования
const Editor = lazy(() => import('./LessonEditor').then((m) => ({ default: m.LessonEditor })));

export function LessonEditor(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<Skeleton className="w-full rounded-2xl" />}>
      <Editor {...props} />
    </Suspense>
  );
}

import { lazy, Suspense, type ComponentProps } from 'react';
import { Skeleton } from './ui';

// Monaco весит несколько мегабайт — грузим только там, где нужен редактор кода
const Editor = lazy(() => import('./CodeEditor').then((m) => ({ default: m.CodeEditor })));

export function CodeEditor(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<Skeleton className="w-full rounded-xl" />}>
      <Editor {...props} />
    </Suspense>
  );
}

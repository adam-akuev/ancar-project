import { lazy, Suspense, type ComponentProps } from 'react';
import { Skeleton } from './ui';

// Monaco весит несколько мегабайт — грузим только когда открыт урок-задача
const Panel = lazy(() => import('./PracticePanel').then((m) => ({ default: m.PracticePanel })));
const BugHunt = lazy(() => import('./BugHuntPanel').then((m) => ({ default: m.BugHuntPanel })));

const fallback = <Skeleton className="w-full h-[420px] rounded-2xl" />;

export function PracticePanel(props: ComponentProps<typeof Panel>) {
  return (
    <Suspense fallback={fallback}>
      <Panel {...props} />
    </Suspense>
  );
}

export function BugHuntPanel(props: ComponentProps<typeof BugHunt>) {
  return (
    <Suspense fallback={fallback}>
      <BugHunt {...props} />
    </Suspense>
  );
}

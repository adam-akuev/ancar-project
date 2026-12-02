import { Link } from 'react-router-dom';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { CheckCircle2 } from 'lucide-react';
import type { Course } from '../api/types';
import { fmtPrice, plainText } from '../lib/format';
import { Badge, ProgressBar, Stars, cx } from './ui';

/** Обложка курса без картинки: цвет из фирменной палитры по id + крупная буква + геометрия.
 *  Палитра подобрана так, чтобы буква читалась и в светлой, и в тёмной теме. */
const COVERS = [
  { bg: '#3b37e6', fg: '#d7f24a', line: '#ffffff' },
  { bg: '#d7f24a', fg: '#121117', line: '#121117' },
  { bg: '#121117', fg: '#9592ff', line: '#ffffff' },
  { bg: '#ff6b4a', fg: '#121117', line: '#121117' },
  { bg: '#e8e7ff', fg: '#3b37e6', line: '#3b37e6' },
  { bg: '#1c7346', fg: '#d7f24a', line: '#ffffff' },
  { bg: '#f1c7ff', fg: '#121117', line: '#121117' },
  { bg: '#ffd84a', fg: '#121117', line: '#121117' },
];

export function Cover({ course, className }: { course: Pick<Course, 'id' | 'title'>; className?: string }) {
  const c = COVERS[Math.abs(course.id) % COVERS.length];
  const letter = course.title.trim()[0]?.toUpperCase() ?? '•';
  const shape = course.id % 3;
  return (
    <div className={cx('relative overflow-hidden', className)} style={{ background: c.bg }} aria-hidden>
      <svg className="absolute inset-0 size-full" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke={c.line} strokeOpacity="0.22" strokeWidth="0.8">
          {shape === 0 && (
            <>
              <circle cx="168" cy="22" r="58" />
              <circle cx="168" cy="22" r="36" />
              <circle cx="168" cy="22" r="14" />
            </>
          )}
          {shape === 1 && Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M${60 + i * 18} 0 L${i * 18} 120`} />)}
          {shape === 2 && (
            <>
              <rect x="118" y="-10" width="70" height="70" rx="16" transform="rotate(14 150 25)" />
              <rect x="138" y="10" width="70" height="70" rx="16" transform="rotate(14 170 45)" />
            </>
          )}
        </g>
        {/* Фирменный указатель-курсор */}
        <path d="M150 64l16 11.5-7 1 4 7.8-3.4 1.8-4-7.8-5.6 4.8z" fill={c.fg} opacity="0.9" />
      </svg>
      <span className="absolute left-5 bottom-2 font-display text-6xl font-bold leading-none tracking-[-0.04em]" style={{ color: c.fg }}>
        {letter}
      </span>
    </div>
  );
}

export function CourseCard({ course, showProgress }: { course: Course; showProgress?: boolean }) {
  const progress = course.progressPercentage ?? 0;
  return (
    <Link
      to={`/courses/${course.id}`}
      className="group flex flex-col bg-surface border border-line rounded-2xl overflow-hidden shadow-card hover:-translate-y-1 hover:shadow-pop hover:border-accent/40 transition duration-300"
    >
      <Cover course={course} className="h-36 transition duration-500 group-hover:[filter:saturate(1.15)]" />
      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center gap-2 mb-2.5 min-h-6">
          {course.category && <Badge>{course.category.name}</Badge>}
          {showProgress && progress === 100 && (
            <Badge tone="success">
              <CheckCircle2 className="size-3" /> Пройден
            </Badge>
          )}
        </div>
        <h3 className="font-bold text-[17px] leading-snug text-ink group-hover:text-accent transition line-clamp-2">{course.title}</h3>
        <p className="mt-1.5 text-sm text-muted line-clamp-2">{plainText(course.description) || 'Без описания'}</p>
        <div className="mt-auto pt-5">
          {showProgress ? (
            <div>
              <div className="flex justify-between text-xs font-semibold text-muted mb-1.5">
                <span>Прогресс</span>
                <span className="text-ink">{progress}%</span>
              </div>
              <ProgressBar value={progress} />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-muted truncate">{course.teacher?.fullName ?? 'Преподаватель'}</span>
              <span className="text-sm font-bold text-ink shrink-0">{fmtPrice(course.price)}</span>
            </div>
          )}
          {!!course.reviewCount && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <Stars value={course.averageRating ?? 0} size={12} /> {course.averageRating?.toFixed(1)} · {course.reviewCount}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

// Картинки из визуального редактора хранятся как data:image/... — разрешаем только их, не любые data:-ссылки
const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, src: [...(defaultSchema.protocols?.src ?? []), 'data'] },
};
const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,/i;
const safeUrl = (url: string) => (DATA_IMAGE.test(url) ? url : defaultUrlTransform(url));

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cx('prose prose-kursor max-w-none prose-headings:font-display prose-headings:font-semibold prose-headings:tracking-[-0.02em] prose-a:font-semibold', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeSanitize, schema]]} urlTransform={(url) => safeUrl(url)}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

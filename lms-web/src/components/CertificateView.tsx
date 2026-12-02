import { cx } from './ui';

/**
 * Сертификат в фирменном стиле — HTML-двойник PDF из certificate-service (CertificatePdfGenerator).
 * Пропорции A4 альбом; все размеры в cqw (доля ширины сертификата), поэтому одинаково выглядит
 * на телефоне, на ноутбуке и при печати. Палитра всегда «бумажная» (.theme-paper), даже в тёмной теме.
 */
export interface CertificateViewData {
  studentName: string;
  courseTitle: string;
  score: number;
  issuedAt: string;
  certificateNumber: string;
}

const dateRu = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

export function CertificateView({ data, className }: { data: CertificateViewData; className?: string }) {
  const verifyUrl = `${location.origin}/verify/${data.certificateNumber}`;
  const issued = dateRu.format(new Date(data.issuedAt)).replace(/\s*г\.$/, '');
  return (
    <div className={cx('theme-paper @container print-sheet w-full', className)}>
      <div className="relative aspect-[297/210] w-full overflow-hidden rounded-[1.6cqw] bg-bg shadow-pop">
        {/* Рамка и круги */}
        <div className="absolute inset-[2.1cqw] rounded-[2.4cqw] border border-line" aria-hidden />
        <svg className="absolute -right-[5cqw] -top-[5cqw] w-[38cqw] h-[38cqw] text-accent opacity-10" viewBox="0 0 100 100" aria-hidden>
          <g fill="none" stroke="currentColor" strokeWidth="4.4">
            <circle cx="62" cy="38" r="47" />
            <circle cx="62" cy="38" r="33" />
            <circle cx="62" cy="38" r="19" />
          </g>
        </svg>

        <div className="absolute inset-[4.3cqw] flex gap-[5cqw]">
          {/* Левая панель */}
          <div className="relative flex w-[27.5cqw] shrink-0 flex-col justify-between rounded-[2cqw] bg-ink p-[3cqw] text-bg">
            <div className="flex items-center gap-[1.4cqw]">
              <svg viewBox="0 0 32 32" className="w-[4.8cqw] h-[4.8cqw]" aria-hidden>
                <rect width="32" height="32" rx="9" fill="var(--highlight)" />
                <path d="M10 7.5 23.5 17.2l-6 .9 3.4 6.6-2.9 1.5-3.4-6.6-4.6 4.1z" fill="var(--ink)" />
              </svg>
              <span className="font-display text-[2.6cqw] font-bold tracking-[-0.03em]">
                курсор<span className="text-highlight">_</span>
              </span>
            </div>

            <div className="mx-auto grid w-[14.6cqw] h-[14.6cqw] place-items-center rounded-full bg-highlight text-on-highlight">
              <div className="grid w-[12.4cqw] h-[12.4cqw] place-items-center rounded-full border border-ink/35 text-center">
                <div>
                  <div className={cx('font-display font-bold leading-none tracking-[-0.03em]', data.score >= 100 ? 'text-[2.7cqw]' : 'text-[3.6cqw]')}>{data.score}%</div>
                  <div className="mt-[0.5cqw] text-[0.9cqw] font-bold uppercase tracking-[0.15em]">результат теста</div>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[1cqw] font-bold uppercase tracking-[0.2em] text-highlight">Тренажёр программирования</div>
              <div className="mt-[0.5cqw] text-[1.1cqw] opacity-60">Задачи с автопроверкой кода</div>
            </div>
          </div>

          {/* Основная часть */}
          <div className="flex min-w-0 flex-1 flex-col pt-[3cqw] pb-[0.6cqw]">
            <div className="text-[1.3cqw] font-bold uppercase tracking-[0.3em] text-accent">Сертификат</div>
            <div className="mt-[0.4cqw] text-[1.45cqw] text-muted">о прохождении курса</div>

            <div className="mt-[5cqw] text-[1.45cqw] text-muted">Настоящим подтверждается, что</div>
            <div className="mt-[1.2cqw] font-display text-[3.9cqw] font-bold leading-[1.1] tracking-[-0.035em] [overflow-wrap:anywhere]">
              <span className="[background:linear-gradient(transparent_52%,var(--highlight)_52%,var(--highlight)_92%,transparent_92%)] [box-decoration-break:clone] px-[0.4cqw]">
                {data.studentName}
              </span>
            </div>
            <div className="mt-[2.4cqw] text-[1.45cqw] text-muted">успешно прошёл(а) курс</div>
            <div className="mt-[0.6cqw] line-clamp-2 font-display text-[2.3cqw] font-semibold leading-[1.2] tracking-[-0.02em]">«{data.courseTitle}»</div>

            <div className="mt-auto">
              <div className="flex gap-[5cqw] border-t border-line pt-[1.8cqw]">
                <div>
                  <div className="text-[0.9cqw] font-bold uppercase tracking-[0.18em] text-muted">Дата выдачи</div>
                  <div className="mt-[0.4cqw] text-[1.5cqw] font-bold">{issued}</div>
                </div>
                <div className="min-w-0">
                  <div className="text-[0.9cqw] font-bold uppercase tracking-[0.18em] text-muted">Номер сертификата</div>
                  <div className="mt-[0.4cqw] font-mono text-[1.5cqw] font-bold break-all">{data.certificateNumber}</div>
                </div>
              </div>
              <div className="mt-[2cqw] text-[1cqw] text-accent break-all">Проверить подлинность: {verifyUrl}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

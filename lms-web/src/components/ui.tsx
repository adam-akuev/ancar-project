import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { AlertTriangle, Loader2, Star, X } from 'lucide-react';
import { create } from 'zustand';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ---------------- Button ---------------- */
type Variant = 'primary' | 'accent' | 'highlight' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-bg hover:bg-accent hover:text-on-accent',
  accent: 'bg-accent text-on-accent hover:brightness-110 shadow-[0_8px_24px_-10px_var(--accent)]',
  highlight: 'bg-highlight text-on-highlight hover:brightness-95',
  secondary: 'bg-surface text-ink border border-line hover:bg-surface-2',
  ghost: 'text-muted hover:text-ink hover:bg-surface-2',
  danger: 'bg-danger-soft text-danger hover:brightness-95',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-[15px] gap-2 rounded-xl',
};
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cx(
    'inline-flex items-center justify-center font-semibold whitespace-nowrap transition duration-200 select-none active:scale-[0.98]',
    'disabled:opacity-50 disabled:pointer-events-none',
    variants[variant],
    sizes[size],
    extra,
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, loading, icon, className, children, disabled, type = 'button', ...rest }, ref) => (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  ),
);

export const ButtonLink = ({ variant, size, className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) => (
  <Link className={buttonClass(variant, size, className)} {...rest} />
);

/* ---------------- Form fields ---------------- */
const fieldBase =
  'w-full bg-surface border border-line rounded-xl px-3.5 text-sm text-ink placeholder:text-faint transition ' +
  'hover:border-faint focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15 disabled:opacity-60';

export function Field({ label, hint, error, children, htmlFor }: { label?: string; hint?: string; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-ink">
          {label}
        </label>
      )}
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string | null };
export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, hint, error, className, id, ...rest }, ref) => {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid}>
      <input ref={ref} id={fid} aria-invalid={!!error} className={cx(fieldBase, 'h-11', error && 'border-danger', className)} {...rest} />
    </Field>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string; error?: string | null };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ label, hint, error, className, id, ...rest }, ref) => {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid}>
      <textarea ref={ref} id={fid} className={cx(fieldBase, 'py-3 leading-relaxed resize-y min-h-24', className)} {...rest} />
    </Field>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: string };
export const Select = ({ label, hint, className, id, children, ...rest }: SelectProps) => {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} htmlFor={fid}>
      <select id={fid} className={cx(fieldBase, 'h-11 pr-8', className)} {...rest}>
        {children}
      </select>
    </Field>
  );
};

/* ---------------- Surfaces ---------------- */
export const Card = ({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cx('bg-surface border border-line rounded-2xl shadow-card', className)} {...rest}>
    {children}
  </div>
);

export const Badge = ({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'accent' | 'highlight' | 'success' | 'danger'; children: ReactNode; className?: string }) => {
  const t = {
    neutral: 'bg-surface-2 text-muted',
    highlight: 'bg-highlight text-on-highlight',
    accent: 'bg-accent-soft text-accent',
    success: 'bg-success-soft text-success',
    danger: 'bg-danger-soft text-danger',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-xs font-semibold', t, className)}>{children}</span>;
};

export const Skeleton = ({ className }: { className?: string }) => <div className={cx('animate-pulse rounded-xl bg-surface-2', className)} />;

export const Spinner = ({ label = 'Загрузка…' }: { label?: string }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-muted text-sm">
    <Loader2 className="size-4 animate-spin" /> {label}
  </div>
);

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-14 px-6">
      {icon && <div className="mb-4 grid place-items-center size-12 rounded-2xl bg-surface-2 text-muted">{icon}</div>}
      <h3 className="font-bold text-ink">{title}</h3>
      {text && <p className="mt-1.5 text-sm text-muted max-w-sm">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={<AlertTriangle className="size-5" />}
      title="Не удалось загрузить"
      text={text}
      action={onRetry && <Button variant="secondary" onClick={onRetry}>Повторить</Button>}
    />
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between mb-8">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-accent">{eyebrow}</div>}
        <h1 className="text-[26px] sm:text-[34px] leading-[1.1] text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-muted max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cx('h-2 w-full rounded-full bg-surface-2 overflow-hidden', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-all duration-500', v === 100 ? 'bg-success' : 'bg-accent')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Stars({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label={`Оценка ${value} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const filled = i <= Math.round(value);
        const star = <Star width={size} height={size} className={filled ? 'fill-accent text-accent' : 'text-faint'} />;
        return onChange ? (
          <button key={i} type="button" role="radio" aria-checked={i === value} aria-label={`${i}`} onClick={() => onChange(i)} className="p-0.5 hover:scale-110 transition">
            {star}
          </button>
        ) : (
          <span key={i}>{star}</span>
        );
      })}
    </div>
  );
}

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  const initials = (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  return (
    <div className={cx('grid place-items-center rounded-full bg-accent-soft text-accent font-bold shrink-0', className ?? 'size-9 text-sm')}>{initials || '?'}</div>
  );
}

/* ---------------- Modal ---------------- */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    // Запоминаем, откуда открыли, чтобы вернуть туда фокус после закрытия
    const opener = document.activeElement as HTMLElement | null;
    const list = () => Array.from(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null);
    // Первый фокус — первое поле формы, иначе первая кнопка после «Закрыть»
    const first = list().find((el) => !el.dataset.modalClose) ?? list()[0];
    first?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab') return;
      const els = list();
      if (!els.length) return;
      const a = els[0], z = els[els.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[3px]" onClick={onClose} />
      <div ref={panel} className={cx('relative w-full bg-surface border border-line shadow-pop rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col animate-rise', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="text-lg">{title}</h2>
          <button onClick={onClose} data-modal-close="true" className="p-2 -mr-2 rounded-lg text-muted hover:bg-surface-2" aria-label="Закрыть">
            <X className="size-4" />
          </button>
        </div>
        <div className="px-6 pb-6 overflow-y-auto">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-line flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Toasts ---------------- */
interface Toast { id: number; text: string; tone: 'success' | 'error' | 'info' }
const useToasts = create<{ items: Toast[]; push: (t: Omit<Toast, 'id'>) => void; drop: (id: number) => void }>((set) => ({
  items: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ items: [...s.items.slice(-2), { ...t, id }] }));
    setTimeout(() => set((s) => ({ items: s.items.filter((x) => x.id !== id) })), 4000);
  },
  drop: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
}));

export const toast = {
  success: (text: string) => useToasts.getState().push({ text, tone: 'success' }),
  error: (text: string) => useToasts.getState().push({ text, tone: 'error' }),
  info: (text: string) => useToasts.getState().push({ text, tone: 'info' }),
};

export function Toaster() {
  const { items, drop } = useToasts();
  return (
    <div className="fixed z-[60] bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[min(92vw,420px)]">
      {items.map((t) => (
        <button
          key={t.id}
          // Ошибки объявляются сразу (alert), остальное — вежливо (status)
          role={t.tone === 'error' ? 'alert' : 'status'}
          onClick={() => drop(t.id)}
          className={cx(
            'animate-rise text-left px-4 py-3 rounded-2xl text-sm font-medium shadow-card border',
            t.tone === 'success' && 'bg-success-soft text-success border-success/20',
            t.tone === 'error' && 'bg-danger-soft text-danger border-danger/20',
            t.tone === 'info' && 'bg-surface text-ink border-line',
          )}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Confirm ----------------
   Замена window.confirm: та же модалка, что и везде, в стиле продукта.
   const ok = await confirmDialog({ title: 'Удалить урок?', danger: true }) */
interface ConfirmOptions { title: string; text?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean }
const useConfirm = create<{ req: (ConfirmOptions & { resolve: (v: boolean) => void }) | null; set: (r: (ConfirmOptions & { resolve: (v: boolean) => void }) | null) => void }>((set) => ({
  req: null,
  set: (req) => set({ req }),
}));

export const confirmDialog = (o: ConfirmOptions) =>
  new Promise<boolean>((resolve) => {
    useConfirm.getState().req?.resolve(false);
    useConfirm.getState().set({ ...o, resolve });
  });

export function ConfirmHost() {
  const { req, set } = useConfirm();
  const done = (v: boolean) => {
    req?.resolve(v);
    set(null);
  };
  return (
    <Modal
      open={!!req}
      onClose={() => done(false)}
      title={req?.title ?? ''}
      footer={
        <>
          <Button variant="secondary" onClick={() => done(false)}>{req?.cancelLabel ?? 'Отмена'}</Button>
          <Button variant={req?.danger ? 'danger' : 'primary'} onClick={() => done(true)}>{req?.confirmLabel ?? 'Подтвердить'}</Button>
        </>
      }
    >
      {req?.text && <div className="text-sm text-muted leading-relaxed">{req.text}</div>}
    </Modal>
  );
}

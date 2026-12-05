import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  Inbox,
  Loader2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cx } from '../../utils/format';

const ALERT_TONES = {
  info: {
    wrap: 'border-brand-200 bg-brand-50/80 text-brand-950',
    icon: Info,
    iconClass: 'text-brand-600',
  },
  success: {
    wrap: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
  },
  warning: {
    wrap: 'border-amber-200 bg-amber-50/85 text-amber-950',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
  danger: {
    wrap: 'border-rose-300 bg-rose-50 text-rose-950',
    icon: AlertOctagon,
    iconClass: 'text-rose-600',
  },
  neutral: {
    wrap: 'border-slate-200 bg-slate-50 text-ink',
    icon: Info,
    iconClass: 'text-ink-mute',
  },
};

export function Alert({ tone = 'info', title, children, action, className = '', icon: CustomIcon }) {
  const config = ALERT_TONES[tone] || ALERT_TONES.info;
  const Icon = CustomIcon || config.icon;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-xl border p-4', config.wrap, className)}>
      <Icon aria-hidden="true" className={cx('mt-0.5 h-5 w-5 shrink-0', config.iconClass)} />
      <div className="min-w-0 flex-1 text-sm leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx(title && 'mt-1', 'leading-relaxed')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

const BADGE_TONES = {
  neutral: 'bg-slate-100 text-slate-700',
  info: 'bg-brand-50 text-brand-800',
  success: 'bg-emerald-50 text-emerald-800',
  warning: 'bg-amber-100 text-amber-900',
  danger: 'bg-rose-100 text-rose-800',
  teal: 'bg-teal-50 text-teal-800',
  purple: 'bg-violet-50 text-violet-800',
};

export function Badge({ tone = 'neutral', children, dot = false, className = '' }) {
  return (
    <span className={cx('chip', BADGE_TONES[tone] || BADGE_TONES.neutral, className)}>
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading', className = '' }) {
  return (
    <span className={cx('inline-flex items-center gap-2 text-sm text-ink-mute', className)} role="status">
      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-brand-600" />
      <span>{label}</span>
    </span>
  );
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 aria-hidden="true" className="h-7 w-7 animate-spin text-brand-600" />
        <p className="text-sm text-ink-mute" role="status">
          {label}
        </p>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-mute">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={cx('skeleton', className)} />;
}

const STAT_TONES = {
  brand: 'bg-brand-50 text-brand-700',
  teal: 'bg-teal-50 text-teal-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  slate: 'bg-slate-100 text-slate-600',
};

export function StatCard({ label, value, note, icon: Icon, tone = 'brand', to, className = '' }) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-ink-mute">{label}</p>
        {Icon && (
          <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', STAT_TONES[tone] || STAT_TONES.brand)}>
            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      {note && <p className="mt-1 text-xs leading-relaxed text-ink-mute">{note}</p>}
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className={cx('card block p-5 transition hover:border-brand-200 hover:shadow-lift', className)}
      >
        {content}
      </Link>
    );
  }
  return <div className={cx('card p-5', className)}>{content}</div>;
}

export function ProgressBar({ value = 0, tone = 'brand', label, className = '' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const colors = {
    brand: 'bg-brand-600',
    teal: 'bg-teal-600',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    emerald: 'bg-emerald-500',
  };
  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex justify-between text-xs text-ink-mute">
          <span>{label}</span>
          <span className="font-medium text-ink-soft">{clamped}%</span>
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={cx('h-full rounded-full transition-all', colors[tone] || colors.brand)} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const closeRef = useRef(null);
  // Callers pass a new onClose function on every render; keep the listener
  // wired to the latest one without re-running the focus effect below.
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', handleKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Focus the close button once, when the dialog opens. Doing this on every
    // render stole focus from form fields after a single keystroke.
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = original;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/45 backdrop-blur-[2px]"
        tabIndex={-1}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-lift sm:rounded-2xl',
          { sm: 'sm:max-w-md', md: 'sm:max-w-2xl', lg: 'sm:max-w-4xl' }[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-ink">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-ink-mute">{description}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-mute transition hover:bg-slate-100 hover:text-ink focus-visible:ring-2"
            aria-label="Close"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

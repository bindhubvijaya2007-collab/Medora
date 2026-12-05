import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cx } from '../../utils/format';

export default function PageHeader({ eyebrow, title, description, actions, backTo, backLabel, className = '' }) {
  return (
    <header className={cx('mb-6', className)}>
      {backTo && (
        <Link
          to={backTo}
          className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-mute transition hover:text-brand-700"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {backLabel || 'Back'}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
          {description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-mute">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

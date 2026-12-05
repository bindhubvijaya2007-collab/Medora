import { cx } from '../../utils/format';

export function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return (
    <Tag className={cx('card', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, icon: Icon, action, className = '', titleAs: Title = 'h2' }) {
  return (
    <div className={cx('card-header', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <Title className="text-[15px] font-semibold leading-snug text-ink">{title}</Title>
          {description && <p className="mt-0.5 text-[13px] leading-snug text-ink-mute">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ children, className = '' }) {
  return <div className={cx('p-5 sm:p-6', className)}>{children}</div>;
}

export function SectionTitle({ eyebrow, title, description, action, className = '' }) {
  return (
    <div className={cx('flex flex-wrap items-end justify-between gap-4', className)}>
      <div>
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">{eyebrow}</p>
        )}
        <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h2>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-mute">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export default Card;

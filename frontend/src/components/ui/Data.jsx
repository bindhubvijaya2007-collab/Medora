import { cx } from '../../utils/format';
import { EmptyState } from './Feedback';

export function DataTable({ columns, rows, emptyTitle = 'No entries', emptyDescription, caption, className = '' }) {
  if (!rows || rows.length === 0) {
    return (
      <div className={cx('card', className)}>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }
  return (
    <div className={cx('table-wrap rounded-xl border border-slate-200', className)}>
      <table className="table-base">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.className}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || index}>
              {columns.map((column) => (
                <td key={column.key} className={column.className}>
                  {column.render ? column.render(row, index) : row[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tabs({ items, value, onChange, className = '', ariaLabel = 'Sections' }) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <div role="tablist" aria-label={ariaLabel} className="flex min-w-max gap-1 rounded-xl bg-slate-100 p-1">
        {items.map((item) => {
          const active = item.id === value;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={cx(
                'inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-[13px] font-medium transition focus-visible:ring-2 focus-visible:ring-brand-500',
                active ? 'bg-white text-ink shadow-sm' : 'text-ink-mute hover:text-ink'
              )}
            >
              {Icon && <Icon aria-hidden="true" className="h-4 w-4" />}
              {item.label}
              {typeof item.count === 'number' && (
                <span
                  className={cx(
                    'rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                    active ? 'bg-brand-50 text-brand-700' : 'bg-slate-200 text-slate-600'
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DefinitionList({ items, columns = 2, className = '' }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-4 sm:grid-cols-2', columns === 3 && 'lg:grid-cols-3', className)}>
      {items.map((item) => (
        <div key={item.label} className={cx(item.full && 'sm:col-span-2 lg:col-span-3')}>
          <dt className="text-xs font-medium uppercase tracking-wide text-ink-mute">{item.label}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-ink">{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Timeline({ items, className = '' }) {
  if (!items.length) return null;
  return (
    <ol className={cx('relative space-y-5 border-l border-slate-200 pl-6', className)}>
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            className={cx(
              'absolute -left-[31px] top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-white',
              item.tone === 'danger'
                ? 'bg-rose-500'
                : item.tone === 'warning'
                  ? 'bg-amber-500'
                  : item.tone === 'success'
                    ? 'bg-emerald-500'
                    : 'bg-brand-500'
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-ink">{item.title}</p>
            <p className="text-xs text-ink-mute">{item.meta}</p>
          </div>
          {item.description && <p className="mt-1 text-sm leading-relaxed text-ink-mute">{item.description}</p>}
          {item.children}
        </li>
      ))}
    </ol>
  );
}

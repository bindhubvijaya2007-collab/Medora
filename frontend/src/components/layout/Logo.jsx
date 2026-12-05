import { Link } from 'react-router-dom';
import { cx } from '../../utils/format';

export default function Logo({ to = '/', compact = false, light = false, className = '' }) {
  return (
    <Link
      to={to}
      className={cx('group inline-flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-brand-500', className)}
      aria-label="MEDORA home"
    >
      <img src="/medora-mark.svg" alt="" className="h-9 w-9 shrink-0" width="36" height="36" />
      {!compact && (
        <span className="leading-none">
          <span
            className={cx(
              'block text-[17px] font-extrabold tracking-[0.16em]',
              light ? 'text-white' : 'text-ink'
            )}
          >
            MEDORA
          </span>
          <span className={cx('mt-1 block text-[10px] font-medium tracking-wide', light ? 'text-white/70' : 'text-ink-mute')}>
            Medicine safety
          </span>
        </span>
      )}
    </Link>
  );
}

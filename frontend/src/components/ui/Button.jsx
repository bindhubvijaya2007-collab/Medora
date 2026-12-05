import { Loader2 } from 'lucide-react';
import { cx } from '../../utils/format';

export const buttonStyles = ({ variant = 'primary', size = 'md', fullWidth = false, className = '' } = {}) =>
  cx(
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55',
    {
      primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800',
      secondary: 'border border-slate-300 bg-white text-ink shadow-sm hover:border-slate-400 hover:bg-slate-50',
      teal: 'bg-teal-600 text-white shadow-sm hover:bg-teal-700',
      subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
      ghost: 'text-ink-soft hover:bg-slate-100 hover:text-ink',
      danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700',
      'danger-ghost': 'text-rose-700 hover:bg-rose-50',
    }[variant],
    {
      sm: 'h-9 px-3 text-[13px]',
      md: 'h-11 px-4 text-sm',
      lg: 'h-12 px-5 text-[15px]',
      icon: 'h-10 w-10',
    }[size],
    fullWidth && 'w-full',
    className
  );

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  disabled = false,
  icon: Icon,
  className = '',
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonStyles({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? (
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
      ) : (
        Icon && <Icon aria-hidden="true" className="h-4 w-4" />
      )}
      {children}
    </button>
  );
}

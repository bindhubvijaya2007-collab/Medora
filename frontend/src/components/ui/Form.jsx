import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff, ChevronDown } from 'lucide-react';
import { cx } from '../../utils/format';

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  optionalLabel,
  children,
  className = '',
}) {
  const generatedId = useId();
  const id = htmlFor || generatedId;
  return (
    <div className={cx('w-full', className)}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
          {required ? (
            <span className="ml-1 text-rose-600" aria-hidden="true">
              *
            </span>
          ) : (
            optionalLabel && (
              <span className="ml-1.5 text-xs font-normal text-ink-mute">({optionalLabel})</span>
            )
          )}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-medium text-rose-700">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="hint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export const Input = forwardRef(function Input({ className = '', error = false, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={cx('input', error && 'input-error', className)}
      aria-invalid={error || undefined}
      {...rest}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', error = false, rows = 4, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cx('input min-h-[96px] resize-y', error && 'input-error', className)}
      aria-invalid={error || undefined}
      {...rest}
    />
  );
});

export const Select = forwardRef(function Select({ className = '', error = false, children, ...rest }, ref) {
  return (
    <div className="relative">
      <select
        ref={ref}
        className={cx('input appearance-none pr-10', error && 'input-error', className)}
        aria-invalid={error || undefined}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
      />
    </div>
  );
});

export function PasswordInput({ className = '', error = false, showLabel = 'Show password', hideLabel = 'Hide password', ...rest }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        className={cx('pr-12', className)}
        error={error}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-mute transition hover:bg-slate-100 hover:text-ink focus-visible:ring-2"
      >
        {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function Checkbox({ label, description, id, className = '', ...rest }) {
  const generatedId = useId();
  const checkboxId = id || generatedId;
  return (
    <div className={cx('flex items-start gap-3', className)}>
      <input
        id={checkboxId}
        type="checkbox"
        className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
        {...rest}
      />
      <div className="min-w-0">
        <label htmlFor={checkboxId} className="cursor-pointer text-sm leading-snug text-ink-soft">
          {label}
        </label>
        {description && <p className="mt-0.5 text-xs leading-snug text-ink-mute">{description}</p>}
      </div>
    </div>
  );
}

export function Toggle({ label, checked = false, onChange, id, disabled = false, className = '' }) {
  const generatedId = useId();
  const toggleId = id || generatedId;
  return (
    <label
      htmlFor={toggleId}
      className={cx('flex cursor-pointer items-center justify-between gap-4', disabled && 'cursor-not-allowed', className)}
    >
      {label && <span className="text-sm leading-snug text-ink-soft">{label}</span>}
      <span
        className={cx(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition',
          checked ? 'bg-brand-600' : 'bg-slate-300',
          disabled && 'opacity-60'
        )}
      >
        <input
          id={toggleId}
          type="checkbox"
          role="switch"
          className="sr-only"
          checked={checked}
          onChange={onChange}
          disabled={disabled}
        />
        <span
          aria-hidden="true"
          className={cx(
            'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5'
          )}
        />
      </span>
    </label>
  );
}

export default Field;

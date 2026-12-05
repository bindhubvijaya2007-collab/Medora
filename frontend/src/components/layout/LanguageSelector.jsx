import { Globe2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { cx } from '../../utils/format';

export default function LanguageSelector({ variant = 'light', className = '', id = 'language-selector' }) {
  const { language, languages, setLanguage, t, meta } = useI18n();

  return (
    <div className={cx('relative inline-flex items-center', className)}>
      <Globe2
        aria-hidden="true"
        className={cx(
          'pointer-events-none absolute left-2.5 h-4 w-4',
          variant === 'dark' ? 'text-white/80' : 'text-ink-mute'
        )}
      />
      <label htmlFor={id} className="sr-only">
        {t('common.selectLanguage')}
      </label>
      <select
        id={id}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
        aria-label={`${t('common.selectLanguage')} — ${meta.english}`}
        className={cx(
          'h-9 cursor-pointer appearance-none rounded-lg border pl-8 pr-7 text-[13px] font-medium outline-none transition focus-visible:ring-2',
          variant === 'dark'
            ? 'border-white/25 bg-white/10 text-white hover:bg-white/15 focus-visible:ring-white/60'
            : 'border-slate-300 bg-white text-ink-soft hover:border-slate-400 focus-visible:ring-brand-500'
        )}
      >
        {languages.map((item) => (
          <option key={item.code} value={item.code} className="text-ink">
            {item.label}
            {!item.medicallyVerified ? ' ·' : ''}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className={cx(
          'pointer-events-none absolute right-2 h-2.5 w-2.5',
          variant === 'dark' ? 'fill-white/80' : 'fill-ink-mute'
        )}
      >
        <path d="M2 4l4 4 4-4z" />
      </svg>
    </div>
  );
}

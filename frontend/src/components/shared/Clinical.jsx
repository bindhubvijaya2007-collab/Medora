import { FlaskConical, Info, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Badge } from '../ui/Feedback';
import { cx, toneForSeverity } from '../../utils/format';

/** Persistent, clearly worded marker for the demo data layer. */
export function DemoNotice({ compact = false, className = '' }) {
  const { t } = useI18n();
  if (compact) {
    return (
      <Badge tone="purple" className={className}>
        <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
        {t('common.demoData')}
      </Badge>
    );
  }
  return (
    <div className={cx('flex items-start gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3', className)}>
      <FlaskConical aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
      <p className="text-xs leading-relaxed text-violet-950">
        <span className="font-semibold">{t('common.demoData')}. </span>
        {t('common.demoDataNote')}
      </p>
    </div>
  );
}

const SEVERITY_LABELS = {
  major: 'interaction.severityMajor',
  serious: 'interaction.severityMajor',
  severe: 'allergy.severe',
  moderate: 'interaction.severityModerate',
  minor: 'interaction.severityMinor',
  mild: 'allergy.mild',
  none: 'interaction.severityNone',
  unknown: 'common.unknown',
};

export function SeverityBadge({ severity, className = '' }) {
  const { t } = useI18n();
  const label = t(SEVERITY_LABELS[severity] || 'common.unknown');
  return (
    <Badge tone={toneForSeverity(severity)} dot className={className}>
      {label}
    </Badge>
  );
}

/**
 * Localised safety copy plus the authoritative English wording. Clinical
 * meaning is never left to an unverified translation alone.
 */
export function SafetyCallout({ title, children, english, tone = 'danger', className = '' }) {
  const { language, t } = useI18n();
  const tones = {
    danger: 'border-rose-300 bg-rose-50 text-rose-950',
    warning: 'border-amber-300 bg-amber-50 text-amber-950',
    info: 'border-brand-200 bg-brand-50 text-brand-950',
  };
  return (
    <div className={cx('rounded-xl border p-4', tones[tone] || tones.info, className)} role={tone === 'danger' ? 'alert' : 'status'}>
      <div className="flex items-start gap-3">
        <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 space-y-1 text-sm leading-relaxed">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div>{children}</div>}
          {english && language !== 'en' && (
            <div className="mt-2 border-t border-current/15 pt-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70">{t('common.englishOriginal')}</p>
              <p lang="en" dir="ltr" className="clinical-term mt-0.5 text-[13px] leading-relaxed">
                {english}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SourceLine({ source, updated, className = '' }) {
  const { t, language, meta } = useI18n();
  if (!source) return null;
  return (
    <p className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-relaxed text-ink-mute', className)}>
      <Info aria-hidden="true" className="h-3.5 w-3.5" />
      <span>
        {t('common.source')}: <span className="clinical-term">{source}</span>
      </span>
      {updated && (
        <span>
          · {t('common.lastUpdated')}: {new Date(updated).toLocaleDateString(meta.locale)}
        </span>
      )}
      {language !== 'en' && <span className="text-amber-700">· {t('common.notVerified')}</span>}
    </p>
  );
}

const ORIGIN_MAP = {
  automated: { label: 'reports.labels.automated', tone: 'purple', icon: FlaskConical },
  user: { label: 'reports.labels.userEntered', tone: 'info', icon: Users },
  imported: { label: 'reports.labels.imported', tone: 'neutral', icon: Info },
  clinician: { label: 'reports.labels.clinician', tone: 'success', icon: ShieldCheck },
};

export function DataOriginBadge({ origin = 'user', className = '' }) {
  const { t } = useI18n();
  const config = ORIGIN_MAP[origin] || ORIGIN_MAP.user;
  const Icon = config.icon;
  return (
    <Badge tone={config.tone} className={className}>
      <Icon aria-hidden="true" className="h-3 w-3" />
      {t(config.label)}
    </Badge>
  );
}

export function MedicineSelect({
  medicines = [],
  value,
  onChange,
  excludeIds = [],
  placeholder,
  id,
  className = '',
}) {
  const { t, language } = useI18n();
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cx('input', className)}
    >
      <option value="">{placeholder || t('interaction.addMedicine')}</option>
      {medicines
        .filter((medicine) => !excludeIds.includes(medicine.id))
        .map((medicine) => {
          const local = language !== 'en' ? medicine.localNames?.[language] : null;
          return (
            <option key={medicine.id} value={medicine.id}>
              {medicine.brand} — {medicine.name}
              {local ? ` (${local})` : ''} · {medicine.strength}
            </option>
          );
        })}
    </select>
  );
}

export function DisclaimerNote({ className = '' }) {
  const { t } = useI18n();
  return (
    <p className={cx('flex items-start gap-2 text-xs leading-relaxed text-ink-mute', className)}>
      <ShieldAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-mute" />
      {t('common.disclaimerShort')}
    </p>
  );
}

export function VerifiedBadge({ verified, className = '' }) {
  const { t } = useI18n();
  return (
    <Badge tone={verified ? 'success' : 'warning'} className={className}>
      {verified ? <ShieldCheck aria-hidden="true" className="h-3 w-3" /> : <ShieldAlert aria-hidden="true" className="h-3 w-3" />}
      {verified ? t('roles.verified') : t('roles.pendingVerification')}
    </Badge>
  );
}

import { CalendarDays, Mail } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Alert } from '../../components/ui';

function LegalLayout({ titleKey, introKey, bodyKey, points, tone = 'info' }) {
  const { t } = useI18n();
  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || 'support@medora.example';

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{t('footer.legal')}</p>
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t(titleKey)}</h1>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-mute">
        <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
        {t('legal.lastUpdated')}: 1 December 2026
      </p>

      <div className="prose-sm mt-8 space-y-6">
        <p className="text-[15px] leading-relaxed text-ink-soft">{t(introKey)}</p>

        <Alert tone={tone}>
          <p className="text-[13px] leading-relaxed">{t(bodyKey)}</p>
        </Alert>

        <section>
          <h2 className="text-lg font-semibold text-ink">{t('legal.privacyPoints')}</h2>
          <ul className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-ink-soft">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                {point}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Mail aria-hidden="true" className="h-4 w-4 text-ink-mute" />
            {t('legal.contact')}
          </h2>
          <a href={`mailto:${supportEmail}`} className="link mt-1.5 inline-block text-sm">
            {supportEmail}
          </a>
          <p className="mt-2 text-xs leading-relaxed text-ink-mute">{t('help.contactNote')}</p>
        </section>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { t } = useI18n();
  return (
    <LegalLayout
      titleKey="legal.privacyTitle"
      introKey="legal.privacyIntro"
      bodyKey="legal.privacyBody"
      points={[
        'Health information is used only to provide the features you request.',
        'Records are private to you and to professionals you explicitly share them with.',
        'Administrators see platform operations and aggregated counts, not your clinical record.',
        'Downloaded offline records stay in this browser on this device, not in a public cache.',
        'You can export your data or request deletion, subject to legal retention requirements.',
        t('common.demoDataNote'),
      ]}
    />
  );
}

export function TermsPage() {
  const { t } = useI18n();
  return (
    <LegalLayout
      titleKey="legal.termsTitle"
      introKey="legal.termsIntro"
      bodyKey="legal.termsBody"
      points={[
        'You are responsible for the accuracy of information you enter.',
        'Professional verification is granted only by MEDORA administrators.',
        'Automated findings are decision support, not a diagnosis or prescription.',
        'Do not use MEDORA for emergencies; contact emergency services instead.',
        'Sharing a report requires your explicit consent for that professional.',
        'This is a Phase 1 prototype. Features and availability may change.',
      ]}
    />
  );
}

export function DisclaimerPage() {
  const { t } = useI18n();
  return (
    <LegalLayout
      titleKey="legal.disclaimerTitle"
      introKey="legal.disclaimerIntro"
      bodyKey="legal.disclaimerBody"
      tone="warning"
      points={[
        'MEDORA does not diagnose disease, prescribe treatment or provide emergency care.',
        'Allergy and interaction results depend on incomplete data and recorded history.',
        'A missing match does not prove that a medicine is safe for you.',
        'Never stop, combine, change doses or reschedule a prescribed medicine based only on an automated result.',
        'Duplicated ingredients may be intentional in some treatment plans; ask a professional before changing anything.',
        'Symptom screening cannot reliably predict or exclude every condition before clinical evaluation.',
      ]}
    />
  );
}

export default LegalLayout;

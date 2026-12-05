import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, ChevronDown, LifeBuoy, Mail, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Alert, Badge, Card, CardBody } from '../../components/ui';

const FAQS = [
  ['help.q1', 'help.a1'],
  ['help.q2', 'help.a2'],
  ['help.q3', 'help.a3'],
  ['help.q4', 'help.a4'],
  ['help.q5', 'help.a5'],
  ['help.q6', 'help.a6'],
];

const GUIDES = [
  ['help.guideAllergy', 'help.guideAllergyBody'],
  ['help.guideInteraction', 'help.guideInteractionBody'],
  ['help.guidePharmacy', 'help.guidePharmacyBody'],
  ['help.guideOffline', 'help.guideOfflineBody'],
];

export default function HelpPage() {
  const { t } = useI18n();
  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL || 'support@medora.example';

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{t('common.help')}</p>
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t('help.title')}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-mute">{t('help.subtitle')}</p>

      <Alert tone="danger" className="mt-8" title={t('help.emergencyNote')} icon={AlertTriangle}>
        <p className="text-[13px]">
          MEDORA does not provide emergency triage. In India call <strong>108</strong> for an ambulance or go to the nearest emergency department.
        </p>
      </Alert>

      <section id="guides" className="mt-12 scroll-mt-24">
        <div className="mb-5 flex items-center gap-2">
          <BookOpen aria-hidden="true" className="h-5 w-5 text-brand-700" />
          <h2 className="text-xl font-semibold text-ink">{t('help.guides')}</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {GUIDES.map(([title, body]) => (
            <Card key={title}>
              <CardBody>
                <h3 className="text-sm font-semibold text-ink">{t(title)}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-mute">{t(body)}</p>
              </CardBody>
            </Card>
          ))}
        </div>
      </section>

      <section id="faq" className="mt-12 scroll-mt-24">
        <h2 className="mb-4 text-xl font-semibold text-ink">{t('help.faq')}</h2>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {FAQS.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-medium text-ink transition hover:bg-slate-50 focus-visible:ring-2">
                {t(question)}
                <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-mute transition group-open:rotate-180" />
              </summary>
              <div className="px-5 pb-4 text-[13px] leading-relaxed text-ink-mute">{t(answer)}</div>
            </details>
          ))}
        </div>
      </section>

      <section id="contact" className="mt-12 scroll-mt-24">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <LifeBuoy aria-hidden="true" className="h-5 w-5 text-teal-700" />
                <h2 className="text-lg font-semibold text-ink">{t('help.contact')}</h2>
              </div>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-ink-mute">{t('help.contactNote')}</p>
              <a href={`mailto:${supportEmail}`} className="link mt-3 inline-flex items-center gap-1.5 text-sm">
                <Mail aria-hidden="true" className="h-4 w-4" />
                {supportEmail}
              </a>
            </div>
            <Badge tone="purple">{t('common.thisPhase')}</Badge>
          </div>
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <div className="flex items-center gap-2 text-amber-950">
          <ShieldAlert aria-hidden="true" className="h-5 w-5" />
          <h2 className="text-base font-semibold">{t('help.disclaimer')}</h2>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-amber-950/90">{t('landing.safetyBody')}</p>
        <Link to="/disclaimer" className="mt-3 inline-block text-[13px] font-semibold text-amber-950 underline underline-offset-4">
          {t('footer.disclaimer')}
        </Link>
      </section>
    </div>
  );
}

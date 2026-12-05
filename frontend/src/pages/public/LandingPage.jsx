import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CloudOff,
  FileText,
  GitCompareArrows,
  Languages,
  Layers,
  MapPin,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Users,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button } from '../../components/ui';
import { SeverityBadge } from '../../components/shared/Clinical';

const FEATURES = [
  { icon: Pill, title: 'landing.feature1Title', body: 'landing.feature1Body', tone: 'bg-brand-50 text-brand-700' },
  { icon: GitCompareArrows, title: 'landing.feature2Title', body: 'landing.feature2Body', tone: 'bg-teal-50 text-teal-700' },
  { icon: Layers, title: 'landing.feature3Title', body: 'landing.feature3Body', tone: 'bg-violet-50 text-violet-700' },
  { icon: Stethoscope, title: 'landing.feature4Title', body: 'landing.feature4Body', tone: 'bg-amber-50 text-amber-700' },
  { icon: MapPin, title: 'landing.feature5Title', body: 'landing.feature5Body', tone: 'bg-sky-50 text-sky-700' },
  { icon: CloudOff, title: 'landing.feature6Title', body: 'landing.feature6Body', tone: 'bg-emerald-50 text-emerald-700' },
];

export default function LandingPage() {
  const { t, languages, meta } = useI18n();
  const { user, homePath } = useAuth();

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-brand-50/80 via-white to-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_10%_0%,rgba(51,118,247,0.12),transparent_40%),radial-gradient(circle_at_90%_20%,rgba(22,159,153,0.12),transparent_35%)]"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <Badge tone="brand" className="mb-5 bg-white text-brand-800 ring-1 ring-brand-200">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              {t('landing.badge')}
            </Badge>
            <h1 className="max-w-xl text-[34px] font-semibold leading-[1.12] tracking-tight text-ink sm:text-[44px]">
              {t('landing.heroTitle')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-mute">{t('landing.heroSubtitle')}</p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <Link to={homePath}>
                  <Button size="lg">
                    {t('common.dashboard')}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="lg">
                      {t('landing.ctaPrimary')}
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      {t('landing.ctaSecondary')}
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <ul className="mt-8 grid gap-2.5 text-[13px] text-ink-soft sm:grid-cols-2">
              {[
                'Five languages with clinical terms kept in English',
                'Allergy, interaction and duplication checks in one place',
                'Professional review with clear evidence sources',
                'Your records: export, share with consent, request deletion',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Product preview (clearly illustrative) */}
          <div className="relative">
            <div className="absolute -inset-4 rounded-[28px] bg-gradient-to-tr from-brand-200/40 to-teal-200/40 blur-2xl" aria-hidden="true" />
            <div className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-lift">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">
                    <Pill aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-ink">{t('medicine.title')}</p>
                    <p className="text-[11px] text-ink-mute">{t('common.demoData')}</p>
                  </div>
                </div>
                <Badge tone="purple">Demo</Badge>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] uppercase tracking-wide text-ink-mute">{t('medicine.brand')}</p>
                <p className="clinical-term mt-0.5 text-sm font-semibold text-ink">Augmentin 625</p>
                <p className="clinical-term text-[11px] text-ink-mute">Amoxicillin + Clavulanic acid · 500 mg / 125 mg</p>
              </div>

              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[12px] font-semibold text-rose-900">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                    {t('medicine.resultKnownConflict')}
                  </p>
                  <SeverityBadge severity="severe" />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-rose-900/90">{t('medicine.resultKnownConflictBody')}</p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[10px] uppercase tracking-wide text-ink-mute">{t('medicine.yourAllergies')}</p>
                  <p className="mt-0.5 text-[12px] font-medium text-ink">Penicillin</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[10px] uppercase tracking-wide text-ink-mute">{t('common.source')}</p>
                  <p className="mt-0.5 text-[12px] font-medium text-ink">{t('common.demoData')}</p>
                </div>
              </div>

              <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-mute">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-teal-600" />
                {t('common.disclaimerShort')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Languages */}
      <section aria-labelledby="languages-title" className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-4 px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Languages aria-hidden="true" className="h-4 w-4 text-brand-600" />
            <span id="languages-title">{t('landing.languagesTitle')}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {languages.map((language) => (
              <span key={language.code} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] font-medium text-ink-soft">
                {language.label}
              </span>
            ))}
          </div>
          <p className="text-xs text-ink-mute sm:ml-auto">{t('landing.languagesSubtitle')}</p>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{t('landing.badge')}</p>
          <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{t('landing.featuresTitle')}</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-mute">{t('landing.featuresSubtitle')}</p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="card p-5 transition hover:border-brand-200 hover:shadow-lift">
                <span className={`mb-4 grid h-11 w-11 place-items-center rounded-xl ${feature.tone}`}>
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{t(feature.title)}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-mute">{t(feature.body)}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* How it works + safety */}
      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">{t('landing.whyTitle')}</h2>
            <ul className="mt-6 space-y-4">
              {[t('landing.why1'), t('landing.why2'), t('landing.why3'), t('landing.why4')].map((item, index) => (
                <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-ink-soft">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                    {index + 1}
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <UserRound aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div>
                  <p className="text-[13px] font-semibold text-ink">{t('roles.patient')}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-mute">Records, checks, reports and reminders</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <Users aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <div>
                  <p className="text-[13px] font-semibold text-ink">{t('nav.professional')}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-mute">Verified review of automated findings</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6">
              <div className="flex items-center gap-2 text-amber-950">
                <AlertTriangle aria-hidden="true" className="h-5 w-5" />
                <h2 className="text-base font-semibold">{t('landing.safetyTitle')}</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-amber-950/90">{t('landing.safetyBody')}</p>
              <p className="mt-3 text-[11px] leading-relaxed text-amber-900/80">
                {t('help.emergencyNote')}
              </p>
              <Link to="/disclaimer" className="mt-4 inline-flex items-center gap-1 text-[13px] font-semibold text-amber-950 underline underline-offset-4">
                {t('landing.viewDisclaimer')}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <FileText aria-hidden="true" className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-ink">{t('landing.demoTitle')}</h3>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-mute">{t('landing.demoBody')}</p>
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-ink-soft">
                <p className="font-semibold text-ink">patient@medora.demo · doctor@medora.demo</p>
                <p>pharmacist@medora.demo · admin@medora.demo</p>
                <p className="mt-1 text-ink-mute">Password: Medora@123</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-brand-950 px-6 py-12 text-white sm:px-12">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(22,159,153,0.5),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(51,118,247,0.55),transparent_50%)]"
          />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('landing.heroTitle')}</h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75">{t('common.tagline')}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={user ? homePath : '/register'}>
                <Button size="lg" className="bg-white text-brand-900 hover:bg-brand-50">
                  {user ? t('common.dashboard') : t('landing.ctaPrimary')}
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/help">
                <Button size="lg" variant="ghost" className="border border-white/25 text-white hover:bg-white/10">
                  {t('common.help')}
                </Button>
              </Link>
            </div>
          </div>
          <p className="relative mt-6 text-[11px] leading-relaxed text-white/55">
            {meta.medicallyVerified ? '' : `${t('common.notVerified')} · `}
            {t('landing.footerRights')}
          </p>
        </div>
      </section>
    </div>
  );
}

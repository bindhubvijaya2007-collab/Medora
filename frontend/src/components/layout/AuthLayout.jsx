import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, GitCompareArrows, Languages, LockKeyhole, ShieldCheck, Stethoscope } from 'lucide-react';
import Logo from './Logo';
import LanguageSelector from './LanguageSelector';
import { useI18n } from '../../i18n/I18nProvider';

export default function AuthLayout() {
  const { t, languages } = useI18n();

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[minmax(0,44%)_minmax(0,56%)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-brand-950 p-10 text-white lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(22,159,153,0.55),transparent_45%),radial-gradient(circle_at_85%_80%,rgba(51,118,247,0.5),transparent_50%)]"
        />
        <div className="relative">
          <Logo to="/" light />
        </div>

        <div className="relative mt-auto max-w-md">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium tracking-wide text-white/90">
            <Languages aria-hidden="true" className="h-3.5 w-3.5" />
            {t('landing.badge')}
          </p>
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            {t('landing.heroTitle')}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/75">{t('landing.heroSubtitle')}</p>

          <ul className="mt-8 space-y-3 text-sm text-white/85">
            <li className="flex items-start gap-3">
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              {t('landing.feature1Body')}
            </li>
            <li className="flex items-start gap-3">
              <GitCompareArrows aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              {t('landing.feature2Body')}
            </li>
            <li className="flex items-start gap-3">
              <Stethoscope aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              {t('landing.feature5Body')}
            </li>
          </ul>

          <div className="mt-8 flex flex-wrap gap-2">
            {languages.map((language) => (
              <span
                key={language.code}
                className="rounded-full border border-white/20 px-2.5 py-1 text-[11px] text-white/80"
              >
                {language.label}
              </span>
            ))}
          </div>

          <div className="mt-8 flex items-start gap-2 border-t border-white/15 pt-4 text-[11px] leading-relaxed text-white/65">
            <LockKeyhole aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {t('auth.termsNotice')}
          </div>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="lg:hidden">
            <Logo to="/" />
          </div>
          <Link
            to="/"
            className="hidden items-center gap-1.5 text-[13px] font-medium text-ink-mute transition hover:text-brand-700 sm:inline-flex"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            {t('common.home')}
          </Link>
          <LanguageSelector />
        </div>

        <div className="flex flex-1 items-start justify-center px-4 pb-12 pt-2 sm:items-center sm:px-8">
          <div className="w-full max-w-md animate-fade-up">
            <Outlet />
          </div>
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-4 sm:px-8">
          <p className="mx-auto max-w-md text-center text-[11px] leading-relaxed text-ink-mute">
            {t('auth.termsNotice')}
          </p>
        </div>
      </main>
    </div>
  );
}

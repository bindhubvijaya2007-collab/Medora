import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, ShieldAlert, X } from 'lucide-react';
import Logo from './Logo';
import LanguageSelector from './LanguageSelector';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui';
import { cx } from '../../utils/format';

const PUBLIC_LINKS = [
  { to: '/help', label: 'common.help' },
  { to: '/privacy', label: 'footer.privacy' },
  { to: '/disclaimer', label: 'footer.disclaimer' },
];

export default function PublicLayout() {
  const { t } = useI18n();
  const { user, homePath } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Logo to="/" />
          <nav aria-label="Public navigation" className="ml-6 hidden items-center gap-1 md:flex">
            {PUBLIC_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cx(
                    'rounded-lg px-3 py-2 text-[13px] font-medium transition',
                    isActive ? 'bg-brand-50 text-brand-800' : 'text-ink-soft hover:bg-slate-100'
                  )
                }
              >
                {t(link.label)}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <LanguageSelector />
            {user ? (
              <Link to={homePath}>
                <Button size="sm">{t('common.dashboard')}</Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-lg px-3 py-2 text-[13px] font-semibold text-ink-soft transition hover:bg-slate-100 sm:block"
                >
                  {t('auth.signIn')}
                </Link>
                <Link to="/register" className="hidden sm:block">
                  <Button size="sm">{t('auth.signUp')}</Button>
                </Link>
              </>
            )}
            <button
              type="button"
              className="rounded-lg p-2 text-ink-soft hover:bg-slate-100 md:hidden"
              onClick={() => setOpen((current) => !current)}
              aria-expanded={open}
              aria-label="Toggle navigation"
            >
              {open ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
            <nav aria-label="Mobile public navigation" className="flex flex-col gap-1">
              {PUBLIC_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-slate-100"
                >
                  {t(link.label)}
                </Link>
              ))}
              {!user && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setOpen(false)}>
                    <Button variant="secondary" fullWidth>
                      {t('auth.signIn')}
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setOpen(false)}>
                    <Button fullWidth>{t('auth.signUp')}</Button>
                  </Link>
                </div>
              )}
            </nav>
          </div>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <Logo to="/" />
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-mute">{t('common.tagline')}</p>
            <p className="mt-2 text-[11px] text-ink-mute">{t('landing.footerRights')}</p>
          </div>
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink">{t('footer.product')}</p>
            <ul className="space-y-2 text-[13px] text-ink-mute">
              <li><Link to="/register" className="hover:text-brand-700">{t('auth.signUp')}</Link></li>
              <li><Link to="/login" className="hover:text-brand-700">{t('auth.signIn')}</Link></li>
              <li><Link to="/help#guides" className="hover:text-brand-700">{t('help.guides')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink">{t('footer.legal')}</p>
            <ul className="space-y-2 text-[13px] text-ink-mute">
              <li><Link to="/privacy" className="hover:text-brand-700">{t('footer.privacy')}</Link></li>
              <li><Link to="/terms" className="hover:text-brand-700">{t('footer.terms')}</Link></li>
              <li><Link to="/disclaimer" className="hover:text-brand-700">{t('footer.disclaimer')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink">{t('footer.support')}</p>
            <ul className="space-y-2 text-[13px] text-ink-mute">
              <li><Link to="/help#faq" className="hover:text-brand-700">{t('help.faq')}</Link></li>
              <li><Link to="/help#contact" className="hover:text-brand-700">{t('help.contact')}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-200">
          <div className="mx-auto flex max-w-7xl flex-wrap items-start gap-3 px-4 py-5 text-[11px] leading-relaxed text-ink-mute sm:px-6 lg:px-8">
            <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="max-w-3xl">{t('landing.safetyBody')}</p>
            <p className="sm:ml-auto">{t('footer.copyright')}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

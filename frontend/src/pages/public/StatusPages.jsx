import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Home, Lock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import { Button } from '../../components/ui';
import Logo from '../../components/layout/Logo';

export function UnauthorizedPage() {
  const { t } = useI18n();
  const { user, homePath } = useAuth();

  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="mb-6 flex justify-center">
          <Logo to="/" />
        </div>
        <div className="card p-8">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock aria-hidden="true" className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{t('errors.unauthorizedTitle')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-mute">{t('errors.unauthorizedBody')}</p>
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-ink-mute">
            {t('roles.verificationNotice')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {user && (
              <Link to={homePath}>
                <Button>
                  <Home aria-hidden="true" className="h-4 w-4" />
                  {t('errors.goHome')}
                </Button>
              </Link>
            )}
            <Link to="/">
              <Button variant="secondary">
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                {t('common.home')}
              </Button>
            </Link>
          </div>
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-ink-mute">
          <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
          {t('common.disclaimerShort')}
        </p>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { t } = useI18n();
  const { user, homePath } = useAuth();

  return (
    <div className="mx-auto grid max-w-2xl place-items-center px-4 py-20 text-center sm:px-6">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
        <Compass aria-hidden="true" className="h-7 w-7" />
      </span>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{t('errors.notFoundTitle')}</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-mute">{t('errors.notFoundBody')}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Link to={user ? homePath : '/'}>
          <Button>
            <Home aria-hidden="true" className="h-4 w-4" />
            {user ? t('errors.goHome') : t('common.home')}
          </Button>
        </Link>
        <Link to="/help">
          <Button variant="secondary">{t('common.help')}</Button>
        </Link>
      </div>
    </div>
  );
}

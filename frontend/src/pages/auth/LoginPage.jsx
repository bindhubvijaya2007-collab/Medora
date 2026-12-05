import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import { Alert, Button, Checkbox, Field, Input, PasswordInput } from '../../components/ui';
import { demoAccounts } from '../../services/mockData';
import { ApiError, USE_MOCK } from '../../services/api';
import { homePathForRole } from '../../context/AuthContext';
import { validateLogin } from '../../utils/validation';

export default function LoginPage() {
  const { t, meta } = useI18n();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ identifier: '', password: '', remember: true });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    const value = field === 'remember' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validateLogin(values, { required: t('auth.requiredField') });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError('');
    try {
      const user = await login({
        identifier: values.identifier,
        password: values.password,
        remember: values.remember,
      });
      const destination = location.state?.from || homePathForRole(user.role);
      navigate(destination, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(
          error.code === 'invalid_credentials'
            ? t('auth.invalidCredentials')
            : error.code === 'network'
              ? t('errors.network')
              : error.message
        );
      } else {
        setServerError(t('common.errorGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const useDemoAccount = (account) => {
    setValues({ identifier: account.email, password: 'Medora@123', remember: true });
    setErrors({});
    setServerError('');
  };

  return (
    <div>
      <div className="mb-7">
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-800">
          <LockKeyhole aria-hidden="true" className="h-3.5 w-3.5" />
          {t('auth.signIn')}
        </span>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t('auth.signInTitle')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-mute">{t('auth.signInSubtitle')}</p>
      </div>

      {location.state?.reason === 'login_required' && !serverError && (
        <Alert tone="info" className="mb-5">
          {t('auth.loginRequired')}
        </Alert>
      )}

      {serverError && (
        <Alert tone="danger" className="mb-5">
          {serverError}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field label={t('auth.emailOrUsername')} htmlFor="identifier" required error={errors.identifier}>
          <Input
            id="identifier"
            name="identifier"
            autoComplete="username"
            inputMode="email"
            placeholder="you@example.com"
            value={values.identifier}
            onChange={handleChange('identifier')}
            error={Boolean(errors.identifier)}
          />
        </Field>

        <Field label={t('auth.password')} htmlFor="password" required error={errors.password}>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={values.password}
            onChange={handleChange('password')}
            error={Boolean(errors.password)}
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Checkbox
            id="remember"
            label={t('auth.rememberMe')}
            checked={values.remember}
            onChange={handleChange('remember')}
          />
          <Link to="/forgot-password" className="link text-[13px]">
            {t('auth.forgotPassword')}
          </Link>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('auth.signIn')}
          {!submitting && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-mute">
        {t('auth.noAccount')}{' '}
        <Link to="/register" className="link">
          {t('auth.signUp')}
        </Link>
      </p>

      {USE_MOCK && (
        <section aria-labelledby="demo-accounts" className="mt-8 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="demo-accounts" className="text-[13px] font-semibold text-ink">
              {t('auth.demoAccounts')}
            </h2>
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-800">
              {t('common.demoData')}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-ink-mute">{t('auth.demoAccountsHint')}</p>
          <ul className="mt-3 grid gap-1.5">
            {demoAccounts.map((account) => (
              <li key={account.id}>
                <button
                  type="button"
                  onClick={() => useDemoAccount(account)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-brand-300 hover:bg-brand-50/50 focus-visible:ring-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[12px] font-semibold text-ink">{account.name}</span>
                    <span className="block truncate text-[11px] text-ink-mute">{account.subtitle}</span>
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
                    {t('auth.useThisAccount')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-ink-mute">
            <ShieldCheck aria-hidden="true" className="h-3 w-3" />
            {meta.medicallyVerified ? '' : t('common.notVerified')}
          </p>
        </section>
      )}

      <p className="mt-6 text-center text-[11px] leading-relaxed text-ink-mute">
        {t('auth.termsNotice')}
      </p>
    </div>
  );
}

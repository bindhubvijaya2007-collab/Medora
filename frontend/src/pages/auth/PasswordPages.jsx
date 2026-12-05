import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { Alert, Button, Field, Input, PasswordInput } from '../../components/ui';
import { authApi, USE_MOCK } from '../../services/api';
import { isEmail, passwordStrength } from '../../utils/validation';

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) return setError(t('auth.requiredField'));
    if (!isEmail(email)) return setError(t('auth.invalidEmail'));
    setError('');
    setSubmitting(true);
    try {
      const result = await authApi.requestPasswordReset(email.trim());
      setResetToken(result?.resetToken || (USE_MOCK ? 'demo' : ''));
      setSent(true);
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-mute hover:text-brand-700">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {t('auth.backToLogin')}
      </Link>

      <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
        <Mail aria-hidden="true" className="h-5 w-5" />
      </span>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t('auth.resetTitle')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-mute">{t('auth.resetSubtitle')}</p>

      {sent ? (
        <div className="mt-6 space-y-4">
          <Alert tone="success" title={t('auth.verificationSent')}>
            {t('auth.resetSent')}
          </Alert>
          {resetToken ? (
            <Link
              to={`/reset-password?token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(email)}`}
              className="block rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-4 text-sm text-brand-900 transition hover:bg-brand-50"
            >
              <span className="font-semibold">{t('auth.resetPassword')}</span>
              <span className="mt-1 block text-xs text-brand-800/80">
                {USE_MOCK
                  ? 'Demo only: open the reset screen without a real email.'
                  : 'Development mode: open the reset screen using the generated single-use token.'}
              </span>
            </Link>
          ) : (
            <Alert tone="info">
              Email delivery is simulated and no development reset token was returned. Configure SMTP delivery before relying on this flow.
            </Alert>
          )}
          <Button variant="secondary" fullWidth onClick={() => setSent(false)}>
            {t('auth.sendResetLink')}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <Field label={t('auth.email')} htmlFor="reset-email" error={error} required>
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError('');
              }}
              error={Boolean(error)}
              placeholder="you@example.com"
            />
          </Field>
          <Button type="submit" fullWidth size="lg" loading={submitting}>
            {t('auth.sendResetLink')}
            {!submitting && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
          </Button>
        </form>
      )}
    </div>
  );
}

export function ResetPasswordPage() {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [values, setValues] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const strength = passwordStrength(values.password);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!values.password) next.password = t('auth.requiredField');
    else if (!strength.valid) next.password = t('auth.passwordWeak');
    if (!values.confirmPassword) next.confirmPassword = t('auth.requiredField');
    else if (values.confirmPassword !== values.password) next.confirmPassword = t('auth.passwordMismatch');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await authApi.resetPassword({ token, password: values.password });
      setDone(true);
    } catch (error) {
      setErrors({ password: error?.message || t('common.errorGeneric') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-mute hover:text-brand-700">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {t('auth.backToLogin')}
      </Link>

      <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t('auth.resetPassword')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-mute">
        {t('auth.resetSubtitle')}
      </p>

      {!token ? (
        <Alert tone="warning" className="mt-6" title={t('auth.resetPassword')}>
          <p>The reset link is missing or incomplete.</p>
          <Link to="/forgot-password" className="link mt-1 inline-block">
            {t('auth.sendResetLink')}
          </Link>
        </Alert>
      ) : done ? (
        <div className="mt-6 space-y-4">
          <Alert tone="success" title={t('auth.passwordUpdated')} />
          <Link to="/login">
            <Button fullWidth size="lg">
              {t('auth.signIn')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <Alert tone="info" className="text-xs">
            This prototype does not send real email. The reset form is simulated.
          </Alert>
          <Field label={t('auth.newPassword')} htmlFor="new-password" required error={errors.password}>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              value={values.password}
              onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
              error={Boolean(errors.password)}
              showLabel={t('auth.showPassword')}
              hideLabel={t('auth.hidePassword')}
            />
          </Field>
          <Field label={t('auth.confirmNewPassword')} htmlFor="confirm-new-password" required error={errors.confirmPassword}>
            <PasswordInput
              id="confirm-new-password"
              autoComplete="new-password"
              value={values.confirmPassword}
              onChange={(event) => setValues((current) => ({ ...current, confirmPassword: event.target.value }))}
              error={Boolean(errors.confirmPassword)}
              showLabel={t('auth.showPassword')}
              hideLabel={t('auth.hidePassword')}
            />
          </Field>
          <Button type="submit" fullWidth size="lg" loading={submitting}>
            {t('auth.updatePassword')}
          </Button>
        </form>
      )}
    </div>
  );
}

export function PasswordResetSuccess() {
  return (
    <Alert tone="success" title="Password updated">
      <CheckCircle2 aria-hidden="true" className="mr-1 inline h-4 w-4" />
    </Alert>
  );
}

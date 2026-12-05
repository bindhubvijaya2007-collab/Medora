import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import { Alert, Button, Checkbox, Field, Input, PasswordInput, Select } from '../../components/ui';
import { ApiError } from '../../services/api';
import { passwordStrength, validateRegistration } from '../../utils/validation';
import { cx } from '../../utils/format';

export default function RegisterPage() {
  const { t, language, languages } = useI18n();
  const { register } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    language,
    role: 'patient',
    acceptPrivacy: false,
    acceptTerms: false,
    acceptHealth: false,
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setValues((current) => ({ ...current, language }));
  }, [language]);

  const strength = passwordStrength(values.password);

  const handleChange = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field] || errors.consent) setErrors({ ...errors, [field]: undefined, consent: undefined });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validateRegistration(values, {
      required: t('auth.requiredField'),
      invalidEmail: t('auth.invalidEmail'),
      invalidMobile: t('auth.invalidMobile'),
      passwordWeak: t('auth.passwordWeak'),
      passwordMismatch: t('auth.passwordMismatch'),
      consentRequired: t('auth.consentRequired'),
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError('');
    try {
      await register(values);
      navigate('/verify-email', { replace: true, state: { email: values.email, role: values.role } });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'account_exists') {
        setServerError(t('auth.accountExists'));
      } else if (error instanceof ApiError && error.code === 'network') {
        setServerError(t('errors.network'));
      } else if (error instanceof ApiError && Array.isArray(error.details) && error.details.length > 0) {
        // Surface the API's field-level reasons instead of a generic failure.
        const fieldErrors = {};
        error.details.forEach((detail) => {
          if (!detail?.field || !detail?.message) return;
          fieldErrors[detail.field] = fieldErrors[detail.field]
            ? `${fieldErrors[detail.field]} ${detail.message}`
            : detail.message;
        });
        if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
        else setServerError(t('common.errorGeneric'));
      } else {
        setServerError(t('common.errorGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mb-7">
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-semibold text-teal-800">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
          {t('auth.signUp')}
        </span>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t('auth.registerTitle')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-mute">{t('auth.registerSubtitle')}</p>
      </div>

      {serverError && (
        <Alert tone="danger" className="mb-5">
          {serverError}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field label={t('auth.fullName')} htmlFor="fullName" required error={errors.fullName}>
          <Input
            id="fullName"
            autoComplete="name"
            value={values.fullName}
            onChange={handleChange('fullName')}
            error={Boolean(errors.fullName)}
            placeholder="Ananya Rao"
          />
        </Field>

        <Field label={t('auth.email')} htmlFor="email" required error={errors.email}>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={values.email}
            onChange={handleChange('email')}
            error={Boolean(errors.email)}
            placeholder="you@example.com"
          />
        </Field>

        <Field
          label={t('auth.mobile')}
          htmlFor="mobile"
          optionalLabel={t('common.optional')}
          hint={t('auth.invalidMobile')}
          error={errors.mobile}
        >
          <Input
            id="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.mobile}
            onChange={handleChange('mobile')}
            error={Boolean(errors.mobile)}
            placeholder="+91 98450 00000"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.preferredLanguage')} htmlFor="language" required>
            <Select id="language" value={values.language} onChange={handleChange('language')}>
              {languages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label} ({item.english})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('auth.accountType')} htmlFor="role" required>
            <Select id="role" value={values.role} onChange={handleChange('role')}>
              <option value="patient">{t('auth.rolePatient')}</option>
              <option value="doctor">{t('auth.roleDoctor')}</option>
              <option value="pharmacist">{t('auth.rolePharmacist')}</option>
            </Select>
          </Field>
        </div>

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-ink-mute">
          {t('auth.accountTypeHint')}
        </p>

        <Field label={t('auth.password')} htmlFor="password" required error={errors.password}>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            value={values.password}
            onChange={handleChange('password')}
            error={Boolean(errors.password)}
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
          />
        </Field>

        {values.password && (
          <div aria-live="polite">
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={cx(
                    'h-1.5 flex-1 rounded-full transition',
                    strength.score > index
                      ? strength.score >= 3
                        ? 'bg-emerald-500'
                        : 'bg-amber-400'
                      : 'bg-slate-200'
                  )}
                />
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-ink-mute">{t('auth.passwordWeak')}</p>
          </div>
        )}

        <Field label={t('auth.confirmPassword')} htmlFor="confirmPassword" required error={errors.confirmPassword}>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={handleChange('confirmPassword')}
            error={Boolean(errors.confirmPassword)}
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
          />
        </Field>

        <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-[13px] font-semibold text-ink">
            {t('auth.healthConsent')} <span className="text-rose-600">*</span>
          </legend>
          <Checkbox
            id="acceptPrivacy"
            label={
              <>
                {t('auth.acceptPrivacy')} —{' '}
                <Link to="/privacy" className="link" target="_blank" rel="noreferrer">
                  {t('auth.privacyPolicy')}
                </Link>
              </>
            }
            checked={values.acceptPrivacy}
            onChange={handleChange('acceptPrivacy')}
          />
          <Checkbox
            id="acceptTerms"
            label={
              <>
                {t('auth.acceptTerms')} —{' '}
                <Link to="/terms" className="link" target="_blank" rel="noreferrer">
                  {t('auth.terms')}
                </Link>
              </>
            }
            checked={values.acceptTerms}
            onChange={handleChange('acceptTerms')}
          />
          <Checkbox
            id="acceptHealth"
            label={t('auth.acceptHealthConsent')}
            checked={values.acceptHealth}
            onChange={handleChange('acceptHealth')}
          />
          {errors.consent && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
              {errors.consent}
            </p>
          )}
        </fieldset>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('auth.signUp')}
          {!submitting && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-mute">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="link">
          {t('auth.signIn')}
        </Link>
      </p>

      <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-ink-mute">
        <Check aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
        {t('auth.termsNotice')}
      </div>
    </div>
  );
}

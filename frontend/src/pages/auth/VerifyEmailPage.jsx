import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { useAuth, homePathForRole } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { Alert, Badge, Button } from '../../components/ui';
import { authApi } from '../../services/api';

export default function VerifyEmailPage() {
  const { t } = useI18n();
  const { user, updateUser, logout } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const registeredEmail = location.state?.email || '';
  // A session for a different account must never carry into a new registration.
  const sessionMismatch = Boolean(
    registeredEmail &&
      user?.email &&
      user.email.trim().toLowerCase() !== registeredEmail.trim().toLowerCase()
  );
  const email = registeredEmail || user?.email || 'your email address';

  useEffect(() => {
    if (sessionMismatch) logout();
  }, [sessionMismatch, logout]);

  const [status, setStatus] = useState(
    user?.emailVerified &&
      !sessionMismatch &&
      user.email?.toLowerCase() === email.toLowerCase()
      ? 'verified'
      : 'pending'
  );
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [verificationToken, setVerificationToken] = useState(() => {
    try {
      return window.sessionStorage.getItem('medora.verificationToken') || '';
    } catch {
      return '';
    }
  });

  const storeToken = (token) => {
    setVerificationToken(token || '');
    try {
      if (token) window.sessionStorage.setItem('medora.verificationToken', token);
      else window.sessionStorage.removeItem('medora.verificationToken');
    } catch {
      // Storage may be unavailable; the token remains in memory for this page.
    }
  };

  const verify = async () => {
    if (!verificationToken) {
      toast.info(t('auth.verificationSent'));
      return;
    }
    setVerifying(true);
    try {
      await authApi.verifyEmail({ code: verificationToken });
      storeToken('');
      if (user) updateUser({ emailVerified: true });
      setStatus('verified');
      toast.success(t('auth.verifiedEmail'));
    } catch {
      toast.error(t('common.errorGeneric'));
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      const result = await authApi.resendVerification(email);
      if (result?.verificationToken) storeToken(result.verificationToken);
      toast.info(t('auth.verificationSent'));
    } catch {
      toast.error(t('common.errorGeneric'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div>
      <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
        <Mail aria-hidden="true" className="h-5 w-5" />
      </span>
      <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t('auth.emailVerificationTitle')}</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-mute">{t('auth.emailVerificationBody')}</p>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">{t('auth.email')}</p>
            <p className="mt-1 break-all text-sm font-semibold text-ink">{email}</p>
          </div>
          <Badge tone={status === 'verified' ? 'success' : 'warning'} dot>
            {status === 'verified' ? t('auth.verifiedEmail') : t('auth.emailNotVerified')}
          </Badge>
        </div>

        {status === 'verified' ? (
          <Alert tone="success" className="mt-4" title={t('auth.verifiedEmail')}>
            Your email is verified. You can continue to your dashboard.
          </Alert>
        ) : (
          <Alert tone="info" className="mt-4">
            {t('auth.verificationSent')}
          </Alert>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {status !== 'verified' && (
            <Button onClick={verify} loading={verifying} icon={CheckCircle2}>
              {t('auth.markVerified')}
            </Button>
          )}
          <Button variant="secondary" onClick={resend} loading={resending} icon={RefreshCw}>
            {t('auth.resendVerification')}
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/login" className="text-[13px] font-medium text-ink-mute hover:text-brand-700">
          {t('auth.backToLogin')}
        </Link>
        {user && !sessionMismatch && (
          <Link to={homePathForRole(user.role)}>
            <Button variant="subtle" size="sm">
              {t('common.continue')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </Link>
        )}
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-ink-mute">
        In this prototype, email delivery may be simulated. The backend requires verification before a real API sign-in. No clinical data is included in verification messages.
      </p>
    </div>
  );
}

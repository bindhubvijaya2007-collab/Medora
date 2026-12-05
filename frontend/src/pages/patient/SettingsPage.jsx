import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Download,
  Globe2,
  KeyRound,
  Laptop,
  LogOut,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  DefinitionList,
  Field,
  Input,
  Modal,
  PageLoader,
  PasswordInput,
  Tabs,
  Toggle,
} from '../../components/ui';
import { DisclaimerNote } from '../../components/shared/Clinical';
import { authApi, profileApi } from '../../services/api';
import { downloadJson } from '../../utils/export';
import { formatDateTime } from '../../utils/format';
import { passwordStrength } from '../../utils/validation';

const TAB_IDS = ['account', 'language', 'notifications', 'privacy', 'sessions', 'data'];

export default function SettingsPage() {
  const { t, meta, language, languages, setLanguage } = useI18n();
  const { user, logout, updateUser } = useAuth();
  const {
    record,
    loading,
    updateProfile,
    updatePreferences,
    setConsent,
    requestDeletion,
  } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { hash } = useLocation();

  const isPatient = user?.role === 'patient';
  const [tab, setTab] = useState(() =>
    TAB_IDS.includes(hash.replace('#', '')) ? hash.replace('#', '') : 'account'
  );
  const [account, setAccount] = useState({ name: user?.name || '', mobile: user?.mobile || '' });
  const [accountSaving, setAccountSaving] = useState(false);
  const [password, setPassword] = useState({ current: '', next: '', confirm: '' });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [sessions, setSessions] = useState(record?.sessions || []);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (record) {
      setAccount({ name: record.patient.name || '', mobile: record.patient.mobile || '' });
      setSessions(record.sessions || []);
    }
  }, [record]);

  useEffect(() => {
    const next = hash.replace('#', '');
    if (TAB_IDS.includes(next)) setTab(next);
  }, [hash]);

  if (!user) return null;
  if (isPatient && loading && !record) return <PageLoader label={t('common.loading')} />;

  const tabs = [
    { id: 'account', label: t('settings.account'), icon: User },
    { id: 'language', label: t('settings.language'), icon: Globe2 },
    ...(isPatient
      ? [
          { id: 'notifications', label: t('settings.notificationPrefs'), icon: Bell },
          { id: 'privacy', label: t('settings.privacy'), icon: ShieldCheck },
        ]
      : []),
    { id: 'sessions', label: t('settings.sessions'), icon: Laptop },
    ...(isPatient ? [{ id: 'data', label: t('settings.yourData'), icon: Download }] : []),
  ];

  const saveAccount = async (event) => {
    event.preventDefault();
    if (!account.name.trim()) {
      toast.error(t('auth.requiredField'));
      return;
    }
    setAccountSaving(true);
    try {
      if (isPatient) {
        await updateProfile({ name: account.name, mobile: account.mobile });
      } else {
        updateUser({ name: account.name, mobile: account.mobile });
        toast.success(t('settings.saved'));
      }
    } catch {
      toast.error(t('common.errorGeneric'));
    } finally {
      setAccountSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const next = {};
    if (!password.current) next.current = t('auth.requiredField');
    if (!password.next) next.next = t('auth.requiredField');
    else if (!passwordStrength(password.next).valid) next.next = t('auth.passwordWeak');
    if (password.next !== password.confirm) next.confirm = t('auth.passwordMismatch');
    setPasswordErrors(next);
    if (Object.keys(next).length) return;

    setPasswordSaving(true);
    try {
      await authApi.changePassword({ currentPassword: password.current, newPassword: password.next });
      setPassword({ current: '', next: '', confirm: '' });
      toast.success(t('settings.passwordChanged'));
    } catch (error) {
      setPasswordErrors({ current: error?.message || t('common.errorGeneric') });
    } finally {
      setPasswordSaving(false);
    }
  };

  const chooseLanguage = async (code) => {
    setLanguage(code);
    if (isPatient) {
      updateProfile({ language: code }).catch(() => {});
    } else {
      updateUser({ language: code });
      toast.success(t('settings.saved'));
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await profileApi.exportAll();
      downloadJson({ exportedAt: new Date().toISOString(), patient: user.name, record: data }, 'medora-all-data.json');
      toast.success(t('common.download'));
    } catch {
      toast.error(t('common.errorGeneric'));
    } finally {
      setExporting(false);
    }
  };

  const confirmDeletion = async () => {
    if (deleteConfirm.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await requestDeletion();
      setDeleteOpen(false);
      setDeleteConfirm('');
    } catch {
      toast.error(t('common.errorGeneric'));
    } finally {
      setDeleting(false);
    }
  };

  const revokeSession = (id) => {
    setSessions((current) => current.filter((session) => session.id !== id));
    toast.success(t('common.updated'));
  };

  const consentKey = (id) => {
    if (id.includes('health')) return 'settings.healthConsent';
    if (id.includes('sharing')) return 'settings.sharingConsent';
    if (id.includes('research')) return 'settings.researchConsent';
    return null;
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.account')}
        title={t('settings.title')}
        description={`${t('common.loggedInAs')} ${user.name} · ${t(`roles.${user.role}`)}`}
        actions={
          <Button
            variant="secondary"
            icon={LogOut}
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            {t('common.logout')}
          </Button>
        }
      />

      <div className="mb-5">
        <Tabs items={tabs} value={tab} onChange={setTab} ariaLabel={t('settings.title')} />
      </div>

      {tab === 'account' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('settings.account')} description={t('profile.personalInfo')} icon={User} />
            <CardBody>
              <form onSubmit={saveAccount} className="space-y-4">
                <Field label={t('auth.fullName')} htmlFor="settings-name" required>
                  <Input
                    id="settings-name"
                    value={account.name}
                    onChange={(event) => setAccount({ ...account, name: event.target.value })}
                    autoComplete="name"
                  />
                </Field>
                <Field label={t('auth.email')} htmlFor="settings-email" hint={t('auth.emailNotVerified')}>
                  <Input id="settings-email" value={user.email} disabled autoComplete="email" />
                </Field>
                <Field label={t('auth.mobile')} htmlFor="settings-mobile">
                  <Input
                    id="settings-mobile"
                    value={account.mobile}
                    onChange={(event) => setAccount({ ...account, mobile: event.target.value })}
                    autoComplete="tel"
                    inputMode="tel"
                  />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{t(`roles.${user.role}`)}</Badge>
                  {['doctor', 'pharmacist'].includes(user.role) && (
                    <Badge tone={user.verified ? 'success' : 'warning'}>
                      {user.verified ? t('roles.verified') : t('roles.pendingVerification')}
                    </Badge>
                  )}
                </div>
                <Button type="submit" loading={accountSaving}>
                  {t('common.saveChanges')}
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('settings.changePassword')} description={t('auth.passwordWeak')} icon={KeyRound} />
            <CardBody>
              <form onSubmit={changePassword} className="space-y-4" noValidate>
                <Field label={t('settings.currentPassword')} htmlFor="current-password" required error={passwordErrors.current}>
                  <PasswordInput
                    id="current-password"
                    value={password.current}
                    onChange={(event) => setPassword({ ...password, current: event.target.value })}
                    error={Boolean(passwordErrors.current)}
                    showLabel={t('auth.showPassword')}
                    hideLabel={t('auth.hidePassword')}
                    autoComplete="current-password"
                  />
                </Field>
                <Field label={t('settings.newPassword')} htmlFor="new-password" required error={passwordErrors.next}>
                  <PasswordInput
                    id="new-password"
                    value={password.next}
                    onChange={(event) => setPassword({ ...password, next: event.target.value })}
                    error={Boolean(passwordErrors.next)}
                    showLabel={t('auth.showPassword')}
                    hideLabel={t('auth.hidePassword')}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label={t('settings.confirmNewPassword')} htmlFor="confirm-password" required error={passwordErrors.confirm}>
                  <PasswordInput
                    id="confirm-password"
                    value={password.confirm}
                    onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
                    error={Boolean(passwordErrors.confirm)}
                    showLabel={t('auth.showPassword')}
                    hideLabel={t('auth.hidePassword')}
                    autoComplete="new-password"
                  />
                </Field>
                <Button type="submit" variant="secondary" loading={passwordSaving}>
                  {t('auth.updatePassword')}
                </Button>
                <p className="text-[11px] leading-relaxed text-ink-mute">{t('auth.termsNotice')}</p>
              </form>
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader title={t('settings.sessions')} icon={Laptop} />
            <CardBody>
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.signOutNote')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  icon={LogOut}
                  onClick={async () => {
                    await logout();
                    navigate('/login');
                  }}
                >
                  {t('settings.logoutAll')}
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'language' && (
        <Card>
          <CardHeader title={t('settings.language')} description={t('settings.languageHint')} icon={Globe2} />
          <CardBody className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {languages.map((item) => {
                const selected = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => chooseLanguage(item.code)}
                    aria-pressed={selected}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      selected ? 'border-brand-400 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-[15px] font-semibold text-ink" lang={item.code}>
                        {item.label}
                      </p>
                      <p className="text-[11px] text-ink-mute">{item.english}</p>
                    </div>
                    <Badge tone={item.medicallyVerified ? 'success' : 'warning'}>
                      {item.medicallyVerified ? t('roles.verified') : t('common.notVerified')}
                    </Badge>
                  </button>
                );
              })}
            </div>
            <Alert tone="warning" title={t('common.notVerified')}>
              <p>{t('admin.translationNote')}</p>
              <p className="mt-1">{t('medicine.localHint')}</p>
            </Alert>
            <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.languageHint')}</p>
          </CardBody>
        </Card>
      )}

      {tab === 'notifications' && isPatient && record && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('settings.notificationPrefs')} icon={Bell} />
            <CardBody className="space-y-1">
              {[
                ['emailNotifications', 'settings.emailPrefs'],
                ['smsNotifications', 'settings.smsPrefs'],
                ['inAppNotifications', 'settings.pushPrefs'],
                ['medicationReminders', 'settings.reminderPrefs'],
                ['productUpdates', 'settings.marketingPrefs'],
              ].map(([key, labelKey]) => (
                <div key={key} className="border-b border-slate-100 py-3 last:border-0 last:pb-0">
                  <Toggle
                    id={`pref-${key}`}
                    label={t(labelKey)}
                    checked={Boolean(record.preferences[key])}
                    onChange={(event) => updatePreferences({ [key]: event.target.checked })}
                  />
                </div>
              ))}
              <p className="pt-3 text-[11px] leading-relaxed text-ink-mute">{t('settings.notificationHint')}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('settings.consent')} icon={ShieldCheck} />
            <CardBody className="space-y-3">
              <Checkbox
                id="clinical-alerts"
                label={t('settings.pushPrefs')}
                description={t('settings.notificationHint')}
                checked
                disabled
              />
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.notificationHint')}</p>
              <Button variant="secondary" size="sm" onClick={() => setTab('privacy')}>
                {t('settings.consent')}
              </Button>
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'privacy' && isPatient && record && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('settings.consent')} description={t('profile.dataOwnership')} icon={ShieldCheck} />
            <CardBody className="space-y-3">
              {record.consents.map((consent) => {
                const granted = consent.status === 'granted';
                const label = consentKey(consent.id);
                return (
                  <div key={consent.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[13px] font-medium text-ink">{label ? t(label) : consent.label}</p>
                      <Badge tone={granted ? 'success' : 'warning'}>
                        {granted ? t('settings.granted') : t('settings.withdrawn')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10px] text-ink-mute">
                      {t('common.lastUpdated')}: {consent.updatedOn}
                    </p>
                    <Button
                      size="sm"
                      variant={granted ? 'ghost' : 'secondary'}
                      className="mt-2"
                      disabled={consent.required && granted}
                      onClick={() => setConsent(consent.id, granted ? 'withdrawn' : 'granted')}
                    >
                      {granted ? t('settings.withdraw') : t('settings.grant')}
                    </Button>
                  </div>
                );
              })}
              {record.consents.some((consent) => consent.required) && (
                <p className="text-[10px] leading-relaxed text-ink-mute">{t('settings.rightsNote')}</p>
              )}
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader title={t('settings.downloadRecords')} icon={Download} />
              <CardBody className="space-y-3">
                <p className="text-[12px] leading-relaxed text-ink-soft">{t('settings.rightsNote')}</p>
                <Button variant="secondary" icon={Download} loading={exporting} onClick={exportData}>
                  {t('settings.dataExport')}
                </Button>
              </CardBody>
            </Card>

            <Card className="border-rose-200">
              <CardHeader title={t('settings.dangerZone')} icon={Trash2} />
              <CardBody className="space-y-3">
                <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.deleteWarning')}</p>
                <Button variant="danger-ghost" icon={Trash2} onClick={() => setDeleteOpen(true)}>
                  {t('settings.deleteAccount')}
                </Button>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <Card>
          <CardHeader title={t('settings.sessions')} description={t('settings.signOutNote')} icon={Laptop} />
          <CardBody className="space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-ink">{t('settings.thisDevice')}</p>
                <Badge tone="success" dot>
                  {t('settings.activeSession')}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-ink-mute">
                {t('common.loggedInAs')} {user.name} · {user.email}
              </p>
            </div>

            {isPatient && sessions.length > 0 && (
              <ul className="divide-y divide-slate-100">
                {sessions.map((session) => (
                  <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-[12px] font-medium text-ink">{session.device || t('settings.thisDevice')}</p>
                      <p className="text-[10px] text-ink-mute">
                        {session.location || '—'} · {t('settings.lastSeen')}: {formatDateTime(session.lastActive, meta.locale)}
                      </p>
                    </div>
                    {session.current ? (
                      <Badge tone="info">{t('settings.activeSession')}</Badge>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => revokeSession(session.id)}>
                        {t('settings.revoke')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {isPatient && sessions.some((session) => !session.current) && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSessions((current) => current.filter((session) => session.current));
                  toast.success(t('common.updated'));
                }}
              >
                {t('settings.revokeAll')}
              </Button>
            )}

            <Button
              variant="secondary"
              icon={LogOut}
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              {t('settings.logoutAll')}
            </Button>
          </CardBody>
        </Card>
      )}

      {tab === 'data' && isPatient && record && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('settings.yourData')} description={t('profile.dataOwnership')} icon={ShieldCheck} />
            <CardBody className="space-y-4">
              <DefinitionList
                items={[
                  { label: t('reports.reportFor'), value: record.patient.name },
                  { label: t('auth.email'), value: record.patient.email },
                  { label: t('auth.mobile'), value: record.patient.mobile || '—' },
                  { label: t('profile.memberSince') || t('common.date'), value: record.patient.memberSince || '—' },
                  { label: t('dashboard.currentMedications'), value: record.medications.length },
                  { label: t('profile.documents'), value: record.documents.length },
                ]}
              />
              <Button variant="secondary" icon={Download} loading={exporting} onClick={exportData}>
                {t('settings.dataExport')}
              </Button>
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.rightsNote')}</p>
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader title={t('settings.consentHistory')} icon={ShieldCheck} />
              <CardBody>
                <ul className="divide-y divide-slate-100">
                  {record.consents.map((consent) => (
                    <li key={consent.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div>
                        <p className="text-[12px] font-medium text-ink">
                          {consentKey(consent.id) ? t(consentKey(consent.id)) : consent.label}
                        </p>
                        <p className="text-[10px] text-ink-mute">{consent.updatedOn}</p>
                      </div>
                      <Badge tone={consent.status === 'granted' ? 'success' : 'warning'}>
                        {consent.status === 'granted' ? t('settings.granted') : t('settings.withdrawn')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>

            <Card className="border-rose-200">
              <CardHeader title={t('settings.deleteAccount')} icon={Trash2} />
              <CardBody className="space-y-3">
                <p className="text-[11px] leading-relaxed text-ink-mute">{t('settings.deleteWarning')}</p>
                <Button variant="danger-ghost" icon={Trash2} onClick={() => setDeleteOpen(true)}>
                  {t('settings.deleteAccount')}
                </Button>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      <DisclaimerNote className="mt-6" />

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('settings.deleteAccount')}
        description={t('settings.deleteWarning')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={deleteConfirm.trim().toUpperCase() !== 'DELETE'}
              onClick={confirmDeletion}
            >
              {t('settings.deleteAccount')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="danger">{t('settings.deleteWarning')}</Alert>
          <Field label={t('settings.confirmDelete')} htmlFor="delete-confirm" required>
            <Input
              id="delete-confirm"
              value={deleteConfirm}
              onChange={(event) => setDeleteConfirm(event.target.value)}
              autoComplete="off"
              placeholder="DELETE"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

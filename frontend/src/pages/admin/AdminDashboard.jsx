import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FlaskConical,
  Globe2,
  Languages,
  Pill,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { coverageByLanguage } from '../../i18n';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  DataTable,
  Field,
  Input,
  Modal,
  ProgressBar,
  Select,
  StatCard,
  Tabs,
} from '../../components/ui';
import { DemoNotice, DisclaimerNote, SeverityBadge } from '../../components/shared/Clinical';
import {
  ADMIN_ACTIVITY,
  ADMIN_USERS,
  AUDIT_LOGS,
  CONSENT_SUMMARY,
  DATA_SOURCES,
  INGESTION_RUNS,
  INTERACTIONS,
  MEDICINES,
  SYSTEM_ERRORS,
} from '../../services/mockData';
import { adminApi, medicineApi, USE_MOCK } from '../../services/api';
import { downloadJson } from '../../utils/export';
import { formatDate } from '../../utils/format';

const TABS = [
  { id: 'overview', labelKey: 'admin.title', icon: Activity },
  { id: 'users', labelKey: 'admin.users', icon: Users },
  { id: 'catalogue', labelKey: 'admin.catalogue', icon: Pill },
  { id: 'sources', labelKey: 'admin.dataSources', icon: Database },
  { id: 'translations', labelKey: 'admin.translationCoverage', icon: Languages },
  { id: 'audit', labelKey: 'admin.auditLogs', icon: ScrollText },
  { id: 'privacy', labelKey: 'admin.privacyConsent', icon: ShieldCheck },
];

const ROLE_TONES = { patient: 'info', doctor: 'success', pharmacist: 'teal', admin: 'purple' };
const STATUS_TONES = { active: 'success', suspended: 'danger', pending: 'warning' };

export default function AdminDashboard() {
  const { t, meta } = useI18n();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'overview';
  const setTab = (id) => setParams({ tab: id }, { replace: true });

  const [users, setUsers] = useState(USE_MOCK ? ADMIN_USERS : []);
  const [overview, setOverview] = useState(null);
  const [activity, setActivity] = useState(USE_MOCK ? ADMIN_ACTIVITY : []);
  const [auditLogs, setAuditLogs] = useState(USE_MOCK ? AUDIT_LOGS : []);
  const [sources, setSources] = useState(USE_MOCK ? DATA_SOURCES : []);
  const [ingestionRuns, setIngestionRuns] = useState(USE_MOCK ? INGESTION_RUNS : []);
  const [errors, setErrors] = useState(USE_MOCK ? SYSTEM_ERRORS : []);
  const [consents, setConsents] = useState(
    USE_MOCK
      ? CONSENT_SUMMARY
      : {
          totalUsers: 0,
          healthConsentGranted: 0,
          sharingConsentGranted: 0,
          researchConsentGranted: 0,
          deletionRequestsOpen: 0,
        }
  );
  const [interactions, setInteractions] = useState(USE_MOCK ? INTERACTIONS : []);
  const [medicines, setMedicines] = useState(USE_MOCK ? MEDICINES : []);
  const [roleFilter, setRoleFilter] = useState('all');
  const [managing, setManaging] = useState(null);
  const [manageDraft, setManageDraft] = useState({ role: 'patient', verified: false, status: 'active' });
  const [catalogueQuery, setCatalogueQuery] = useState('');

  useEffect(() => {
    if (USE_MOCK) return undefined;
    let active = true;
    Promise.allSettled([
      adminApi.overview(),
      adminApi.users(),
      adminApi.activity(),
      adminApi.auditLogs(),
      adminApi.sources(),
      adminApi.ingestion(),
      adminApi.errors(),
      adminApi.consents(),
      medicineApi.list(),
    ]).then((results) => {
      if (!active) return;
      const [overviewRes, usersRes, activityRes, logsRes, sourcesRes, ingestRes, errorsRes, consentsRes, medicinesRes] =
        results;
      if (overviewRes.status === 'fulfilled' && overviewRes.value) setOverview(overviewRes.value);
      if (usersRes.status === 'fulfilled') setUsers(usersRes.value || []);
      if (activityRes.status === 'fulfilled') setActivity(activityRes.value || []);
      if (logsRes.status === 'fulfilled') setAuditLogs(logsRes.value || []);
      if (sourcesRes.status === 'fulfilled') setSources(sourcesRes.value || []);
      if (ingestRes.status === 'fulfilled') setIngestionRuns(ingestRes.value || []);
      if (errorsRes.status === 'fulfilled') setErrors(errorsRes.value || []);
      if (consentsRes.status === 'fulfilled' && consentsRes.value) setConsents(consentsRes.value);
      if (medicinesRes.status === 'fulfilled') setMedicines(medicinesRes.value || []);
    });
    return () => {
      active = false;
    };
  }, []);

  const coverage = useMemo(() => coverageByLanguage(), []);
  const averageCoverage = Math.round(coverage.reduce((sum, item) => sum + item.coverage, 0) / coverage.length);
  const verifiedPros = users.filter((user) => user.verified && ['doctor', 'pharmacist'].includes(user.role)).length;
  const pendingVerifications = users.filter((user) => !user.verified).length;

  const filteredUsers = users.filter((user) => (roleFilter === 'all' ? true : user.role === roleFilter));

  const filteredMedicines = medicines.filter((medicine) => {
    const haystack = `${medicine.brand} ${medicine.name} ${medicine.activeIngredients.join(' ')}`.toLowerCase();
    return haystack.includes(catalogueQuery.trim().toLowerCase());
  });

  const openManage = (user) => {
    setManaging(user);
    setManageDraft({ role: user.role, verified: user.verified, status: user.status });
  };

  const saveManage = async () => {
    if (!managing) return;
    try {
      if (!USE_MOCK) {
        if (manageDraft.role !== managing.role) {
          await adminApi.updateRole(managing.id, manageDraft.role);
        }
        if (Boolean(manageDraft.verified) !== Boolean(managing.verified)) {
          await adminApi.verifyProfessional(managing.id, Boolean(manageDraft.verified));
        }
      }
      setUsers((current) => current.map((user) => (user.id === managing.id ? { ...user, ...manageDraft } : user)));
      setManaging(null);
      toast.success(t('common.saved'));
    } catch {
      toast.error(t('common.errorGeneric'));
    }
  };

  const exportAudit = () => {
    downloadJson(auditLogs, 'medora-audit-log.json');
    toast.success(t('common.download'));
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.administration')}
        title={t('admin.title')}
        description={t('dashboard.adminSubtitle')}
        actions={<Badge tone="purple">{overview?.environment || t('common.demoData')}</Badge>}
      />

      <DemoNotice className="mb-5" />

      <div className="mb-5">
        <Tabs
          items={TABS.map((item) => ({ id: item.id, label: t(item.labelKey), icon: item.icon }))}
          value={tab}
          onChange={setTab}
          ariaLabel={t('admin.sections')}
        />
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t('admin.totalUsers')} value={users.length} icon={Users} tone="brand" />
            <StatCard label={t('admin.verifiedPros')} value={verifiedPros} icon={ShieldCheck} tone="emerald" to="/app/admin?tab=users" />
            <StatCard label={t('admin.pendingVerifications')} value={pendingVerifications} icon={AlertTriangle} tone="amber" to="/app/admin?tab=users" />
            <StatCard label={t('admin.coverage')} value={`${averageCoverage}%`} note={t('admin.translationNote')} icon={Globe2} tone="teal" to="/app/admin?tab=translations" />
          </div>

          <Alert tone="info" title={t('admin.noPatientRecords')} icon={ShieldCheck}>
            {t('admin.privacyNote')}
          </Alert>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title={t('admin.systemHealth')} icon={Activity} />
              <CardBody>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: t('admin.uptime'), value: '99.94%' },
                    { label: t('admin.openErrors'), value: errors.filter((error) => error.status === 'open').length },
                    { label: t('admin.environment'), value: t('admin.staging') },
                    { label: t('admin.mode'), value: t('admin.mockMode') },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-ink-mute">{item.label}</p>
                      <p className="mt-1 text-lg font-semibold text-ink">{item.value}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-ink-mute">{t('common.demoDataNote')}</p>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('admin.activityFeed')} icon={ScrollText} />
              <CardBody>
                <ul className="divide-y divide-slate-100">
                  {activity.map((item) => (
                    <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-medium text-ink">{item.label}</p>
                        <span className="text-[10px] text-ink-mute">{item.time}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-mute">{item.detail}</p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('admin.ingestion')} icon={Database} />
              <CardBody>
                <DataTable
                  caption={t('admin.ingestion')}
                  rows={ingestionRuns}
                  columns={[
                    { key: 'dataset', header: t('admin.sourceName'), render: (row) => <span className="text-[11px]">{row.dataset}</span> },
                    {
                      key: 'status',
                      header: t('common.status'),
                      render: (row) => (
                        <Badge tone={row.status === 'completed' ? 'success' : row.status === 'completed_with_warnings' ? 'warning' : 'neutral'}>
                          {row.status}
                        </Badge>
                      ),
                    },
                    { key: 'records', header: t('admin.sourceRecords'), render: (row) => row.records },
                    { key: 'rejected', header: t('common.warning'), render: (row) => row.rejected },
                  ]}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('admin.errors')} icon={AlertTriangle} />
              <CardBody>
                <DataTable
                  caption={t('admin.errors')}
                  rows={errors}
                  columns={[
                    {
                      key: 'service',
                      header: t('admin.sourceName'),
                      render: (row) => (
                        <div>
                          <p className="text-[11px] font-medium text-ink">{row.service}</p>
                          <p className="text-[10px] text-ink-mute">{row.message}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'status',
                      header: t('common.status'),
                      render: (row) => <Badge tone={row.status === 'open' ? 'danger' : 'success'}>{row.status}</Badge>,
                    },
                    { key: 'lastSeen', header: t('common.lastUpdated'), render: (row) => row.lastSeen },
                  ]}
                />
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-5">
          <Card>
            <CardBody className="flex flex-wrap items-end gap-3">
              <Field label={t('admin.filterByRole')} htmlFor="role-filter" className="w-full sm:w-56">
                <Select id="role-filter" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                  <option value="all">{t('admin.allRoles')}</option>
                  <option value="patient">{t('roles.patient')}</option>
                  <option value="doctor">{t('roles.doctor')}</option>
                  <option value="pharmacist">{t('roles.pharmacist')}</option>
                  <option value="admin">{t('roles.admin')}</option>
                </Select>
              </Field>
              <Badge tone="warning">{pendingVerifications} {t('admin.pendingVerifications')}</Badge>
              <p className="ml-auto text-[10px] leading-relaxed text-ink-mute">{t('common.demoDataNote')}</p>
            </CardBody>
          </Card>

          <DataTable
            caption={t('admin.users')}
            rows={filteredUsers}
            columns={[
              {
                key: 'name',
                header: t('admin.user'),
                render: (row) => (
                  <div>
                    <p className="text-[12px] font-semibold text-ink">{row.name}</p>
                    <p className="text-[10px] text-ink-mute">{row.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: t('admin.role'),
                render: (row) => <Badge tone={ROLE_TONES[row.role] || 'neutral'}>{t(`roles.${row.role}`)}</Badge>,
              },
              {
                key: 'verified',
                header: t('admin.verification'),
                render: (row) => (
                  <Badge tone={row.verified ? 'success' : 'warning'}>
                    {row.verified ? t('admin.verified') : t('admin.unverified')}
                  </Badge>
                ),
              },
              {
                key: 'status',
                header: t('common.status'),
                render: (row) => <Badge tone={STATUS_TONES[row.status] || 'neutral'}>{row.status}</Badge>,
              },
              { key: 'joined', header: t('admin.joined'), render: (row) => formatDate(row.joined, meta.locale) },
              {
                key: 'lastActive',
                header: t('admin.lastActive'),
                render: (row) => formatDate(row.lastActive, meta.locale),
              },
              {
                key: 'actions',
                header: t('common.actions'),
                render: (row) => (
                  <Button size="sm" variant="secondary" onClick={() => openManage(row)}>
                    {t('common.edit')}
                  </Button>
                ),
              },
            ]}
          />

          <p className="text-[10px] leading-relaxed text-ink-mute">{t('admin.auditNote')}</p>
        </div>
      )}

      {tab === 'catalogue' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label={t('admin.catalogue')} value={medicines.length} icon={Pill} tone="brand" />
            <StatCard label={t('admin.ingredients')} value={new Set(medicines.flatMap((item) => item.activeIngredients || [])).size} icon={FlaskConical} tone="teal" />
            <StatCard label={t('admin.dataQuality')} value={interactions.length} note={t('admin.catalogue')} icon={Database} tone="amber" />
          </div>

          <Card>
            <CardHeader
              title={t('admin.catalogue')}
              description={t('admin.dataQuality')}
              icon={Pill}
              action={<Badge tone="purple">{t('common.demoData')}</Badge>}
            />
            <CardBody className="space-y-3">
              <Input
                value={catalogueQuery}
                onChange={(event) => setCatalogueQuery(event.target.value)}
                placeholder={`${t('common.search')}…`}
                aria-label={t('common.search')}
              />
              <DataTable
                caption={t('admin.catalogue')}
                rows={filteredMedicines}
                columns={[
                  {
                    key: 'brand',
                    header: t('medicine.brand'),
                    render: (row) => (
                      <div>
                        <p className="clinical-term text-[12px] font-semibold text-ink">{row.brand}</p>
                        <p className="clinical-term text-[10px] text-ink-mute">
                          {row.name} · {row.strength} · {row.form}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'active',
                    header: t('medicine.activeIngredients'),
                    render: (row) => (
                      <span className="text-[11px] text-ink-soft">{row.activeIngredients.join(', ')}</span>
                    ),
                  },
                  {
                    key: 'inactive',
                    header: t('medicine.inactiveIngredients'),
                    render: (row) => <span className="text-[11px] text-ink-mute">{row.inactiveIngredients.length}</span>,
                  },
                  { key: 'manufacturer', header: t('medicine.manufacturer'), render: (row) => row.manufacturer },
                  {
                    key: 'status',
                    header: t('common.status'),
                    render: () => <Badge tone="info">{t('common.demoData')}</Badge>,
                  },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('admin.dataSources')} description={t('interaction.demoEvidence')} icon={FlaskConical} />
            <CardBody>
              <DataTable
                caption={t('admin.dataSources')}
                rows={interactions}
                columns={[
                  {
                    key: 'ingredients',
                    header: t('medicine.activeIngredients'),
                    render: (row) => <span className="clinical-term text-[11px]">{row.ingredients.join(' + ')}</span>,
                  },
                  {
                    key: 'severity',
                    header: t('interaction.severity'),
                    render: (row) => <SeverityBadge severity={row.severity} />,
                  },
                  {
                    key: 'evidenceLevel',
                    header: t('interaction.evidenceLevel'),
                    render: (row) => <span className="text-[11px] text-ink-mute">{row.evidenceLevel}</span>,
                  },
                  { key: 'lastReviewed', header: t('interaction.lastReviewed'), render: (row) => row.lastReviewed },
                ]}
              />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'sources' && (
        <div className="space-y-5">
          <Card>
            <CardHeader title={t('admin.dataSources')} icon={Database} />
            <CardBody>
              <DataTable
                caption={t('admin.dataSources')}
                rows={sources}
                columns={[
                  {
                    key: 'name',
                    header: t('admin.sourceName'),
                    render: (row) => (
                      <div>
                        <p className="text-[12px] font-medium text-ink">{row.name}</p>
                        <p className="text-[10px] text-ink-mute">{row.note}</p>
                      </div>
                    ),
                  },
                  { key: 'type', header: t('admin.sourceType'), render: (row) => row.type },
                  {
                    key: 'status',
                    header: t('admin.sourceStatus'),
                    render: (row) => (
                      <Badge tone={row.status === 'Not connected' ? 'warning' : 'info'}>{row.status}</Badge>
                    ),
                  },
                  { key: 'records', header: t('admin.sourceRecords'), render: (row) => row.records },
                  { key: 'updated', header: t('admin.sourceUpdated'), render: (row) => row.updated },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('admin.ingestion')} icon={Activity} />
            <CardBody>
              <DataTable
                caption={t('admin.ingestion')}
                rows={ingestionRuns}
                columns={[
                  { key: 'dataset', header: t('admin.sourceName'), render: (row) => row.dataset },
                  { key: 'started', header: t('common.date'), render: (row) => row.started },
                  {
                    key: 'status',
                    header: t('common.status'),
                    render: (row) => (
                      <Badge tone={row.status === 'completed' ? 'success' : row.status === 'completed_with_warnings' ? 'warning' : 'neutral'}>
                        {row.status}
                      </Badge>
                    ),
                  },
                  { key: 'records', header: t('admin.sourceRecords'), render: (row) => row.records },
                  { key: 'rejected', header: t('common.warning'), render: (row) => row.rejected },
                  { key: 'duration', header: t('common.details'), render: (row) => row.duration },
                ]}
              />
            </CardBody>
          </Card>

          <Alert tone="warning">{t('admin.translationNote')}</Alert>
        </div>
      )}

      {tab === 'translations' && (
        <div className="space-y-5">
          <Card>
            <CardHeader title={t('admin.translationCoverage')} description={t('admin.translationNote')} icon={Languages} />
            <CardBody className="space-y-4">
              {coverage.map((item) => (
                <div key={item.code} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-ink" lang={item.code}>
                        {item.label} <span className="text-[11px] font-normal text-ink-mute">({item.english})</span>
                      </p>
                      <p className="text-[10px] text-ink-mute">{item.code}</p>
                    </div>
                    <Badge tone={item.medicallyVerified ? 'success' : 'warning'}>
                      {item.medicallyVerified ? t('roles.verified') : t('common.notVerified')}
                    </Badge>
                  </div>
                  <ProgressBar value={item.coverage} className="mt-2.5" tone={item.medicallyVerified ? 'emerald' : 'brand'} />
                  <p className="mt-1 text-[10px] text-ink-mute">{item.coverage}% · {t('admin.translationCoverage')}</p>
                </div>
              ))}
            </CardBody>
          </Card>

          <Alert tone="info" title={t('common.notVerified')}>
            {t('admin.translationNote')}
          </Alert>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title={t('admin.auditLogs')}
              description={t('admin.auditNote')}
              icon={ScrollText}
              action={
                <Button size="sm" variant="secondary" icon={Download} onClick={exportAudit}>
                  {t('admin.exportAudit')}
                </Button>
              }
            />
            <CardBody>
              <DataTable
                caption={t('admin.auditLogs')}
                rows={auditLogs}
                columns={[
                  { key: 'actor', header: t('admin.auditActor'), render: (row) => row.actor },
                  {
                    key: 'action',
                    header: t('admin.auditAction'),
                    render: (row) => <span className="clinical-term text-[11px]">{row.action}</span>,
                  },
                  { key: 'target', header: t('admin.auditTarget'), render: (row) => row.target },
                  { key: 'timestamp', header: t('admin.auditTimestamp'), render: (row) => row.timestamp },
                  { key: 'session', header: t('admin.auditIp'), render: (row) => row.session },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('admin.errors')} icon={AlertTriangle} />
            <CardBody>
              <DataTable
                caption={t('admin.errors')}
                rows={errors}
                columns={[
                  { key: 'service', header: t('admin.sourceName'), render: (row) => row.service },
                  { key: 'message', header: t('common.details'), render: (row) => row.message },
                  {
                    key: 'status',
                    header: t('common.status'),
                    render: (row) => <Badge tone={row.status === 'open' ? 'danger' : 'success'}>{row.status}</Badge>,
                  },
                  { key: 'lastSeen', header: t('common.lastUpdated'), render: (row) => row.lastSeen },
                ]}
              />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t('admin.consentSummary')} value={consents.totalUsers} icon={Users} tone="brand" />
            <StatCard label={t('settings.healthConsent')} value={consents.healthConsentGranted} icon={ShieldCheck} tone="emerald" />
            <StatCard label={t('settings.sharingConsent')} value={consents.sharingConsentGranted} icon={ShieldCheck} tone="teal" />
            <StatCard label={t('admin.pendingVerifications')} value={consents.deletionRequestsOpen} note={t('profile.deleteRequested')} icon={AlertTriangle} tone="amber" />
          </div>

          <Card>
            <CardHeader title={t('admin.privacyConsent')} description={t('admin.privacyNote')} icon={ShieldCheck} />
            <CardBody className="space-y-3">
              <p className="text-[12px] leading-relaxed text-ink-soft">{t('admin.privacyNote')}</p>
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('legal.privacyBody')}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { label: t('settings.healthConsent'), value: consents.healthConsentGranted },
                  { label: t('settings.sharingConsent'), value: consents.sharingConsentGranted },
                  { label: t('settings.researchConsent'), value: consents.researchConsentGranted },
                  { label: t('settings.deleteRequestSubmitted'), value: consents.deletionRequestsOpen },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <span className="text-[11px] text-ink-soft">{item.label}</span>
                    <span className="text-sm font-semibold text-ink">{item.value}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-950">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {t('dashboard.noPatientRecords')}
              </div>
            </CardBody>
          </Card>

          <DisclaimerNote />
        </div>
      )}

      <Modal
        open={Boolean(managing)}
        onClose={() => setManaging(null)}
        title={t('admin.roleManagement')}
        description={managing ? `${managing.name} · ${managing.email}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setManaging(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={saveManage}>{t('common.saveChanges')}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="info">{t('common.demoDataNote')}</Alert>
          <Field label={t('admin.role')} htmlFor="manage-role">
            <Select
              id="manage-role"
              value={manageDraft.role}
              onChange={(event) => setManageDraft({ ...manageDraft, role: event.target.value })}
            >
              <option value="patient">{t('roles.patient')}</option>
              <option value="doctor">{t('roles.doctor')}</option>
              <option value="pharmacist">{t('roles.pharmacist')}</option>
              <option value="admin">{t('roles.admin')}</option>
            </Select>
          </Field>
          <Field label={t('common.status')} htmlFor="manage-status">
            <Select
              id="manage-status"
              value={manageDraft.status}
              onChange={(event) => setManageDraft({ ...manageDraft, status: event.target.value })}
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
          </Field>
          <Checkbox
            id="manage-verified"
            label={t('admin.verification')}
            checked={manageDraft.verified}
            onChange={(event) => setManageDraft({ ...manageDraft, verified: event.target.checked })}
          />
          <p className="text-[10px] leading-relaxed text-ink-mute">{t('admin.auditNote')}</p>
        </div>
      </Modal>
    </div>
  );
}

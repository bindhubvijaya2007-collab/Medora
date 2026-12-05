import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CloudOff,
  FileText,
  GitCompareArrows,
  Layers,
  MapPin,
  Pill,
  Plus,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  ClipboardCheck,
  ChevronRight,
  Search,
  Download,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import PageHeader from '../../components/layout/PageHeader';
import { AreaChart, BarChart, DonutChart } from '../../components/charts/Charts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  EmptyState,
  PageLoader,
  StatCard,
} from '../../components/ui';
import { DemoNotice, SeverityBadge } from '../../components/shared/Clinical';
import { formatDate, formatDateTime } from '../../utils/format';

const checkTone = (kind, category) => {
  if (kind === 'allergy') {
    if (category === 'known_conflict') return { tone: 'danger', key: 'medicine.resultKnownConflict' };
    if (category === 'potential_review') return { tone: 'warning', key: 'medicine.resultPotentialReview' };
    if (category === 'insufficient') return { tone: 'warning', key: 'medicine.resultInsufficient' };
    return { tone: 'neutral', key: 'medicine.resultNoMatch' };
  }
  if (kind === 'interaction') {
    if (category === 'serious') return { tone: 'danger', key: 'interaction.resultSerious' };
    if (category === 'potential') return { tone: 'warning', key: 'interaction.resultPotential' };
    if (category === 'insufficient') return { tone: 'warning', key: 'interaction.resultInsufficient' };
    return { tone: 'neutral', key: 'interaction.resultNone' };
  }
  if (category === 'confirmed') return { tone: 'warning', key: 'duplication.resultConfirmed' };
  if (category === 'possible') return { tone: 'warning', key: 'duplication.resultPossible' };
  if (category === 'insufficient') return { tone: 'warning', key: 'duplication.resultInsufficient' };
  return { tone: 'neutral', key: 'duplication.resultNone' };
};

export default function PatientDashboard() {
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const { record, loading, error, unreadCount, activeMedications, openAlerts, pending, lastSync, downloads } = useData();

  if (loading && !record) return <PageLoader label={t('common.loading')} />;

  if (error && !record) {
    return (
      <Alert
        tone="danger"
        title={t('common.errorGeneric')}
        action={
          <Button size="sm" variant="secondary" onClick={() => window.location.reload()} icon={RefreshCw}>
            {t('common.tryAgain')}
          </Button>
        }
      >
        {error.message}
      </Alert>
    );
  }

  if (!record) return <EmptyState title={t('common.noData')} />;

  const knownAllergies = record.allergies.filter((item) => item.type === 'known');
  const suspectedAllergies = record.allergies.filter((item) => item.type === 'suspected');
  const pendingReviews = record.reviews.filter((item) => item.status !== 'completed');
  const activeReminders = record.reminders.filter((item) => item.status === 'active');
  const pausedReminders = record.reminders.filter((item) => item.status !== 'active');

  const nextReminder = activeReminders
    .flatMap((reminder) => reminder.times.map((time) => ({ ...reminder, time })))
    .sort((a, b) => a.time.localeCompare(b.time))[0];

  const checkRows = [
    ...record.allergyChecks.map((item) => ({ ...item, kind: 'allergy', label: t('nav.allergies') })),
    ...record.interactionChecks.map((item) => ({ ...item, kind: 'interaction', label: t('nav.interactions') })),
    ...record.duplicationChecks.map((item) => ({
      ...item,
      kind: 'duplication',
      label: t('nav.duplication'),
      summary: `${item.first} + ${item.second}`,
      category: item.category,
    })),
    ...record.screeningHistory.map((item) => ({
      ...item,
      kind: 'screening',
      label: t('nav.screening'),
      summary: item.symptoms.join(', '),
      category: item.result,
    })),
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  const chartData = [
    { label: t('nav.allergies'), value: record.allergyChecks.length, color: '#3376f7' },
    { label: t('nav.interactions'), value: record.interactionChecks.length, color: '#169f99' },
    { label: t('nav.duplication'), value: record.duplicationChecks.length, color: '#7c5cff' },
    { label: t('nav.screening'), value: record.screeningHistory.length, color: '#f59e0b' },
  ];

  const trend = [
    { label: 'Sep', value: Math.max(record.allergyChecks.length - 2, 0) },
    { label: 'Oct', value: 1 },
    { label: 'Nov', value: 3 },
    { label: 'Dec', value: record.allergyChecks.length + record.interactionChecks.length },
  ];

  const quickActions = [
    { to: '/app/medicine-checker', label: t('dashboard.checkMedicine'), icon: Search, tone: 'bg-brand-50 text-brand-700' },
    { to: '/app/interactions', label: t('dashboard.checkInteractions'), icon: GitCompareArrows, tone: 'bg-teal-50 text-teal-700' },
    { to: '/app/allergies', label: t('dashboard.addAllergy'), icon: Plus, tone: 'bg-rose-50 text-rose-700' },
    { to: '/app/pharmacy', label: t('dashboard.findPharmacy'), icon: MapPin, tone: 'bg-amber-50 text-amber-700' },
    { to: '/app/reports', label: t('dashboard.downloadReport'), icon: Download, tone: 'bg-violet-50 text-violet-700' },
    { to: '/app/reminders', label: t('nav.reminders'), icon: CalendarClock, tone: 'bg-sky-50 text-sky-700' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={formatDate(new Date(), meta.locale, { weekday: 'long', day: '2-digit', month: 'long' })}
        title={`${t('dashboard.welcome')}, ${user?.name?.split(' ')[0] || ''}`}
        description={t('dashboard.patientGreeting')}
        actions={
          <Link to="/app/reports">
            <Button icon={FileText}>{t('dashboard.downloadReport')}</Button>
          </Link>
        }
      />

      <DemoNotice className="mb-6" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('dashboard.currentMedications')}
          value={activeMedications.length}
          note={`${record.previousMedications.length} ${t('dashboard.previousMedications').toLowerCase()}`}
          icon={Pill}
          tone="brand"
          to="/app/interactions"
        />
        <StatCard
          label={t('dashboard.knownAllergies')}
          value={knownAllergies.length}
          note={`${suspectedAllergies.length} ${t('dashboard.suspectedAllergies').toLowerCase()}`}
          icon={ShieldAlert}
          tone="rose"
          to="/app/allergies"
        />
        <StatCard
          label={t('dashboard.alerts')}
          value={openAlerts.length}
          note={openAlerts.length === 0 ? t('dashboard.allClear') : t('common.reviewRecommended')}
          icon={AlertTriangle}
          tone="amber"
          to="/app/duplication"
        />
        <StatCard
          label={t('notifications.title')}
          value={unreadCount}
          note={`${pendingReviews.length} ${t('dashboard.pendingReviews').toLowerCase()}`}
          icon={Bell}
          tone="teal"
          to="/app/notifications"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {/* Medications and allergies snapshot */}
          <Card>
            <CardHeader
              title={t('dashboard.healthSnapshot')}
              description={t('dashboard.dataNote')}
              icon={Pill}
              action={
                <Link to="/app/profile" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
                  {t('common.viewAll')}
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              }
            />
            <CardBody className="space-y-5">
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-ink">{t('dashboard.currentMedications')}</h3>
                  <Badge tone="info">{activeMedications.length}</Badge>
                </div>
                {activeMedications.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('dashboard.noMedications')}</p>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {activeMedications.slice(0, 4).map((medication) => (
                      <li key={medication.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                        <p className="clinical-term text-[13px] font-semibold text-ink">{medication.brand}</p>
                        <p className="clinical-term text-[11px] text-ink-mute">
                          {medication.name} · {medication.strength}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-ink-soft">{medication.dosage}</p>
                        <Badge tone={medication.source === 'professional' ? 'success' : 'neutral'} className="mt-1.5">
                          {medication.source === 'professional' ? t('profile.clinicianConfirmed') : t('profile.patientEntered')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-ink">{t('dashboard.knownAllergies')}</h3>
                  <Link to="/app/allergies" className="text-[12px] font-semibold text-brand-700 hover:underline">
                    {t('common.viewAll')}
                  </Link>
                </div>
                {record.allergies.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('dashboard.noAllergies')}</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {record.allergies.map((allergy) => (
                      <li key={allergy.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5">
                        <span className="clinical-term text-[12px] font-medium text-ink">{allergy.allergen}</span>
                        <SeverityBadge severity={allergy.severity} />
                        {allergy.type === 'suspected' && <Badge tone="neutral">{t('allergy.suspected')}</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-ink">{t('profile.conditions')}</h3>
                  <Badge tone="neutral">{record.conditions.length}</Badge>
                </div>
                <ul className="space-y-1.5">
                  {record.conditions.map((condition) => (
                    <li key={condition.id} className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
                      <span className="font-medium text-ink">{condition.name}</span>
                      <Badge tone={condition.type === 'clinician' ? 'success' : 'info'}>
                        {condition.type === 'clinician' ? t('profile.professionalRecorded') : t('profile.patientReported')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </CardBody>
          </Card>

          {/* Recent checks */}
          <Card>
            <CardHeader
              title={t('dashboard.recentActivity')}
              description={`${t('dashboard.recentAllergyChecks')} · ${t('dashboard.recentInteractionChecks')}`}
              icon={ClipboardCheck}
              action={
                <Link to="/app/medicine-checker" className="text-[13px] font-semibold text-brand-700 hover:underline">
                  {t('common.viewAll')}
                </Link>
              }
            />
            <div className="p-4 sm:p-5">
              {checkRows.length === 0 ? (
                <EmptyState icon={ClipboardCheck} title={t('dashboard.noChecks')} description={t('dashboard.dataNote')} />
              ) : (
                <DataTable
                  caption={t('dashboard.recentActivity')}
                  rows={checkRows}
                  columns={[
                    {
                      key: 'kind',
                      header: t('common.details'),
                      render: (row) => (
                        <div>
                          <p className="text-[13px] font-medium text-ink">{row.label}</p>
                          <p className="text-[11px] text-ink-mute">{row.medicineName || row.medicineNames?.join(', ') || row.screeningSummary}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'category',
                      header: t('common.status'),
                      render: (row) => {
                        const config = checkTone(row.kind, row.category);
                        return <Badge tone={config.tone}>{t(config.key)}</Badge>;
                      },
                    },
                    { key: 'date', header: t('common.date'), render: (row) => formatDate(row.date, meta.locale) },
                    {
                      key: 'summary',
                      header: t('common.summary'),
                      className: 'max-w-[320px]',
                      render: (row) => <span className="text-[12px] leading-relaxed text-ink-mute">{row.summary || '—'}</span>,
                    },
                  ]}
                />
              )}
            </div>
          </Card>

          {/* Recent documents */}
          <Card>
            <CardHeader
              title={t('dashboard.recentRecords')}
              description={t('profile.documentNote')}
              icon={FileText}
              action={
                <Link to="/app/reports" className="text-[13px] font-semibold text-brand-700 hover:underline">
                  {t('common.viewAll')}
                </Link>
              }
            />
            <CardBody>
              {record.documents.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('profile.noDocuments')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.documents.slice(0, 3).map((document) => (
                    <li key={document.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                        <FileText aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{document.name}</p>
                        <p className="text-[11px] text-ink-mute">
                          {document.type} · {formatDate(document.uploadedOn, meta.locale)}
                        </p>
                      </div>
                      <Badge tone={document.source === 'clinician' ? 'success' : 'neutral'}>
                        {document.source === 'clinician' ? t('reports.labels.clinician') : t('reports.labels.imported')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <Card>
            <CardHeader title={t('dashboard.quickActions')} icon={Plus} />
            <CardBody className="grid grid-cols-2 gap-2">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                  >
                    <span className={`grid h-8 w-8 place-items-center rounded-lg ${action.tone}`}>
                      <Icon aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <span className="text-[12px] font-medium leading-snug text-ink">{action.label}</span>
                  </Link>
                );
              })}
            </CardBody>
          </Card>

          {openAlerts.length > 0 && (
            <Card>
              <CardHeader title={t('dashboard.alerts')} icon={AlertTriangle} action={<Badge tone="warning">{openAlerts.length}</Badge>} />
              <CardBody className="space-y-3">
                {openAlerts.map((alert) => (
                  <div key={alert.id} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-amber-950">{alert.title}</p>
                      <SeverityBadge severity={alert.severity} />
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-900/90">{alert.body}</p>
                  </div>
                ))}
                <Link to="/app/duplication" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                  {t('nav.duplication')}
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={t('dashboard.reminders')} icon={CalendarClock} />
            <CardBody>
              {activeReminders.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noReminders')}</p>
              ) : (
                <>
                  <div className="mb-4">
                    <DonutChart
                      centerValue={activeReminders.length}
                      centerLabel={t('common.active')}
                      segments={[
                        { label: t('reminders.active'), value: activeReminders.length, color: '#169f99' },
                        { label: t('reminders.paused'), value: pausedReminders.length, color: '#cbd5e1' },
                      ]}
                    />
                  </div>
                  {nextReminder && (
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] uppercase tracking-wide text-ink-mute">{t('reminders.nextDose')}</p>
                      <p className="mt-1 text-[13px] font-semibold text-ink">{nextReminder.medicineName}</p>
                      <p className="text-[12px] text-ink-mute">
                        {nextReminder.time} · {nextReminder.dose}
                      </p>
                    </div>
                  )}
                  <Link to="/app/reminders" className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                    {t('common.viewAll')}
                    <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </Link>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('dashboard.offlineStatus')} icon={CloudOff} />
            <CardBody className="space-y-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-ink-mute">{t('offline.savedRecords')}</span>
                <span className="font-semibold text-ink">{downloads.length}</span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-ink-mute">{t('offline.lastSync')}</span>
                <span className="text-right font-medium text-ink">{lastSync ? formatDateTime(lastSync, meta.locale) : '—'}</span>
              </div>
              {pending > 0 && (
                <Badge tone="warning">
                  {pending} {t('offline.unsyncedChanges').toLowerCase()}
                </Badge>
              )}
              <Link to="/app/offline" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                {t('offline.manage')}
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </CardBody>
          </Card>

          {pendingReviews.length > 0 && (
            <Card>
              <CardHeader title={t('dashboard.pendingReviews')} icon={ClipboardCheck} action={<Badge tone="warning">{pendingReviews.length}</Badge>} />
              <CardBody className="space-y-2">
                {pendingReviews.map((review) => (
                  <Link
                    key={review.id}
                    to="/app/reviews"
                    className="block rounded-lg border border-slate-200 p-3 transition hover:border-brand-200"
                  >
                    <p className="text-[12px] font-semibold text-ink">{review.subject}</p>
                    <p className="mt-0.5 text-[11px] text-ink-mute">
                      {t(`reviews.${review.status === 'in_progress' ? 'inProgress' : 'pending'}`)} · {formatDate(review.requestedOn, meta.locale)}
                    </p>
                  </Link>
                ))}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={t('dashboard.notifications')} icon={Bell} action={<Badge tone="info">{unreadCount}</Badge>} />
            <CardBody className="space-y-2">
              {record.notifications.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noNotifications')}</p>
              ) : (
                record.notifications.slice(0, 3).map((notification) => (
                  <Link
                    key={notification.id}
                    to={notification.link}
                    className="block rounded-lg px-2 py-2 transition hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-2">
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${notification.read ? 'bg-slate-300' : 'bg-brand-600'}`} />
                      <div>
                        <p className={`text-[12px] leading-snug ${notification.read ? 'text-ink-mute' : 'font-medium text-ink'}`}>
                          {notification.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink-mute">{formatDate(notification.date, meta.locale)}</p>
                      </div>
                    </div>
                  </Link>
                ))
              )}
              <Link to="/app/notifications" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">
                {t('common.viewAll')}
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader title={t('dashboard.recentAllergyChecks')} description={t('common.demoData')} icon={ShieldAlert} />
          <CardBody>
            <BarChart data={chartData} label={t('dashboard.recentActivity')} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('dashboard.screeningResults')} description={t('screening.notDiagnosis')} icon={Stethoscope} />
          <CardBody>
            <AreaChart data={trend} label={t('dashboard.recentActivity')} />
            <div className="mt-4 flex flex-wrap gap-2">
              {record.screeningHistory.slice(0, 1).map((screening) => (
                <Badge key={screening.id} tone={screening.result === 'urgent' ? 'danger' : screening.result === 'high' ? 'warning' : 'info'}>
                  {t(`screening.result${screening.result.charAt(0).toUpperCase()}${screening.result.slice(1)}`)}
                </Badge>
              ))}
              <Link to="/app/screening" className="text-[12px] font-semibold text-brand-700 hover:underline">
                {t('screening.title')}
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

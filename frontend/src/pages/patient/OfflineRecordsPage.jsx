import { useState } from 'react';
import {
  CloudOff,
  Download,
  Eye,
  FileText,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import useOnlineStatus from '../../hooks/useOnlineStatus';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Modal,
  PageLoader,
  ProgressBar,
  Toggle,
} from '../../components/ui';
import { DisclaimerNote } from '../../components/shared/Clinical';
import { formatDateTime, formatBytes } from '../../utils/format';

const RECORD_TYPES = [
  {
    type: 'report',
    label: 'reports.pdfTitle',
    description: 'reports.subtitle',
    icon: FileText,
    build: (record) => ({
      generatedAt: new Date().toISOString(),
      patient: record.patient,
      allergies: record.allergies,
      medications: record.medications,
      previousMedications: record.previousMedications,
      conditions: record.conditions,
      measurements: record.measurements,
      documents: record.documents,
      reviews: record.reviews,
      alerts: record.alerts,
    }),
  },
  { type: 'allergies', label: 'allergy.title', description: 'allergy.subtitle', icon: ShieldCheck, build: (record) => record.allergies },
  { type: 'medications', label: 'dashboard.currentMedications', description: 'profile.medications', icon: FileText, build: (record) => ({ current: record.medications, previous: record.previousMedications }) },
  {
    type: 'checks',
    label: 'reports.sections.checks',
    description: 'reports.sections.interactions',
    icon: FileText,
    build: (record) => ({
      allergyChecks: record.allergyChecks,
      interactionChecks: record.interactionChecks,
      duplicationChecks: record.duplicationChecks,
      screeningHistory: record.screeningHistory,
    }),
  },
  { type: 'review_documents', label: 'reviews.title', description: 'reviews.subtitle', icon: FileText, build: (record) => record.reviews },
];

export default function OfflineRecordsPage() {
  const { t, meta } = useI18n();
  const {
    record,
    loading,
    downloads,
    pending,
    lastSync,
    syncNow,
    saveOfflineRecord,
    removeOfflineRecord,
    clearAllDownloads,
    updatePreferences,
  } = useData();
  const { toast } = useToast();
  const { online } = useOnlineStatus();
  const [syncing, setSyncing] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [conflicts, setConflicts] = useState([]);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const handleSync = async () => {
    setSyncing(true);
    setConflicts([]);
    try {
      await syncNow();
    } catch (error) {
      if (error?.code === 'sync_conflict') {
        setConflicts(error.conflicts || []);
        toast.error(t('offline.syncConflict'));
      } else {
        toast.error(t('offline.syncFailed'));
      }
    } finally {
      setSyncing(false);
    }
  };

  const saveType = (entry) => {
    saveOfflineRecord(entry.type, t(entry.label), entry.build(record));
    toast.success(t('offline.downloaded'));
  };

  const savedCount = downloads.length;
  const totalBytes = downloads.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.records')}
        title={t('offline.title')}
        description={t('offline.subtitle')}
        actions={
          <Button icon={RefreshCw} onClick={handleSync} loading={syncing} disabled={!online}>
            {t('offline.retrySync')}
          </Button>
        }
      />

      <Alert
        tone={online ? 'success' : 'warning'}
        className="mb-5"
        icon={online ? Wifi : WifiOff}
        title={online ? t('offline.online') : t('offline.offline')}
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
          <span>
            {t('offline.lastSync')}: {lastSync ? formatDateTime(lastSync, meta.locale) : t('offline.neverSynced')}
          </span>
          <span>
            {t('offline.unsyncedChanges')}: {pending}
          </span>
          {!online && <span>{t('offline.outdatedWarning')}</span>}
        </div>
      </Alert>

      {conflicts.length > 0 && (
        <Alert
          tone="warning"
          className="mb-5"
          title={t('offline.syncConflict')}
        >
          <p>{t('offline.syncConflictBody', { count: conflicts.length })}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px]">
            {conflicts.map((conflict) => (
              <li key={conflict.recordType}>
                {conflict.recordType.replaceAll('_', ' ')}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-[12px] text-ink-mute">{t('offline.savedRecords')}</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{savedCount}</p>
        </div>
        <div className="card p-4">
          <p className="text-[12px] text-ink-mute">{t('offline.storageUsed')}</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{formatBytes(totalBytes)}</p>
          <ProgressBar value={Math.min((totalBytes / (2 * 1024 * 1024)) * 100, 100)} className="mt-2" />
        </div>
        <div className="card p-4">
          <p className="text-[12px] text-ink-mute">{t('offline.unsyncedChanges')}</p>
          <p className="mt-1 text-2xl font-semibold text-ink">{pending}</p>
          <p className="mt-1 text-[10px] text-ink-mute">{t('offline.pendingNote')}</p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t('offline.downloadForOffline')} description={t('offline.requiresConnectionList')} icon={Download} />
          <CardBody className="space-y-2.5">
            {RECORD_TYPES.map((entry) => {
              const Icon = entry.icon;
              const saved = downloads.find((item) => item.type === entry.type);
              return (
                <div key={entry.type} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-ink">{t(entry.label)}</p>
                    <p className="text-[10px] text-ink-mute">{t(entry.description)}</p>
                    {saved && (
                      <p className="mt-0.5 text-[10px] text-emerald-700">
                        {t('offline.savedOn')}: {formatDateTime(saved.savedAt, meta.locale)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {saved && (
                      <>
                        <Button size="sm" variant="ghost" icon={Eye} onClick={() => setViewing(saved)}>
                          {t('common.view')}
                        </Button>
                        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => removeOfflineRecord(entry.type)}>
                          {t('offline.removeDownload')}
                        </Button>
                      </>
                    )}
                    <Button size="sm" variant="secondary" icon={Download} onClick={() => saveType(entry)}>
                      {saved ? t('common.refresh') : t('offline.download')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title={t('offline.manage')} icon={HardDrive} action={<Badge tone="purple">{t('common.demoData')}</Badge>} />
            <CardBody>
              {downloads.length === 0 ? (
                <EmptyState icon={CloudOff} title={t('offline.noDownloads')} description={t('offline.downloadForOffline')} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {downloads.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-medium text-ink">{item.title}</p>
                        <p className="text-[10px] text-ink-mute">
                          {formatDateTime(item.savedAt, meta.locale)} · {formatBytes(item.sizeBytes)}
                          {item.type === 'report' ? ` · ${t('offline.stale')}` : ''}
                        </p>
                      </div>
                      <Button size="sm" variant="ghost" icon={Eye} onClick={() => setViewing(item)}>
                        {t('offline.viewSaved')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {downloads.length > 0 && (
                <Button variant="danger-ghost" size="sm" icon={Trash2} className="mt-3" onClick={() => setClearOpen(true)}>
                  {t('offline.clearAll')}
                </Button>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('offline.lowDataMode')} icon={Wifi} />
            <CardBody className="space-y-3">
              <Toggle
                label={t('offline.lowDataMode')}
                checked={Boolean(record.preferences?.lowDataMode)}
                onChange={(event) => updatePreferences({ lowDataMode: event.target.checked })}
              />
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('offline.lowDataNote')}</p>
              <div className="rounded-lg bg-amber-50 p-3">
                <p className="text-[11px] font-semibold text-amber-950">{t('offline.offlineUnavailable')}</p>
                <p className="mt-1 text-[10px] leading-relaxed text-amber-900/85">{t('offline.requiresConnectionList')}</p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('offline.storageNote')} icon={ShieldCheck} />
            <CardBody>
              <p className="text-[11px] leading-relaxed text-ink-soft">{t('offline.storageNote')}</p>
              <DisclaimerNote className="mt-3" />
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.title || t('offline.viewSaved')}
        description={viewing ? `${t('offline.savedOn')}: ${formatDateTime(viewing.savedAt, meta.locale)}` : ''}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setViewing(null)}>
            {t('common.close')}
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert tone="warning">{t('offline.outdatedWarning')}</Alert>
          <pre className="max-h-[55vh] overflow-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-relaxed text-slate-100">
            {JSON.stringify(viewing?.payload, null, 2)}
          </pre>
          <p className="text-[10px] text-ink-mute">{t('common.demoDataNote')}</p>
        </div>
      </Modal>

      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title={t('offline.clearAll')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setClearOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearAllDownloads();
                setClearOpen(false);
              }}
            >
              {t('common.remove')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">{t('offline.storageNote')}</p>
      </Modal>
    </div>
  );
}

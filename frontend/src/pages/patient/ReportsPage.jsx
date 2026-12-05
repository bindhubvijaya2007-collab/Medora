import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  Printer,
  Share2,
  ShieldCheck,
} from 'lucide-react';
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
  DataTable,
  DefinitionList,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
} from '../../components/ui';
import { DataOriginBadge, DemoNotice, DisclaimerNote, SourceLine } from '../../components/shared/Clinical';
import { SHARE_RECIPIENTS } from '../../services/mockData';
import { reportsApi, professionalApi, USE_MOCK } from '../../services/api';
import { formatDate, formatDateTime } from '../../utils/format';
import { downloadCsv, downloadJson, htmlTable, printHtmlDocument, reportHtml } from '../../utils/export';

const cap = (level = '') => level.charAt(0).toUpperCase() + level.slice(1);

const REVIEW_STATUS_KEYS = {
  pending: 'reviews.pending',
  in_progress: 'reviews.inProgress',
  completed: 'reviews.completed',
};

export default function ReportsPage() {
  const { t, meta } = useI18n();
  const { record, loading, saveOfflineRecord } = useData();
  const { toast } = useToast();

  const [period, setPeriod] = useState({ from: '', to: '' });
  const [report, setReport] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [share, setShare] = useState({ professionalId: '', consent: false });
  const [sharing, setSharing] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const [recipients, setRecipients] = useState(USE_MOCK ? SHARE_RECIPIENTS : []);

  useEffect(() => {
    if (USE_MOCK) return undefined;
    let active = true;
    professionalApi
      .list()
      .then((list) => {
        if (active) setRecipients(list);
      })
      .catch(() => {
        if (active) setRecipients([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const generate = useCallback(
    async (range = period) => {
      if (!record) return;
      setGenerating(true);
      setError('');
      try {
        const data = await reportsApi.generate({ record, from: range.from, to: range.to });
        setReport(data);
      } catch {
        setError(t('common.errorGeneric'));
      } finally {
        setGenerating(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [record, period.from, period.to]
  );

  useEffect(() => {
    if (record) generate({ from: '', to: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.patient?.id]);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const printableHtml = () => {
    if (!report) return '';
    const esc = reportHtml.escape;
    return `
      <div class="brand">
        <div>
          <div class="brand-mark">MEDORA</div>
          <div class="muted">${esc(t('reports.pdfTitle'))} · ${esc(t('common.thisPhase'))}</div>
        </div>
        <div class="muted">${esc(formatDateTime(report.generatedAt, meta.locale))}</div>
      </div>
      <p><strong>${esc(report.patient.name)}</strong> · ${esc(report.patient.email)}</p>
      <p class="muted">${esc(t('profile.dob'))}: ${esc(report.patient.dob || '—')} · ${esc(t('profile.bloodGroup'))}: ${esc(report.patient.bloodGroup || '—')}</p>
      <p class="muted">${esc(t('reports.reportFor'))}: ${esc(report.period.from || '—')} → ${esc(report.period.to || '—')}</p>

      <h2>${esc(t('reports.sections.allergies'))}</h2>
      ${htmlTable(
        [t('allergy.allergen'), t('allergy.type'), t('allergy.severity'), t('allergy.reaction'), t('allergy.confirmationStatus'), t('common.date')],
        report.allergies.map((item) => [
          item.allergen,
          item.type,
          item.severity,
          item.reaction,
          item.professionalConfirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported'),
          item.dateOfReaction,
        ])
      )}

      <h2>${esc(t('reports.sections.currentMeds'))}</h2>
      ${htmlTable(
        [t('medicine.brand'), t('medicine.activeIngredients'), t('medicine.strength'), t('profile.medications'), t('common.from'), t('common.source')],
        report.medications.map((item) => [
          `${item.brand} (${item.name})`,
          item.strength,
          item.form,
          item.dosage || '—',
          item.startedOn,
          item.source === 'professional' ? t('reports.labels.clinician') : t('reports.labels.userEntered'),
        ])
      )}

      <h2>${esc(t('reports.sections.pastMeds'))}</h2>
      ${htmlTable(
        [t('medicine.brand'), t('profile.medications'), t('common.from'), t('common.to'), t('common.details')],
        report.previousMedications.map((item) => [
          item.brand,
          item.strength,
          item.startedOn,
          item.endedOn || '—',
          item.reason || '—',
        ])
      )}

      <h2>${esc(t('reports.sections.conditions'))}</h2>
      ${htmlTable(
        [t('profile.conditions'), t('common.status'), t('common.source'), t('common.date')],
        report.conditions.map((item) => [
          item.name,
          item.type === 'clinician' ? t('reports.labels.clinician') : t('reports.labels.userEntered'),
          item.recordedBy,
          item.recordedOn,
        ])
      )}

      <h2>${esc(t('reports.sections.measurements'))}</h2>
      ${htmlTable(
        [t('reports.sections.measurements'), t('common.details'), t('common.date'), t('common.source')],
        report.measurements.map((item) => [`${item.label}`, `${item.value} ${item.unit}`, item.measuredOn, item.source])
      )}

      <h2>${esc(t('reports.sections.labs'))}</h2>
      ${htmlTable(
        [t('profile.documents'), t('common.date'), t('common.source')],
        report.documents.map((item) => [item.name, item.uploadedOn, item.source])
      )}

      <h2>${esc(t('reports.sections.screenings'))}</h2>
      ${htmlTable(
        [t('common.date'), t('screening.symptoms'), t('screening.results'), t('screening.nextStep')],
        report.screeningHistory.map((item) => [item.date, item.symptoms.join(', '), item.result, item.nextStep])
      )}

      <h2>${esc(t('reports.sections.checks'))}</h2>
      ${htmlTable(
        [t('common.date'), t('medicine.title'), t('common.status'), t('common.summary')],
        report.allergyChecks.map((item) => [item.date, item.medicineName, item.category, item.summary])
      )}

      <h2>${esc(t('reports.sections.interactions'))}</h2>
      ${htmlTable(
        [t('common.date'), t('interaction.selected'), t('interaction.severity'), t('common.summary')],
        report.interactionChecks.map((item) => [item.date, item.medicineNames.join(', '), item.overall, item.summary])
      )}

      <h2>${esc(t('reports.sections.duplications'))}</h2>
      ${htmlTable(
        [t('common.date'), t('duplication.firstMedicine'), t('duplication.secondMedicine'), t('duplication.duplicatedIngredient')],
        report.duplicationChecks.map((item) => [item.date, item.first, item.second, (item.shared || []).join(', ')])
      )}

      <h2>${esc(t('reports.sections.reviews'))}</h2>
      ${htmlTable(
        [t('reviews.submittedOn'), t('reviews.reviewer'), t('reviews.status'), t('reviews.automatedFindings'), t('reviews.professionalDecision')],
        report.reviews.map((item) => [
          item.requestedOn,
          item.reviewer || '—',
          item.status,
          item.automatedFinding,
          item.professionalDecision || t('reviews.noDecision'),
        ])
      )}

      <h2>${esc(t('reports.sections.alerts'))}</h2>
      ${htmlTable(
        [t('common.date'), t('common.details'), t('interaction.severity'), t('common.status')],
        report.alerts.map((item) => [item.date, item.title, item.severity, item.resolved ? t('reviews.closed') : t('reviews.open')])
      )}

      <p class="note">${esc(t('reports.disclaimer'))}</p>
      <p class="muted">${esc(t('common.demoDataNote'))}</p>
    `;
  };

  const downloadPdf = async () => {
    if (!report) return;
    if (!USE_MOCK && report.reportId) {
      try {
        const blob = await reportsApi.downloadPdf(report.reportId);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `medora-report-${new Date().toISOString().slice(0, 10)}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        return;
      } catch {
        // Fall through to the printable report if the API PDF is unavailable.
      }
    }
    printHtmlDocument({
      title: `${t('reports.pdfTitle')} — ${report?.patient?.name || ''}`,
      bodyHtml: printableHtml(),
      footer: `${t('reports.disclaimer')} · ${t('common.demoDataNote')}`,
    });
    toast.info(t('reports.downloadHint'));
  };

  const exportJson = () => {
    if (!report) return;
    downloadJson(report, `medora-report-${new Date().toISOString().slice(0, 10)}.json`);
    toast.success(t('common.download'));
  };

  const exportCsv = () => {
    if (!report) return;
    downloadCsv(
      report.medications.map((item) => ({
        brand: item.brand,
        generic: item.name,
        strength: item.strength,
        form: item.form,
        dosage: item.dosage || '',
        started: item.startedOn,
        prescriber: item.prescribedBy,
        source: item.source,
      })),
      'medora-medications.csv'
    );
    toast.success(t('common.download'));
  };

  const downloadDocuments = () => {
    if (!report) return;
    downloadJson(
      {
        note: 'This Phase 1 prototype stores document metadata only. No clinical files are attached.',
        documents: report.documents,
      },
      'medora-document-manifest.json'
    );
    toast.info(t('common.demoData'));
  };

  const saveForOffline = () => {
    if (!report) return;
    saveOfflineRecord('report', `${t('reports.pdfTitle')} · ${formatDate(report.generatedAt, meta.locale)}`, report);
    setSaved(true);
    toast.success(t('offline.downloaded'));
  };

  const submitShare = async () => {
    if (!share.consent) {
      setShareMessage(t('reports.consentRequired'));
      return;
    }
    if (!share.professionalId) {
      setShareMessage(t('reports.selectProfessional'));
      return;
    }
    setSharing(true);
    setShareMessage('');
    try {
      const response = await reportsApi.share({
        reportId: `report-${Date.now()}`,
        professionalId: share.professionalId,
        consent: share.consent,
        period: report?.period,
      });
      setShareMessage(response.message);
      setShareOpen(false);
      setShare({ professionalId: '', consent: false });
      toast.success(t('reports.shareSuccess'));
    } catch (shareError) {
      setShareMessage(shareError?.message || t('common.errorGeneric'));
    } finally {
      setSharing(false);
    }
  };

  const recommendations = [];
  if (report?.alerts?.length) {
    recommendations.push(`${t('reports.sections.alerts')}: ${report.alerts.map((item) => item.title).join('; ')}`);
  }
  if (report?.reviews?.some((item) => item.status !== 'completed')) {
    recommendations.push(`${t('reviews.awaiting')} — ${t('reports.sections.reviews')}`);
  }
  recommendations.push(t('reports.disclaimer'));

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.records')}
        title={t('reports.title')}
        description={t('reports.subtitle')}
        actions={
          <>
            <Button variant="secondary" icon={Share2} onClick={() => setShareOpen(true)}>
              {t('common.share')}
            </Button>
            <Button icon={Download} onClick={downloadPdf} disabled={!report}>
              {t('common.downloadPdf')}
            </Button>
          </>
        }
      />

      <DemoNotice className="mb-5" />

      <Card className="mb-5">
        <CardBody className="flex flex-wrap items-end gap-3">
          <Field label={t('reports.dateRange')} htmlFor="report-from" className="w-full sm:w-44">
            <Input
              id="report-from"
              type="date"
              value={period.from}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setPeriod({ ...period, from: event.target.value })}
            />
          </Field>
          <Field label={t('common.to')} htmlFor="report-to" className="w-full sm:w-44">
            <Input
              id="report-to"
              type="date"
              value={period.to}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setPeriod({ ...period, to: event.target.value })}
            />
          </Field>
          <Button onClick={() => generate(period)} loading={generating}>
            {t('reports.generate')}
          </Button>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={FileJson} onClick={exportJson} disabled={!report}>
              {t('reports.exportJson')}
            </Button>
            <Button variant="secondary" size="sm" icon={Download} onClick={exportCsv} disabled={!report}>
              {t('reports.exportCsv')}
            </Button>
            <Button variant="secondary" size="sm" icon={FileText} onClick={downloadDocuments} disabled={!report}>
              {t('reports.downloadDocs')}
            </Button>
            <Button variant="subtle" size="sm" icon={Printer} onClick={downloadPdf} disabled={!report}>
              {t('common.print')}
            </Button>
          </div>
        </CardBody>
      </Card>

      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
      {shareMessage && (
        <Alert tone={shareMessage.includes('shared') ? 'success' : 'info'} className="mb-5">
          {shareMessage}
        </Alert>
      )}

      {generating && !report ? (
        <PageLoader label={t('common.loading')} />
      ) : !report ? (
        <Card>
          <EmptyState icon={FileText} title={t('reports.noData')} description={t('reports.subtitle')} />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title={t('reports.preview')}
              description={t('reports.downloadHint')}
              icon={FileText}
              action={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={SaveIcon} onClick={saveForOffline}>
                    {saved ? t('offline.downloaded') : t('offline.downloadForOffline')}
                  </Button>
                  <Badge tone="purple">{t('common.demoData')}</Badge>
                </div>
              }
            />
            <CardBody>
              <div className="grid gap-5 sm:grid-cols-2">
                <DefinitionList
                  items={[
                    { label: t('reports.reportFor'), value: report.patient.name },
                    { label: t('auth.email'), value: report.patient.email },
                    { label: t('profile.dob'), value: report.patient.dob ? formatDate(report.patient.dob, meta.locale) : '—' },
                    { label: t('profile.bloodGroup'), value: report.patient.bloodGroup || '—' },
                    { label: t('reports.generatedOn'), value: formatDateTime(report.generatedAt, meta.locale) },
                    {
                      label: t('reports.dateRange'),
                      value: `${report.period.from || '—'} → ${report.period.to || '—'}`,
                    },
                  ]}
                />
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: t('dashboard.knownAllergies'), value: report.allergies.length },
                    { label: t('dashboard.currentMedications'), value: report.medications.length },
                    { label: t('profile.documents'), value: report.documents.length },
                    { label: t('reviews.title'), value: report.reviews.length },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-ink-mute">{stat.label}</p>
                      <p className="mt-1 text-xl font-semibold text-ink">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('reports.sections.allergies')} icon={AlertTriangle} action={<Badge tone="warning">{report.allergies.length}</Badge>} />
              <CardBody>
                {report.allergies.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('reports.labels.none')}</p>
                ) : (
                  <ul className="space-y-2">
                    {report.allergies.map((allergy) => (
                      <li key={allergy.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="clinical-term text-[13px] font-semibold text-ink">{allergy.allergen}</p>
                          <Badge tone={allergy.type === 'known' ? 'info' : 'neutral'}>{t(`allergy.${allergy.type}`)}</Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-ink-mute">{allergy.reaction}</p>
                        <p className="mt-1 text-[10px] text-ink-mute">
                          {allergy.professionalConfirmed ? t('reports.labels.clinician') : t('reports.labels.userEntered')} ·{' '}
                          {formatDate(allergy.dateOfReaction, meta.locale)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('reports.sections.currentMeds')} icon={FileText} action={<Badge tone="info">{report.medications.length}</Badge>} />
              <CardBody>
                <DataTable
                  caption={t('reports.sections.currentMeds')}
                  rows={report.medications}
                  columns={[
                    {
                      key: 'brand',
                      header: t('medicine.brand'),
                      render: (row) => (
                        <div>
                          <p className="clinical-term text-[12px] font-medium text-ink">{row.brand}</p>
                          <p className="clinical-term text-[10px] text-ink-mute">{row.name} · {row.strength}</p>
                        </div>
                      ),
                    },
                    { key: 'dosage', header: t('common.details'), render: (row) => <span className="text-[11px]">{row.dosage || '—'}</span> },
                    {
                      key: 'source',
                      header: t('common.source'),
                      render: (row) => (
                        <Badge tone={row.source === 'professional' ? 'success' : 'neutral'}>
                          {row.source === 'professional' ? t('reports.labels.clinician') : t('reports.labels.userEntered')}
                        </Badge>
                      ),
                    },
                  ]}
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('reports.sections.interactions')} icon={FileText} action={<Badge tone="neutral">{report.interactionChecks.length}</Badge>} />
              <CardBody>
                {report.interactionChecks.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('reports.labels.none')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {report.interactionChecks.map((item) => (
                      <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap justify-between gap-2">
                          <p className="text-[12px] font-medium text-ink">{item.medicineNames.join(' + ')}</p>
                          <Badge tone={item.overall === 'serious' ? 'danger' : item.overall === 'potential' ? 'warning' : 'neutral'}>
                            {item.overall}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-mute">{item.summary}</p>
                        <p className="text-[10px] text-ink-mute">{formatDate(item.date, meta.locale)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('reports.sections.duplications')} icon={FileText} action={<Badge tone="neutral">{report.duplicationChecks.length}</Badge>} />
              <CardBody>
                {report.duplicationChecks.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('reports.labels.none')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {report.duplicationChecks.map((item) => (
                      <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <p className="text-[12px] font-medium text-ink">
                          {item.first} + {item.second}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-mute">
                          {(item.shared || []).join(', ') || t('duplication.noneBody')}
                        </p>
                        <p className="text-[10px] text-ink-mute">{formatDate(item.date, meta.locale)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('reports.sections.screenings')} icon={FileText} action={<Badge tone="neutral">{report.screeningHistory.length}</Badge>} />
              <CardBody>
                {report.screeningHistory.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('reports.labels.none')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {report.screeningHistory.map((item) => (
                      <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap justify-between gap-2">
                          <p className="text-[12px] font-medium text-ink">{item.symptoms.join(', ')}</p>
                          <Badge tone={item.result === 'urgent' ? 'danger' : 'info'}>{item.result}</Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-mute">{item.nextStep}</p>
                        <p className="text-[10px] text-ink-mute">{formatDate(item.date, meta.locale)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('reports.sections.reviews')} icon={ShieldCheck} action={<Badge tone="success">{report.reviews.filter((item) => item.status === 'completed').length}</Badge>} />
              <CardBody>
                {report.reviews.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('reports.labels.none')}</p>
                ) : (
                  <ul className="space-y-2">
                    {report.reviews.map((review) => (
                      <li key={review.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[12px] font-medium text-ink">{review.subject}</p>
                          <Badge tone={review.status === 'completed' ? 'success' : 'warning'}>
                            {t(REVIEW_STATUS_KEYS[review.status] || 'reviews.pending')}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">{review.automatedFinding}</p>
                        {review.professionalDecision && (
                          <div className="mt-1.5 rounded bg-emerald-50 p-2">
                            <p className="text-[11px] leading-relaxed text-emerald-950">{review.professionalDecision}</p>
                            <DataOriginBadge origin="clinician" className="mt-1" />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title={t('reports.sections.recommendations')} icon={CheckCircle2} />
            <CardBody className="space-y-2">
              {recommendations.map((item) => (
                <p key={item} className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-soft">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  {item}
                </p>
              ))}
              <SourceLine source={t('common.demoData')} updated={report.generatedAt} />
            </CardBody>
          </Card>

          <DisclaimerNote />
        </div>
      )}

      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={t('reports.shareWith')}
        description={t('reports.shareNote')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShareOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={submitShare} loading={sharing} icon={Share2}>
              {t('reports.shareBtn')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('reports.selectProfessional')} htmlFor="share-professional" required>
            <Select
              id="share-professional"
              value={share.professionalId}
              onChange={(event) => setShare({ ...share, professionalId: event.target.value })}
            >
              <option value="">{t('common.select')}</option>
              {recipients.map((professional) => (
                <option key={professional.id} value={professional.id}>
                  {professional.name} — {professional.specialty || professional.role}
                </option>
              ))}
            </Select>
          </Field>
          <Checkbox
            id="share-consent"
            label={t('reports.shareConsent')}
            checked={share.consent}
            onChange={(event) => setShare({ ...share, consent: event.target.checked })}
          />
          <Alert tone="info">{t('reports.shareNote')}</Alert>
        </div>
      </Modal>
    </div>
  );
}

function SaveIcon(props) {
  return <Download {...props} />;
}

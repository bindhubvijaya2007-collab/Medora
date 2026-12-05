import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ClipboardCheck, FileText, ShieldAlert, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  DefinitionList,
  EmptyState,
  PageLoader,
} from '../../components/ui';
import {
  DataOriginBadge,
  DemoNotice,
  DisclaimerNote,
  SeverityBadge,
} from '../../components/shared/Clinical';
import { PROFESSIONAL_PATIENTS, createPatientRecord } from '../../services/mockData';
import { professionalApi, USE_MOCK } from '../../services/api';
import { formatDate } from '../../utils/format';

export default function PatientRecordPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const [summary, setSummary] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (USE_MOCK) {
      const found = PROFESSIONAL_PATIENTS.find((patient) => patient.id === id) || null;
      setSummary(found);
      setDetail(found?.id === 'user-ananya' ? createPatientRecord() : null);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    professionalApi
      .patients()
      .then((list) => {
        const found = list.find((patient) => patient.id === id) || null;
        if (active) setSummary(found);
        if (!found) return null;
        return professionalApi.patient(id);
      })
      .then((record) => {
        if (active) setDetail(record || null);
      })
      .catch(() => {
        if (active) {
          setSummary(null);
          setDetail(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (!user?.verified) {
    return (
      <div>
        <PageHeader eyebrow={t('nav.professional')} title={t('nav.patients')} />
        <Alert tone="warning" title={t('roles.pendingVerification')} icon={ShieldAlert}>
          {t('roles.verificationNotice')}
        </Alert>
      </div>
    );
  }

  if (loading) return <PageLoader label={t('common.loading')} />;

  if (!summary) {
    return (
      <div>
        <PageHeader eyebrow={t('nav.professional')} title={t('nav.patients')} backTo="/app/professional/patients" backLabel={t('nav.patients')} />
        <Card>
          <EmptyState
            icon={UserRound}
            title={t('common.noData')}
            description={t('admin.noPatientRecords')}
            action={
              <Link to="/app/professional/patients">
                <Button size="sm" variant="secondary">
                  {t('nav.patients')}
                </Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.professional')}
        title={summary.name}
        description={`${summary.age} · ${summary.sex} · ${summary.authorization}`}
        backTo="/app/professional/patients"
        backLabel={t('nav.patients')}
        actions={<Badge tone="success">{t('reviews.verifiedReviewer')}</Badge>}
      />

      <DemoNotice className="mb-5" />

      {detail ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-5">
            <Card>
              <CardHeader title={t('profile.personalInfo')} icon={UserRound} />
              <CardBody>
                <DefinitionList
                  items={[
                    { label: t('auth.fullName'), value: detail.patient.name },
                    { label: t('auth.email'), value: detail.patient.email },
                    { label: t('auth.mobile'), value: detail.patient.mobile || '—' },
                    { label: t('profile.dob'), value: detail.patient.dob ? formatDate(detail.patient.dob, meta.locale) : '—' },
                    { label: t('profile.bloodGroup'), value: detail.patient.bloodGroup || '—' },
                    { label: t('profile.lastReviewed'), value: formatDate(summary.lastReview, meta.locale) },
                  ]}
                />
                <DataOriginBadge origin="imported" className="mt-3" />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('profile.conditions')} icon={FileText} />
              <CardBody>
                <ul className="space-y-2">
                  {detail.conditions.map((condition) => (
                    <li key={condition.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-ink">{condition.name}</span>
                      <Badge tone={condition.type === 'clinician' ? 'success' : 'info'}>
                        {condition.type === 'clinician' ? t('profile.professionalRecorded') : t('profile.patientReported')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title={t('profile.allergies')} icon={ShieldAlert} />
              <CardBody>
                <ul className="space-y-2">
                  {detail.allergies.map((allergy) => (
                    <li key={allergy.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="clinical-term text-[12px] font-semibold text-ink">{allergy.allergen}</p>
                        <SeverityBadge severity={allergy.severity} />
                      </div>
                      <p className="mt-1 text-[11px] text-ink-mute">{allergy.reaction}</p>
                      <p className="mt-1 text-[10px] text-ink-mute">
                        {allergy.professionalConfirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported')}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader title={t('profile.medications')} description={t('interaction.notPrescribing')} icon={FileText} />
              <div className="p-4 sm:p-5">
                <DataTable
                  caption={t('profile.medications')}
                  rows={detail.medications}
                  columns={[
                    {
                      key: 'brand',
                      header: t('medicine.brand'),
                      render: (row) => (
                        <div>
                          <p className="clinical-term text-[12px] font-semibold text-ink">{row.brand}</p>
                          <p className="clinical-term text-[10px] text-ink-mute">
                            {row.name} · {row.strength}
                          </p>
                        </div>
                      ),
                    },
                    {
                      key: 'dosage',
                      header: t('common.details'),
                      render: (row) => <span className="text-[11px] text-ink-soft">{row.dosage}</span>,
                    },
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
              </div>
            </Card>

            <Card>
              <CardHeader
                title={t('dashboard.alerts')}
                icon={AlertTriangle}
                action={<Badge tone="warning">{detail.alerts.filter((alert) => !alert.resolved).length}</Badge>}
              />
              <CardBody className="space-y-2">
                {detail.alerts.filter((alert) => !alert.resolved).map((alert) => (
                  <div key={alert.id} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-[12px] font-semibold text-amber-950">{alert.title}</p>
                      <SeverityBadge severity={alert.severity} />
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-900/90">{alert.body}</p>
                  </div>
                ))}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title={t('reviews.title')}
                icon={ClipboardCheck}
                action={
                  <Link to="/app/professional/reviews">
                    <Button size="sm" variant="secondary">
                      {t('reviews.queue')}
                    </Button>
                  </Link>
                }
              />
              <CardBody className="space-y-2">
                {detail.reviews.map((review) => (
                  <div key={review.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold text-ink">{review.subject}</p>
                      <Badge tone={review.status === 'completed' ? 'success' : 'warning'}>
                        {review.status === 'completed' ? t('reviews.completed') : t('reviews.pending')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">{review.automatedFinding}</p>
                    {review.professionalDecision && (
                      <p className="mt-1.5 rounded bg-emerald-50 p-2 text-[11px] leading-relaxed text-emerald-950">
                        {review.professionalDecision}
                      </p>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardBody>
            <Alert tone="info">{t('admin.noPatientRecords')}</Alert>
            <DefinitionList
              className="mt-4"
              items={[
                { label: t('profile.conditions'), value: summary.conditions.join(', ') },
                { label: t('profile.allergies'), value: summary.allergyCount },
                { label: t('profile.medications'), value: summary.medicationCount },
                { label: t('dashboard.openReviews'), value: summary.openFindings },
                { label: t('profile.lastReviewed'), value: formatDate(summary.lastReview, meta.locale) },
                { label: t('common.source'), value: summary.authorization },
              ]}
            />
          </CardBody>
        </Card>
      )}

      <DisclaimerNote className="mt-5" />
      <p className="mt-2 text-[10px] leading-relaxed text-ink-mute">{t('admin.auditNote')}</p>
    </div>
  );
}

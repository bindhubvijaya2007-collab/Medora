import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BriefcaseMedical,
  ClipboardCheck,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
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
  EmptyState,
  PageLoader,
  StatCard,
} from '../../components/ui';
import { DemoNotice, SeverityBadge, VerifiedBadge } from '../../components/shared/Clinical';
import { PROFESSIONAL_PATIENTS } from '../../services/mockData';
import { professionalApi, reviewsApi, USE_MOCK } from '../../services/api';
import { formatDate } from '../../utils/format';

export default function ProfessionalDashboard() {
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const [queue, setQueue] = useState([]);
  const [patients, setPatients] = useState(USE_MOCK ? PROFESSIONAL_PATIENTS : []);
  const [loading, setLoading] = useState(true);

  const verified = Boolean(user?.verified);

  useEffect(() => {
    let active = true;
    if (!verified) {
      setLoading(false);
      return undefined;
    }
    Promise.allSettled([reviewsApi.professionalQueue(), professionalApi.patients()])
      .then(([queueResult, patientsResult]) => {
        if (!active) return;
        if (queueResult.status === 'fulfilled') setQueue(queueResult.value || []);
        if (patientsResult.status === 'fulfilled') setPatients(patientsResult.value || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [verified]);

  if (!verified) {
    return (
      <div>
        <PageHeader
          eyebrow={t('nav.professional')}
          title={t('dashboard.professionalTitle')}
          description={t('dashboard.professionalSubtitle')}
          actions={<VerifiedBadge verified={false} />}
        />
        <Alert tone="warning" title={t('roles.pendingVerification')} icon={ShieldAlert}>
          {t('roles.verificationNotice')}
        </Alert>
        <Card className="mt-5">
          <CardBody>
            <p className="text-[13px] leading-relaxed text-ink-soft">{t('dashboard.automatedVsProfessional')}</p>
            <p className="mt-2 text-[11px] text-ink-mute">{t('admin.unverified')}</p>
          </CardBody>
        </Card>
      </div>
    );
  }

  if (loading) return <PageLoader label={t('common.loading')} />;

  const openReviews = queue.filter((review) => review.status !== 'completed');
  const completedReviews = queue.filter((review) => review.status === 'completed');
  const automatedFindings = patients.reduce((sum, patient) => sum + (patient.openFindings || 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.professional')}
        title={t('dashboard.professionalTitle')}
        description={t('dashboard.professionalSubtitle')}
        actions={<VerifiedBadge verified />}
      />

      <DemoNotice className="mb-6" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('dashboard.assignedPatients')}
          value={patients.length}
          note={t('profile.dataOwnership')}
          icon={Users}
          tone="brand"
          to="/app/professional/patients"
        />
        <StatCard
          label={t('dashboard.openReviews')}
          value={openReviews.length}
          note={t('reviews.awaiting')}
          icon={ClipboardCheck}
          tone="amber"
          to="/app/professional/reviews"
        />
        <StatCard
          label={t('dashboard.automatedFindings')}
          value={automatedFindings}
          note={t('dashboard.automatedVsProfessional')}
          icon={FlaskConical}
          tone="teal"
        />
        <StatCard
          label={t('dashboard.completedReviews')}
          value={completedReviews.length}
          note={t('reviews.professionalDecision')}
          icon={ShieldCheck}
          tone="emerald"
          to="/app/professional/reviews"
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title={t('dashboard.assignedPatients')}
            description={t('dashboard.dataNote')}
            icon={Users}
            action={
              <Link to="/app/professional/patients">
                <Button size="sm" variant="secondary">
                  {t('common.viewAll')}
                </Button>
              </Link>
            }
          />
          <div className="p-4 sm:p-5">
            <DataTable
              caption={t('dashboard.assignedPatients')}
              rows={patients}
              columns={[
                {
                  key: 'name',
                  header: t('reviews.patient'),
                  render: (patient) => (
                    <Link to={`/app/professional/patients/${patient.id}`} className="group block">
                      <p className="text-[13px] font-semibold text-ink group-hover:text-brand-700">{patient.name}</p>
                      <p className="text-[10px] text-ink-mute">
                        {patient.age} · {patient.sex}
                      </p>
                    </Link>
                  ),
                },
                {
                  key: 'conditions',
                  header: t('profile.conditions'),
                  render: (patient) => (
                    <span className="text-[11px] leading-relaxed text-ink-soft">{patient.conditions.join(', ')}</span>
                  ),
                },
                {
                  key: 'openFindings',
                  header: t('dashboard.openReviews'),
                  render: (patient) =>
                    patient.openFindings > 0 ? (
                      <Badge tone="warning">{patient.openFindings}</Badge>
                    ) : (
                      <Badge tone="neutral">0</Badge>
                    ),
                },
                {
                  key: 'lastReview',
                  header: t('profile.lastReviewed'),
                  render: (patient) => formatDate(patient.lastReview, meta.locale),
                },
              ]}
            />
          </div>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader
              title={t('dashboard.openReviews')}
              icon={ClipboardCheck}
              action={<Badge tone="warning">{openReviews.length}</Badge>}
            />
            <CardBody className="space-y-2">
              {openReviews.length === 0 ? (
                <EmptyState icon={ClipboardCheck} title={t('reviews.noQueue')} />
              ) : (
                openReviews.map((review) => (
                  <Link
                    key={review.id}
                    to="/app/professional/reviews"
                    className="block rounded-xl border border-slate-200 p-3 transition hover:border-brand-200"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-[12px] font-semibold text-ink">{review.subject}</p>
                      <SeverityBadge severity={review.severity} />
                    </div>
                    <p className="mt-1 text-[11px] text-ink-mute">
                      {review.patientName} · {formatDate(review.requestedOn, meta.locale)}
                    </p>
                  </Link>
                ))
              )}
              <Link to="/app/professional/reviews">
                <Button size="sm" variant="secondary" fullWidth className="mt-1">
                  {t('reviews.queue')}
                </Button>
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('dashboard.automatedVsProfessional')} icon={Activity} />
            <CardBody className="space-y-3">
              <p className="text-[12px] leading-relaxed text-ink-soft">{t('dashboard.automatedVsProfessional')}</p>
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('reviews.notForEmergency')}</p>
              <div className="flex flex-wrap gap-2">
                <Badge tone="purple">{t('reviews.automatedLabel')}</Badge>
                <Badge tone="success">{t('reviews.professionalLabel')}</Badge>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('reviews.verifiedReviewer')} icon={BriefcaseMedical} />
            <CardBody>
              <p className="text-[12px] leading-relaxed text-ink-soft">
                {user.name} · {t(`roles.${user.role}`)}
              </p>
              <p className="mt-1 text-[11px] text-ink-mute">{t('roles.verificationNotice')}</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

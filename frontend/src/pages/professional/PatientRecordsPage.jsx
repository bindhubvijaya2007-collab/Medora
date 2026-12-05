import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nProvider';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Card,
  DataTable,
  EmptyState,
  Input,
} from '../../components/ui';
import { DemoNotice, VerifiedBadge } from '../../components/shared/Clinical';
import { PROFESSIONAL_PATIENTS } from '../../services/mockData';
import { professionalApi, USE_MOCK } from '../../services/api';
import { formatDate } from '../../utils/format';

export default function PatientRecordsPage() {
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState(USE_MOCK ? PROFESSIONAL_PATIENTS : []);

  useEffect(() => {
    if (USE_MOCK) return undefined;
    let active = true;
    professionalApi
      .patients()
      .then((list) => {
        if (active) setPatients(list);
      })
      .catch(() => {
        if (active) setPatients([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user?.verified) {
    return (
      <div>
        <PageHeader eyebrow={t('nav.professional')} title={t('nav.patients')} actions={<VerifiedBadge verified={false} />} />
        <Alert tone="warning" title={t('roles.pendingVerification')} icon={ShieldAlert}>
          {t('roles.verificationNotice')}
        </Alert>
        <Card className="mt-5">
          <EmptyState icon={Users} title={t('roles.pendingVerification')} description={t('roles.verificationNotice')} />
        </Card>
      </div>
    );
  }

  const rows = patients.filter((patient) => {
    const haystack = `${patient.name} ${patient.conditions.join(' ')}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.professional')}
        title={t('nav.patients')}
        description={t('dashboard.assignedPatients')}
        actions={<VerifiedBadge verified />}
      />

      <DemoNotice className="mb-5" />

      <Card className="mb-4">
        <div className="p-4">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`${t('common.search')}…`}
              className="pl-9"
              aria-label={t('common.search')}
            />
          </div>
        </div>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title={t('common.noResults')} description={t('medicine.suggestions')} />
        </Card>
      ) : (
        <DataTable
          caption={t('dashboard.assignedPatients')}
          rows={rows}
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
              render: (patient) => <span className="text-[11px] text-ink-soft">{patient.conditions.join(', ')}</span>,
            },
            {
              key: 'allergyCount',
              header: t('profile.allergies'),
              render: (patient) =>
                patient.allergyCount > 0 ? <Badge tone="warning">{patient.allergyCount}</Badge> : <span className="text-ink-mute">0</span>,
            },
            {
              key: 'medicationCount',
              header: t('profile.medications'),
              render: (patient) => patient.medicationCount,
            },
            {
              key: 'openFindings',
              header: t('dashboard.openReviews'),
              render: (patient) =>
                patient.openFindings > 0 ? <Badge tone="warning">{patient.openFindings}</Badge> : <Badge tone="neutral">0</Badge>,
            },
            {
              key: 'lastReview',
              header: t('profile.lastReviewed'),
              render: (patient) => formatDate(patient.lastReview, meta.locale),
            },
            {
              key: 'authorization',
              header: t('common.source'),
              render: (patient) => <Badge tone="info">{patient.authorization}</Badge>,
            },
          ]}
        />
      )}

      <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-ink-mute">
        <ShieldAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {t('admin.noPatientRecords')}
      </p>
    </div>
  );
}

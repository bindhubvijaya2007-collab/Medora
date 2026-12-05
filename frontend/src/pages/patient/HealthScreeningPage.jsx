import { useState } from 'react';
import { AlertTriangle, HeartPulse, History, ShieldAlert, Stethoscope } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import PageHeader from '../../components/layout/PageHeader';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  Input,
  PageLoader,
  Select,
  Textarea,
} from '../../components/ui';
import { DataOriginBadge, DemoNotice, DisclaimerNote, SafetyCallout } from '../../components/shared/Clinical';
import { screeningApi } from '../../services/api';
import { formatDate } from '../../utils/format';

const LEVELS = {
  urgent: { tone: 'danger', key: 'screening.resultUrgent' },
  high: { tone: 'warning', key: 'screening.resultHigh' },
  moderate: { tone: 'warning', key: 'screening.resultModerate' },
  low: { tone: 'info', key: 'screening.resultLow' },
};

export default function HealthScreeningPage() {
  const { t, meta } = useI18n();
  const { record, loading, addScreeningResult } = useData();
  const [form, setForm] = useState({
    symptoms: '',
    duration: '3',
    unit: 'days',
    severity: 'moderate',
    history: '',
    other: '',
  });
  const [errors, setErrors] = useState({});
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const runScreening = async (event) => {
    event.preventDefault();
    if (!form.symptoms.trim()) {
      setErrors({ symptoms: t('auth.requiredField') });
      return;
    }
    setErrors({});
    setError('');
    setRunning(true);
    try {
      const response = await screeningApi.run(form);
      setResult(response);
      addScreeningResult(response);
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setRunning(false);
    }
  };

  const config = result ? LEVELS[result.level] || LEVELS.low : null;

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.clinicalTools')}
        title={t('screening.title')}
        description={t('screening.subtitle')}
      />

      <DemoNotice className="mb-5" />

      <Alert tone="danger" className="mb-5" title={t('screening.emergency')} icon={AlertTriangle}>
        <p>{t('screening.emergencyText')}</p>
      </Alert>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardHeader title={t('screening.title')} icon={Stethoscope} />
          <CardBody>
            <form onSubmit={runScreening} className="space-y-4" noValidate>
              <Field
                label={t('screening.symptoms')}
                htmlFor="symptoms"
                required
                hint={t('screening.symptomsHint')}
                error={errors.symptoms}
              >
                <Textarea
                  id="symptoms"
                  rows={3}
                  value={form.symptoms}
                  onChange={(event) => setForm({ ...form, symptoms: event.target.value })}
                  error={Boolean(errors.symptoms)}
                  placeholder="Fever, sore throat, fatigue"
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('screening.duration')} htmlFor="duration">
                  <Input
                    id="duration"
                    type="number"
                    min="0"
                    value={form.duration}
                    onChange={(event) => setForm({ ...form, duration: event.target.value })}
                  />
                </Field>
                <Field label={t('screening.durationUnit')} htmlFor="unit">
                  <Select
                    id="unit"
                    value={form.unit}
                    onChange={(event) => setForm({ ...form, unit: event.target.value })}
                  >
                    <option value="hours">{t('screening.hours')}</option>
                    <option value="days">{t('screening.days')}</option>
                    <option value="weeks">{t('screening.weeks')}</option>
                  </Select>
                </Field>
              </div>

              <Field label={t('screening.severity')} htmlFor="screen-severity">
                <Select
                  id="screen-severity"
                  value={form.severity}
                  onChange={(event) => setForm({ ...form, severity: event.target.value })}
                >
                  <option value="mild">{t('screening.mild')}</option>
                  <option value="moderate">{t('screening.moderate')}</option>
                  <option value="severe">{t('screening.severe')}</option>
                </Select>
              </Field>

              <Field label={t('screening.history')} htmlFor="history" hint={t('screening.historyHint')}>
                <Textarea
                  id="history"
                  rows={2}
                  value={form.history}
                  onChange={(event) => setForm({ ...form, history: event.target.value })}
                  placeholder="Type 2 diabetes, pregnancy, asthma, recent surgery…"
                />
              </Field>

              <Field label={t('screening.otherInfo')} htmlFor="other">
                <Textarea
                  id="other"
                  rows={2}
                  value={form.other}
                  onChange={(event) => setForm({ ...form, other: event.target.value })}
                />
              </Field>

              {error && <Alert tone="danger">{error}</Alert>}

              <Button type="submit" fullWidth size="lg" loading={running} icon={HeartPulse}>
                {t('screening.run')}
              </Button>

              <p className="text-[11px] leading-relaxed text-ink-mute">{t('screening.disclaimer')}</p>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-5">
          {!result && !running && (
            <Card>
              <EmptyState
                icon={Stethoscope}
                title={t('screening.empty')}
                description={t('screening.notDiagnosis')}
              />
            </Card>
          )}

          {result && config && (
            <>
              {result.emergency && (
                <SafetyCallout tone="danger" title={t('screening.emergency')}>
                  {t('screening.emergencyText')}
                </SafetyCallout>
              )}

              <Card>
                <CardHeader
                  title={t('screening.results')}
                  description={`${t('reports.generatedOn')}: ${formatDate(result.generatedAt, meta.locale)}`}
                  icon={HeartPulse}
                  action={<Badge tone={config.tone}>{result.level.toUpperCase()}</Badge>}
                />
                <CardBody className="space-y-4">
                  <Alert tone={config.tone} title={t('screening.resultFor')}>
                    {t(config.key)}
                  </Alert>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('screening.reportedSymptoms')}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {result.reportedSymptoms.length === 0 ? (
                          <span className="text-[12px] text-ink-mute">{t('common.noData')}</span>
                        ) : (
                          result.reportedSymptoms.map((symptom) => (
                            <Badge key={symptom} tone="info">
                              {symptom}
                            </Badge>
                          ))
                        )}
                      </div>
                      <p className="mt-2 text-[11px] text-ink-mute">
                        {t('screening.duration')}: {result.duration} · {t('screening.severity')}: {t(`screening.${result.severity}`)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('screening.areasOfConcern')}
                      </p>
                      <ul className="mt-1.5 space-y-1 text-[12px] text-ink-soft">
                        {result.areas.map((area) => (
                          <li key={area} className="flex items-start gap-1.5">
                            <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-500" />
                            {area}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-950">
                      <ShieldAlert aria-hidden="true" className="h-4 w-4" />
                      {t('screening.warningSigns')}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-amber-900/90">
                      {result.warningSigns.map((sign) => (
                        <li key={sign}>• {sign}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('screening.advisor')}
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                        {result.professionalAssessmentAdvised ? t('screening.advised') : t('screening.notUrgent')}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('screening.nextStep')}
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{result.nextStep}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                      {t('screening.uncertainty')}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">{result.uncertainty}</p>
                  </div>

                  <Alert tone="warning" title={t('screening.disclaimerTitle')}>
                    <p>{t('screening.notDiagnosis')}</p>
                    <p className="mt-1">{t('screening.noPrescription')}</p>
                  </Alert>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <DataOriginBadge origin="automated" />
                    <span className="text-[10px] text-ink-mute">{t('common.demoData')}</span>
                  </div>
                </CardBody>
              </Card>
            </>
          )}

          <Card>
            <CardHeader title={t('screening.disclaimerTitle')} icon={AlertTriangle} />
            <CardBody className="space-y-2">
              <p className="text-[12px] leading-relaxed text-ink-soft">{t('screening.disclaimer')}</p>
              <p className="text-[11px] leading-relaxed text-ink-mute">{t('screening.noPrescription')}</p>
              <DisclaimerNote />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('reports.sections.screenings')} icon={History} />
            <CardBody>
              {record.screeningHistory.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('common.noData')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.screeningHistory.slice(0, 5).map((entry) => (
                    <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-medium text-ink">{entry.symptoms.join(', ') || '—'}</p>
                        <Badge tone={entry.result === 'urgent' || entry.result === 'high' ? 'warning' : 'info'}>
                          {entry.result}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        {formatDate(entry.date, meta.locale)} · {entry.duration}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-mute">{entry.nextStep}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

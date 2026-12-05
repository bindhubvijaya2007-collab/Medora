import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  GitCompareArrows,
  History,
  ListPlus,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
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
  PageLoader,
  ProgressBar,
} from '../../components/ui';
import {
  DataOriginBadge,
  DemoNotice,
  MedicineSelect,
  SafetyCallout,
  SeverityBadge,
  SourceLine,
} from '../../components/shared/Clinical';
import { useCatalogue } from '../../hooks/useCatalogue';
import { interactionApi } from '../../services/api';
import { formatDate } from '../../utils/format';

const OVERALL_CONFIG = {
  serious: { tone: 'danger', title: 'interaction.resultSerious' },
  potential: { tone: 'warning', title: 'interaction.resultPotential' },
  none: { tone: 'neutral', title: 'interaction.resultNone' },
  insufficient: { tone: 'warning', title: 'interaction.resultInsufficient' },
};

export default function InteractionCheckerPage() {
  const { medicines } = useCatalogue();
  const { t, tEnglish, meta } = useI18n();
  const { record, loading, logInteractionCheck, addMedication } = useData();

  const [selected, setSelected] = useState([]);
  const [pick, setPick] = useState('');
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [addingId, setAddingId] = useState(null);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const addSelected = () => {
    if (!pick) return;
    const medicine = medicines.find((item) => item.id === pick);
    if (!medicine || selected.some((item) => item.id === pick)) return;
    setSelected((current) => [...current, medicine]);
    setPick('');
    setError('');
  };

  const loadCurrentMedications = () => {
    const current = record.medications
      .map((medication) => medicines.find((medicine) => medicine.id === medication.medicineId))
      .filter(Boolean);
    setSelected(current.slice(0, 6));
    setPick('');
    setError('');
  };

  const remove = (id) => {
    setSelected((current) => current.filter((item) => item.id !== id));
    setResult(null);
  };

  const runCheck = async () => {
    if (selected.length < 2) {
      setError(t('interaction.noSelected'));
      return;
    }
    setChecking(true);
    setError('');
    try {
      const response = await interactionApi.check(selected.map((medicine) => medicine.id));
      setResult(response);
      logInteractionCheck({
        medicineNames: selected.map((medicine) => medicine.brand),
        overall: response.overall,
        findingCount: response.findings.length,
        summary:
          response.findings[0]?.explanation ||
          'No known interaction identified in the available demo data.',
      });
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setChecking(false);
    }
  };

  const addToMyMedications = async (medicine) => {
    setAddingId(medicine.id);
    try {
      await addMedication({
        medicine,
        dosage: '',
        frequency: 'as_needed',
        times: [],
        source: 'patient',
      });
    } finally {
      setAddingId(null);
    }
  };

  const config = result ? OVERALL_CONFIG[result.overall] || OVERALL_CONFIG.none : null;

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.clinicalTools')}
        title={t('interaction.title')}
        description={t('interaction.subtitle')}
        actions={
          <Button variant="secondary" icon={ListPlus} onClick={loadCurrentMedications}>
            {t('dashboard.currentMedications')}
          </Button>
        }
      />

      <DemoNotice className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader title={t('interaction.selected')} icon={GitCompareArrows} action={<Badge tone="info">{selected.length}</Badge>} />
            <CardBody className="space-y-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="interaction-medicine" className="label">
                  {t('interaction.addMedicine')}
                </label>
                <MedicineSelect
                  id="interaction-medicine"
                  medicines={medicines}
                  value={pick}
                  onChange={setPick}
                  excludeIds={selected.map((item) => item.id)}
                />
                <Button variant="secondary" size="sm" icon={Plus} onClick={addSelected} disabled={!pick}>
                  {t('interaction.addAnother')}
                </Button>
              </div>

              {selected.length === 0 ? (
                <EmptyState
                  icon={GitCompareArrows}
                  title={t('interaction.noSelected')}
                  description={t('interaction.subtitle')}
                />
              ) : (
                <ul className="space-y-2">
                  {selected.map((medicine) => {
                    const alreadyInRecord = record.medications.some((item) => item.medicineId === medicine.id);
                    return (
                      <li key={medicine.id} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="clinical-term text-[13px] font-semibold text-ink">{medicine.brand}</p>
                            <p className="clinical-term text-[11px] text-ink-mute">
                              {medicine.name} · {medicine.strength}
                            </p>
                            <p className="mt-0.5 text-[10px] text-ink-mute">{medicine.activeIngredients.join(', ')}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => remove(medicine.id)}
                            className="rounded-lg p-1.5 text-ink-mute transition hover:bg-rose-50 hover:text-rose-700"
                            aria-label={`${t('common.remove')} ${medicine.brand}`}
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mt-1.5"
                          icon={Plus}
                          loading={addingId === medicine.id}
                          disabled={alreadyInRecord}
                          onClick={() => addToMyMedications(medicine)}
                        >
                          {alreadyInRecord ? t('common.added') : t('medicine.addToMeds')}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {error && <Alert tone="warning">{error}</Alert>}

              <Button fullWidth size="lg" onClick={runCheck} loading={checking} disabled={selected.length < 2}>
                {t('interaction.check')}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('interaction.avoidSelfChange')} icon={ShieldAlert} />
            <CardBody>
              <p className="text-[12px] leading-relaxed text-ink-soft">{t('interaction.notPrescribing')}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-mute">{t('interaction.reviewLine')}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('dashboard.recentInteractionChecks')} icon={History} />
            <CardBody>
              {record.interactionChecks.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noChecks')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.interactionChecks.slice(0, 4).map((entry) => (
                    <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12px] font-medium text-ink">{entry.medicineNames.join(' + ')}</p>
                        <span className="shrink-0 text-[10px] text-ink-mute">{formatDate(entry.date, meta.locale)}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-mute">{entry.summary}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          {!result && !checking && (
            <Card>
              <EmptyState
                icon={AlertTriangle}
                title={t('interaction.results')}
                description={t('interaction.noSelected')}
              />
            </Card>
          )}

          {checking && (
            <Card>
              <CardBody>
                <ProgressBar value={70} tone="brand" label={t('common.loading')} />
              </CardBody>
            </Card>
          )}

          {result && config && !checking && (
            <>
              {result.overall === 'serious' ? (
                <SafetyCallout
                  tone="danger"
                  title={t('interaction.resultSerious')}
                  english={tEnglish('interaction.seriousWarning')}
                >
                  {t('interaction.seriousWarning')}
                </SafetyCallout>
              ) : (
                <Alert tone={config.tone} title={t(config.title)}>
                  {result.overall === 'none' ? t('interaction.noneFound') : t('interaction.insufficientBody')}
                </Alert>
              )}

              <Card>
                <CardHeader
                  title={t('interaction.results')}
                  description={`${selected.length} ${t('common.of')} ${selected.length} ${t('interaction.selected').toLowerCase()} · ${
                    result.pairs.length
                  } ${t('interaction.pairsChecked')}`}
                  icon={GitCompareArrows}
                  action={<Badge tone="purple">{t('common.demoData')}</Badge>}
                />
                <CardBody className="space-y-4">
                  {result.findings.length === 0 ? (
                    <Alert tone="neutral" title={t('interaction.resultNone')}>
                      {t('interaction.noneFound')}
                    </Alert>
                  ) : (
                    result.findings.map((finding, index) => (
                      <article key={`${finding.id}-${index}`} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="clinical-term text-[13px] font-semibold text-ink">
                              {finding.pair.first.brand} + {finding.pair.second.brand}
                            </p>
                            <p className="clinical-term mt-0.5 text-[11px] text-ink-mute">
                              {finding.ingredients.join(' + ')}
                            </p>
                          </div>
                          <SeverityBadge severity={finding.severity} />
                        </div>

                        <div className="mt-3 space-y-2 text-[12px] leading-relaxed">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                              {t('interaction.explanation')}
                            </p>
                            <p className="mt-0.5 text-ink-soft">{finding.explanation}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                              {t('interaction.possibleEffects')}
                            </p>
                            <p className="mt-0.5 text-ink-soft">{finding.effects}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                            <Badge tone="neutral">{finding.evidenceLevel}</Badge>
                            <span className="text-[10px] text-ink-mute">
                              {t('interaction.lastReviewed')}: {formatDate(finding.lastReviewed, meta.locale)}
                            </span>
                          </div>
                          <SourceLine source={finding.source} />
                        </div>
                      </article>
                    ))
                  )}

                  {result.incompleteProducts.length > 0 && (
                    <Alert tone="warning" title={t('interaction.missingInfo')}>
                      {result.incompleteProducts
                        .map((pair) => `${pair.first} / ${pair.second}`)
                        .join(' · ')}{' '}
                      — {t('medicine.resultInsufficientBody')}
                    </Alert>
                  )}

                  <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3">
                    <p className="text-[12px] font-semibold text-brand-950">{t('interaction.professionalReview')}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-brand-900/85">{t('interaction.reviewLine')}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <SourceLine source={result.source} />
                    <DataOriginBadge origin="automated" />
                  </div>
                </CardBody>
              </Card>

              <p className="text-[11px] leading-relaxed text-ink-mute">{result.disclaimer}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

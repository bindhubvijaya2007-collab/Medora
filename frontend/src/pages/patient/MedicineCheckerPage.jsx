import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Plus,
  Search,
  ShieldAlert,
  Pill,
  History,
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
  DefinitionList,
  EmptyState,
  Field,
  Input,
  PageLoader,
  Spinner,
} from '../../components/ui';
import {
  DataOriginBadge,
  DemoNotice,
  MedicineSelect,
  SeverityBadge,
  SourceLine,
} from '../../components/shared/Clinical';
import { useCatalogue } from '../../hooks/useCatalogue';
import { medicineApi } from '../../services/api';
import { formatDate } from '../../utils/format';

const RESULT_CONFIG = {
  known_conflict: {
    tone: 'danger',
    title: 'medicine.resultKnownConflict',
    body: 'medicine.resultKnownConflictBody',
    icon: ShieldAlert,
  },
  potential_review: {
    tone: 'warning',
    title: 'medicine.resultPotentialReview',
    body: 'medicine.resultPotentialBody',
    icon: AlertTriangle,
  },
  no_match: {
    tone: 'neutral',
    title: 'medicine.resultNoMatch',
    body: 'medicine.resultNoMatchBody',
    icon: Info,
  },
  insufficient: {
    tone: 'warning',
    title: 'medicine.resultInsufficient',
    body: 'medicine.resultInsufficientBody',
    icon: AlertTriangle,
  },
};

export default function MedicineCheckerPage() {
  const { medicines } = useCatalogue();
  const { t, language, meta } = useI18n();
  const { record, loading, addMedication, logAllergyCheck, refreshRecord } = useData();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState(medicines);

  useEffect(() => {
    setResults(medicines);
  }, [medicines]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const [check, setCheck] = useState(null);
  const [checking, setChecking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const runSearch = async (event) => {
    event?.preventDefault();
    setSearching(true);
    setError('');
    try {
      const list = await medicineApi.search(query.trim());
      setResults(query.trim() ? list : medicines);
      setSearched(true);
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setSearching(false);
    }
  };

  const checkMedicine = async (medicine) => {
    setSelected(medicine);
    setChecking(true);
    setCheck(null);
    setError('');
    try {
      const response = await medicineApi.checkAllergy(medicine.id, record.allergies);
      setCheck(response.result);
      logAllergyCheck({
        medicineId: medicine.id,
        medicineName: `${medicine.brand} (${medicine.name})`,
        category: response.result.category,
        summary:
          response.result.matches.length > 0
            ? `${response.result.matches.map((match) => match.matchedTerm || match.allergy.allergen).join(', ')} → ${response.result.matches
                .map((match) => match.ingredient)
                .join(', ')}`
            : response.result.crossReactivity.length > 0
              ? response.result.crossReactivity.map((item) => `${item.allergy.allergen} / ${item.className}`).join(', ')
              : 'No recorded allergy match found in the demo catalogue.',
      });
      if (response.result.category === 'known_conflict') {
        // The service records an allergy alert for a conflict; re-read the
        // record so the alert and notification appear without a page reload.
        refreshRecord().catch(() => {});
      }
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setChecking(false);
    }
  };

  const addToMedications = async () => {
    if (!selected) return;
    setAdding(true);
    try {
      await addMedication({
        medicine: selected,
        dosage: '',
        frequency: 'as_needed',
        times: [],
        source: 'patient',
      });
    } finally {
      setAdding(false);
    }
  };

  const alreadyAdded = selected && record.medications.some((item) => item.medicineId === selected.id);
  const config = check ? RESULT_CONFIG[check.category] || RESULT_CONFIG.insufficient : null;
  const localName = selected && language !== 'en' ? selected.localNames?.[language] : null;

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.clinicalTools')}
        title={t('medicine.title')}
        description={t('medicine.subtitle')}
      />

      <DemoNotice className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader title={t('common.search')} icon={Search} />
            <CardBody>
              <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row">
                <Input
                  aria-label={t('medicine.searchPlaceholder')}
                  placeholder={t('medicine.searchPlaceholder')}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <Button type="submit" loading={searching} className="sm:w-auto">
                  {t('common.search')}
                </Button>
              </form>
              <p className="mt-2 text-[11px] text-ink-mute">{t('medicine.localHint')}</p>

              <div className="mt-4 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                {results.length === 0 ? (
                  <EmptyState
                    icon={Pill}
                    title={t('medicine.notFound')}
                    description={t('medicine.suggestions')}
                  />
                ) : (
                  results.map((medicine) => {
                    const active = selected?.id === medicine.id;
                    return (
                      <button
                        key={medicine.id}
                        type="button"
                        onClick={() => checkMedicine(medicine)}
                        className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? 'border-brand-300 bg-brand-50/70'
                            : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="clinical-term block truncate text-[13px] font-semibold text-ink">
                            {medicine.brand}
                          </span>
                          <span className="clinical-term block truncate text-[11px] text-ink-mute">
                            {medicine.name} · {medicine.strength} · {medicine.form}
                          </span>
                        </span>
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-brand-700">
                          {t('common.view')}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              {searched && results.length > 0 && (
                <p className="mt-2 text-[11px] text-ink-mute">
                  {results.length} {t('common.results')}
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('medicine.yourAllergies')} icon={ShieldAlert} action={<Link to="/app/allergies" className="text-[12px] font-semibold text-brand-700 hover:underline">{t('common.viewAll')}</Link>} />
            <CardBody>
              {record.allergies.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noAllergies')}</p>
              ) : (
                <ul className="space-y-2">
                  {record.allergies.map((allergy) => (
                    <li key={allergy.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <div>
                        <p className="clinical-term text-[12px] font-medium text-ink">{allergy.allergen}</p>
                        <p className="text-[10px] text-ink-mute">
                          {t(`allergy.${allergy.type}`)} · {allergy.professionalConfirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported')}
                        </p>
                      </div>
                      <SeverityBadge severity={allergy.severity} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          {!selected ? (
            <Card>
              <EmptyState icon={Pill} title={t('medicine.trySearch')} description={t('medicine.safetyNote')} />
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader
                  title={selected.brand}
                  description={`${selected.name} · ${selected.manufacturer}`}
                  icon={Pill}
                  action={<DemoNotice compact />}
                />
                <CardBody className="space-y-4">
                  {localName && (
                    <div className="rounded-lg bg-slate-50 px-3 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('common.originalTerminology')}</p>
                      <p className="mt-0.5 text-[13px] text-ink">
                        {localName} <span className="clinical-term text-ink-mute">· {selected.name}</span>
                      </p>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('medicine.activeIngredients')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selected.activeIngredients.map((ingredient) => (
                          <Badge key={ingredient} tone="info" className="clinical-term">
                            {ingredient}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                        {t('medicine.inactiveIngredients')}
                      </p>
                      {selected.inactiveIngredients.length === 0 ? (
                        <p className="text-[11px] text-amber-800">{t('common.missingInformation')}</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {selected.inactiveIngredients.map((ingredient) => (
                            <Badge key={ingredient} className="clinical-term">
                              {ingredient}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <DefinitionList
                    columns={3}
                    items={[
                      { label: t('medicine.strength'), value: selected.strength },
                      { label: t('medicine.form'), value: selected.form },
                      { label: t('medicine.brand'), value: selected.brand },
                    ]}
                  />

                  <SourceLine source={selected.source} updated={selected.updatedAt} />

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Plus}
                      onClick={addToMedications}
                      loading={adding}
                      disabled={alreadyAdded}
                    >
                      {alreadyAdded ? t('common.added') : t('medicine.addToMeds')}
                    </Button>
                    <DataOriginBadge origin="imported" />
                  </div>
                </CardBody>
              </Card>

              {error && <Alert tone="danger">{error}</Alert>}

              {checking && (
                <Card>
                  <CardBody>
                    <Spinner label={t('common.loading')} />
                  </CardBody>
                </Card>
              )}

              {check && config && !checking && (
                <Card>
                  <CardHeader title={t('medicine.ingredientMatches')} icon={config.icon} />
                  <CardBody className="space-y-4">
                    <Alert tone={config.tone} title={t(config.title)}>
                      {t(config.body)}
                    </Alert>

                    {check.matches.length > 0 && (
                      <ul className="space-y-2">
                        {check.matches.map((match, index) => (
                          <li key={`${match.allergy.id}-${index}`} className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="clinical-term text-[13px] font-semibold text-ink">
                                {match.matchedTerm || match.allergy.allergen} → {match.ingredient}
                              </p>
                              <Badge tone={match.confirmed ? 'success' : 'warning'}>
                                {match.confirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported')}
                              </Badge>
                            </div>
                            <p className="mt-1 text-[12px] text-ink-soft">
                              {t('allergy.reaction')}: {match.allergy.reaction}
                            </p>
                            {match.viaClass && (
                              <p className="mt-1.5 text-[11px] leading-relaxed text-rose-900/80">
                                {t('allergy.crossReactivity')}: {match.viaClass}. {match.classNote}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {check.crossReactivity.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                        <p className="text-[12px] font-semibold text-amber-950">{t('medicine.crossReactivity')}</p>
                        <ul className="mt-2 space-y-2">
                          {check.crossReactivity.map((item, index) => (
                            <li key={index} className="text-[11px] leading-relaxed text-amber-900/90">
                              <span className="clinical-term font-medium">{item.allergy.allergen}</span> → {item.className} (
                              <span className="clinical-term">{item.ingredient}</span>). {item.note}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[10px] text-amber-800">{t('allergy.crossNote')}</p>
                      </div>
                    )}

                    {check.category === 'no_match' && (
                      <Alert tone="warning" title={t('common.warning')}>
                        {t('medicine.resultNoMatchBody')}
                      </Alert>
                    )}

                    {(selected.inactiveIngredients.length === 0 || selected.incompleteData) && (
                      <Alert tone="warning" title={t('medicine.missingInfo')}>
                        {t('medicine.resultInsufficientBody')} {selected.source}
                      </Alert>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <SourceLine source={selected.source} updated={selected.updatedAt} />
                      <DataOriginBadge origin="automated" />
                    </div>
                  </CardBody>
                </Card>
              )}

              <Card>
                <CardHeader title={t('medicine.safetyNote')} icon={ShieldAlert} />
                <CardBody>
                  <p className="text-[13px] leading-relaxed text-ink-soft">{t('medicine.safetyNote')}</p>
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-mute">{t('common.disclaimerShort')}</p>
                </CardBody>
              </Card>
            </>
          )}

          <Card>
            <CardHeader title={t('dashboard.recentAllergyChecks')} icon={History} action={<Badge tone="neutral">{record.allergyChecks.length}</Badge>} />
            <CardBody>
              {record.allergyChecks.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noChecks')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.allergyChecks.slice(0, 4).map((entry) => (
                    <li key={entry.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="clinical-term truncate text-[12px] font-medium text-ink">{entry.medicineName}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-mute">{entry.summary}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-ink-mute">{formatDate(entry.date, meta.locale)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-ink-mute">{t('common.demoDataNote')}</p>
    </div>
  );
}

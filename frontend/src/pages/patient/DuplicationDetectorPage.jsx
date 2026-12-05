import { useState } from 'react';
import { Copy, History, Layers, ShieldAlert, Sparkles } from 'lucide-react';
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
} from '../../components/ui';
import {
  DataOriginBadge,
  DemoNotice,
  DisclaimerNote,
  MedicineSelect,
  SourceLine,
} from '../../components/shared/Clinical';
import { useCatalogue } from '../../hooks/useCatalogue';
import { duplicationApi } from '../../services/api';
import { formatDate } from '../../utils/format';

const CATEGORY_CONFIG = {
  confirmed: { tone: 'warning', title: 'duplication.resultConfirmed' },
  possible: { tone: 'warning', title: 'duplication.resultPossible' },
  none: { tone: 'neutral', title: 'duplication.resultNone' },
  insufficient: { tone: 'warning', title: 'duplication.resultInsufficient' },
};

export default function DuplicationDetectorPage() {
  const { medicines } = useCatalogue();
  const { t, meta } = useI18n();
  const { record, loading, logDuplicationCheck } = useData();
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const first = medicines.find((medicine) => medicine.id === firstId);
  const second = medicines.find((medicine) => medicine.id === secondId);

  const runCheck = async () => {
    if (!firstId || !secondId) {
      setError(t('duplication.selectTwo'));
      return;
    }
    if (firstId === secondId) {
      setError(t('duplication.sameProduct'));
      return;
    }
    setChecking(true);
    setError('');
    try {
      const response = await duplicationApi.check(firstId, secondId);
      setResult(response);
      logDuplicationCheck({
        first: response.first.brand,
        second: response.second.brand,
        category: response.category,
        shared: response.shared,
      });
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setChecking(false);
    }
  };

  const config = result ? CATEGORY_CONFIG[result.category] || CATEGORY_CONFIG.insufficient : null;

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.clinicalTools')}
        title={t('duplication.title')}
        description={t('duplication.subtitle')}
      />

      <DemoNotice className="mb-5" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Card>
          <CardHeader title={t('duplication.subtitle')} icon={Layers} />
          <CardBody className="space-y-4">
            <div>
              <label htmlFor="duplication-first" className="label">
                {t('duplication.firstMedicine')}
              </label>
              <MedicineSelect
                id="duplication-first"
                medicines={medicines}
                value={firstId}
                onChange={(value) => {
                  setFirstId(value);
                  setResult(null);
                }}
                excludeIds={secondId ? [secondId] : []}
              />
              {first && (
                <p className="mt-1.5 text-[11px] text-ink-mute">
                  {first.activeIngredients.join(', ')} · {first.strength} · {first.form}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="duplication-second" className="label">
                {t('duplication.secondMedicine')}
              </label>
              <MedicineSelect
                id="duplication-second"
                medicines={medicines}
                value={secondId}
                onChange={(value) => {
                  setSecondId(value);
                  setResult(null);
                }}
                excludeIds={firstId ? [firstId] : []}
              />
              {second && (
                <p className="mt-1.5 text-[11px] text-ink-mute">
                  {second.activeIngredients.join(', ')} · {second.strength} · {second.form}
                </p>
              )}
            </div>

            {error && <Alert tone="warning">{error}</Alert>}

            <Button fullWidth size="lg" onClick={runCheck} loading={checking} icon={Copy} disabled={!firstId || !secondId}>
              {t('duplication.check')}
            </Button>

            <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-brand-950">
                <Sparkles aria-hidden="true" className="h-4 w-4" />
                {t('duplication.explanation')}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-brand-900/80">{t('duplication.intentional')}</p>
            </div>

            <DisclaimerNote />
          </CardBody>
        </Card>

        <div className="space-y-5">
          {!result && !checking && (
            <Card>
              <EmptyState icon={Layers} title={t('duplication.selectTwo')} description={t('duplication.subtitle')} />
            </Card>
          )}

          {result && config && (
            <Card>
              <CardHeader
                title={t('duplication.check')}
                description={`${result.first.brand} · ${result.second.brand}`}
                icon={Copy}
                action={<Badge tone="purple">{t('common.demoData')}</Badge>}
              />
              <CardBody className="space-y-4">
                <Alert tone={config.tone} title={t(config.title)}>
                  {result.category === 'confirmed' || result.category === 'possible'
                    ? result.shared.length > 0
                      ? `${t('duplication.sameIngredient')} ${result.shared.join(', ')}`
                      : t('duplication.sameIngredient')
                    : result.category === 'insufficient'
                      ? t('duplication.insufficientBody')
                      : t('duplication.noneBody')}
                </Alert>

                <div className="grid gap-3 sm:grid-cols-2">
                  {[result.first, result.second].map((medicine, index) => {
                    const shared = medicine.activeIngredients.filter((ingredient) =>
                      result.shared.some((item) => item.toLowerCase() === ingredient.toLowerCase())
                    );
                    return (
                      <article key={medicine.id} className="rounded-xl border border-slate-200 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                          {index === 0 ? t('duplication.productA') : t('duplication.productB')}
                        </p>
                        <p className="clinical-term mt-0.5 text-[13px] font-semibold text-ink">{medicine.brand}</p>
                        <p className="clinical-term text-[11px] text-ink-mute">
                          {medicine.name} · {medicine.strength}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {medicine.activeIngredients.map((ingredient) => (
                            <Badge
                              key={ingredient}
                              tone={shared.includes(ingredient) ? 'warning' : 'neutral'}
                              className="clinical-term"
                            >
                              {ingredient}
                            </Badge>
                          ))}
                        </div>
                        <p className="mt-2 text-[10px] text-ink-mute">
                          {t('duplication.formulation')}: {medicine.form} · {medicine.strength}
                        </p>
                      </article>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                    {t('duplication.whyFlagged')}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                    {result.shared.length > 0
                      ? `${result.first.brand} and ${result.second.brand} both contain ${result.shared.join(', ')}. ${
                          result.strengthsDiffer ? t('duplication.strengthDiffers') + '. ' : ''
                        }${t('duplication.explanation')}`
                      : t('duplication.noneBody')}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                      {t('duplication.verification')}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{t('common.demoData')}</Badge>
                      <Badge tone="warning">{t('common.notVerified')}</Badge>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                      {t('duplication.duplicatedIngredient')}
                    </p>
                    <p className="clinical-term mt-1.5 text-[12px] font-semibold text-ink">
                      {result.shared.length > 0 ? result.shared.join(', ') : t('common.none')}
                    </p>
                  </div>
                </div>

                <Alert tone="warning" title={t('common.reviewRecommended')}>
                  {t('duplication.review')}
                </Alert>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <SourceLine source={result.source} updated={result.checkedAt} />
                  <DataOriginBadge origin="automated" />
                </div>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title={t('duplication.intentional')} icon={ShieldAlert} />
            <CardBody>
              <p className="text-[12px] leading-relaxed text-ink-soft">{t('duplication.explanation')}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-mute">{t('duplication.review')}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('nav.duplication')} icon={History} />
            <CardBody>
              {record.duplicationChecks.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noChecks')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.duplicationChecks.slice(0, 5).map((entry) => (
                    <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-medium text-ink">
                          {entry.first} + {entry.second}
                        </p>
                        <span className="text-[10px] text-ink-mute">{formatDate(entry.date, meta.locale)}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-mute">
                        {entry.shared.length > 0
                          ? `${t('duplication.duplicatedIngredient')}: ${entry.shared.join(', ')}`
                          : t('duplication.noneBody')}
                      </p>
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

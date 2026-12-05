import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ExternalLink,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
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
} from '../../components/ui';
import { DemoNotice, DisclaimerNote, MedicineSelect } from '../../components/shared/Clinical';
import { useCatalogue } from '../../hooks/useCatalogue';
import { pharmacyApi } from '../../services/api';
import { formatDateTime } from '../../utils/format';

const STATUS_LABELS = {
  confirmed: { key: 'pharmacy.statusConfirmed', tone: 'success' },
  reported: { key: 'pharmacy.statusReported', tone: 'warning' },
  out_of_stock: { key: 'pharmacy.statusOutOfStock', tone: 'danger' },
  unknown: { key: 'pharmacy.statusUnknown', tone: 'neutral' },
  no_integration: { key: 'pharmacy.statusNoIntegration', tone: 'neutral' },
};

export default function PharmacyLocatorPage() {
  const { medicines } = useCatalogue();
  const { t, meta } = useI18n();
  const [medicineId, setMedicineId] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ medicine = medicineId, q = query } = {}) => {
    setLoading(true);
    setError('');
    try {
      const response = await pharmacyApi.search({ medicineId: medicine, query: q });
      setData(response);
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load({ medicine: '', q: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const medicine = data?.medicine || null;
  const pharmacies = data?.pharmacies || [];
  const hasAvailable = pharmacies.some((pharmacy) =>
    ['confirmed', 'reported'].includes(pharmacy.availability.status)
  );
  const unavailable = medicine && !hasAvailable;
  const alternatives = pharmacies.filter((pharmacy) => pharmacy.availability.status === 'confirmed');

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.records')}
        title={t('pharmacy.title')}
        description={t('pharmacy.subtitle')}
      />

      <DemoNotice className="mb-5" />

      <Card className="mb-5">
        <CardBody className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <Field label={t('pharmacy.searchByIngredient')} htmlFor="pharmacy-medicine">
            <MedicineSelect
              id="pharmacy-medicine"
              medicines={medicines}
              value={medicineId}
              onChange={(value) => {
                setMedicineId(value);
                load({ medicine: value });
              }}
              placeholder={t('pharmacy.searchPlaceholder')}
            />
          </Field>
          <Field label={t('pharmacy.nearby')} htmlFor="pharmacy-query">
            <Input
              id="pharmacy-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Indiranagar, Koramangala…"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  load();
                }
              }}
            />
          </Field>
          <Button icon={Search} onClick={() => load()} loading={loading}>
            {t('pharmacy.search')}
          </Button>
        </CardBody>
      </Card>

      {error && <Alert tone="danger" className="mb-5">{error}</Alert>}

      {medicine && (
        <Card className="mb-5">
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('pharmacy.availability')}</p>
              <p className="clinical-term mt-0.5 text-sm font-semibold text-ink">
                {medicine.brand} <span className="font-normal text-ink-mute">({medicine.name} · {medicine.strength})</span>
              </p>
            </div>
            <Badge tone={hasAvailable ? 'success' : 'warning'}>
              {hasAvailable ? t('pharmacy.statusReported') : t('pharmacy.statusUnknown')}
            </Badge>
          </CardBody>
        </Card>
      )}

      {loading && !data ? (
        <PageLoader label={t('common.loading')} />
      ) : pharmacies.length === 0 ? (
        <Card>
          <EmptyState icon={Store} title={t('pharmacy.noneFound')} description={t('pharmacy.subtitle')} />
        </Card>
      ) : (
        <div className="space-y-4">
          {pharmacies.map((pharmacy) => {
            const availability = pharmacy.availability || { status: 'unknown' };
            const status = STATUS_LABELS[availability.status] || STATUS_LABELS.unknown;
            return (
              <Card key={pharmacy.id}>
                <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                      <Store aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-ink">{pharmacy.name}</h2>
                        <Badge tone={pharmacy.openNow ? 'success' : 'neutral'} dot>
                          {pharmacy.openNow ? t('pharmacy.openNow') : t('pharmacy.closed')}
                        </Badge>
                      </div>
                      <p className="mt-1 flex items-start gap-1.5 text-[12px] text-ink-mute">
                        <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {pharmacy.address}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-mute">
                        <a href={`tel:${pharmacy.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 hover:text-brand-700">
                          <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                          {pharmacy.phone}
                        </a>
                        <span>{pharmacy.hours}</span>
                        <span>
                          {t('pharmacy.distance')}: {pharmacy.distanceKm} km
                        </span>
                        <span>
                          {t('pharmacy.integrationLabel')}: {pharmacy.integration === 'none' ? t('pharmacy.noIntegrationShort') : pharmacy.integration}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 lg:w-[290px]">
                    <Badge tone={status.tone}>{t(status.key)}</Badge>
                    {availability.updatedAt && (
                      <p className="mt-1 text-[10px] text-ink-mute">
                        {t('pharmacy.lastStockUpdate')}: {formatDateTime(availability.updatedAt, meta.locale)}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={`tel:${pharmacy.phone.replace(/\s/g, '')}`}>
                        <Button size="sm" variant="secondary" icon={Phone}>
                          {t('pharmacy.confirmPhone')}
                        </Button>
                      </a>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${pharmacy.coords.lat}&mlon=${pharmacy.coords.lng}#map=17/${pharmacy.coords.lat}/${pharmacy.coords.lng}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="ghost" icon={ExternalLink}>
                          {t('pharmacy.viewMap')}
                        </Button>
                      </a>
                    </div>
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      {unavailable && (
        <Card className="mt-5 border-amber-200">
          <CardHeader title={t('pharmacy.unavailableTitle')} description={t('pharmacy.noSubstitute')} icon={AlertTriangle} />
          <CardBody className="space-y-4">
            <Alert tone="warning" title={t('pharmacy.callToConfirm')}>
              {t('pharmacy.noSubstitute')}
            </Alert>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Store aria-hidden="true" className="h-4 w-4 text-brand-600" />
                  {t('pharmacy.otherPharmacies')}
                </p>
                {alternatives.length === 0 ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
                    {t('pharmacy.statusUnknown')} — {t('pharmacy.callToConfirm')}
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {alternatives.map((pharmacy) => (
                      <li key={pharmacy.id} className="text-[11px] text-ink-soft">
                        <p className="font-medium text-ink">{pharmacy.name}</p>
                        <p className="text-ink-mute">{pharmacy.phone}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Building2 aria-hidden="true" className="h-4 w-4 text-teal-600" />
                  {t('pharmacy.manufacturer')}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
                  Contact the manufacturer or an authorised distributor to locate a legitimate supply. Verify the product through the packaging and batch details.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Truck aria-hidden="true" className="h-4 w-4 text-violet-600" />
                  {t('pharmacy.importInfo')}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">{t('pharmacy.importNote')}</p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <ShieldCheck aria-hidden="true" className="h-4 w-4 text-emerald-600" />
                  {t('pharmacy.regulatory')}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
                  {t('pharmacy.regulatoryBody')} — check current official import and sale requirements before ordering.
                </p>
                <a
                  href="https://cdsco.gov.in"
                  target="_blank"
                  rel="noreferrer"
                  className="link mt-2 inline-flex items-center gap-1 text-[11px]"
                >
                  cdsco.gov.in
                  <ExternalLink aria-hidden="true" className="h-3 w-3" />
                </a>
              </div>
            </div>

            <p className="text-[10px] leading-relaxed text-ink-mute">{t('pharmacy.linkDisclaimer')}</p>
          </CardBody>
        </Card>
      )}

      <Card className="mt-5">
        <CardHeader title={t('pharmacy.availability')} icon={ShieldCheck} />
        <CardBody>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(STATUS_LABELS).map(([key, config]) => (
              <div key={key} className="rounded-lg border border-slate-200 p-3">
                <Badge tone={config.tone}>{t(config.key)}</Badge>
                <p className="mt-1.5 text-[10px] leading-relaxed text-ink-mute">{t('pharmacy.demoStock')}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-mute">{t('pharmacy.callToConfirm')}</p>
        </CardBody>
      </Card>

      <DisclaimerNote className="mt-5" />
    </div>
  );
}

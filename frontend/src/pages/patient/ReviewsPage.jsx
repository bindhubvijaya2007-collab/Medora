import { useState } from 'react';
import {
  ClipboardCheck,
  Clock3,
  MessageSquarePlus,
  ShieldAlert,
  Stethoscope,
  UserCheck,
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
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui';
import { DataOriginBadge, DisclaimerNote, DemoNotice } from '../../components/shared/Clinical';
import { formatDate } from '../../utils/format';

const COMPONENTS = [
  { value: 'allergy', labelKey: 'allergy.title' },
  { value: 'interaction', labelKey: 'interaction.title' },
  { value: 'duplication', labelKey: 'duplication.title' },
  { value: 'screening', labelKey: 'screening.title' },
  { value: 'medication', labelKey: 'dashboard.currentMedications' },
  { value: 'report', labelKey: 'reports.title' },
];

const STATUS_KEYS = {
  pending: 'reviews.pending',
  in_progress: 'reviews.inProgress',
  completed: 'reviews.completed',
};

const STATUS_TONES = {
  pending: 'warning',
  in_progress: 'info',
  completed: 'success',
};

const EMPTY_FORM = { component: '', subject: '', message: '', findings: [] };

export default function ReviewsPage() {
  const { t, meta } = useI18n();
  const { record, loading, requestReview, openAlerts } = useData();
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const reviews = record.reviews.filter((review) => (filter === 'all' ? true : review.status !== 'completed'));
  const pendingCount = record.reviews.filter((review) => review.status !== 'completed').length;

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.component) next.component = t('auth.requiredField');
    if (!form.subject.trim()) next.subject = t('auth.requiredField');
    if (!form.message.trim()) next.message = t('auth.requiredField');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await requestReview({
        component: form.component,
        subject: form.subject,
        message: form.message,
        patientMessage: form.message,
        findings: form.findings,
        status: 'pending',
      });
      setForm(EMPTY_FORM);
      setOpen(false);
    } catch {
      setErrors({ form: t('common.errorGeneric') });
    } finally {
      setSubmitting(false);
    }
  };

  const componentLabel = (component) =>
    t(COMPONENTS.find((item) => item.value === component)?.labelKey || 'reviews.component');

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.clinicalTools')}
        title={t('reviews.title')}
        description={t('reviews.subtitle')}
        actions={
          <Button icon={MessageSquarePlus} onClick={() => setOpen(true)}>
            {t('reviews.request')}
          </Button>
        }
      />

      <DemoNotice className="mb-5" />

      <Alert tone="danger" className="mb-5" title={t('reviews.notForEmergency')} icon={ShieldAlert}>
        {t('screening.emergencyText')}
      </Alert>

      <div className="mb-4">
        <Tabs
          ariaLabel={t('reviews.title')}
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'all', label: t('common.all'), count: record.reviews.length },
            { id: 'open', label: t('reviews.awaiting'), count: pendingCount },
          ]}
        />
      </div>

      {reviews.length === 0 ? (
        <Card>
          <EmptyState
            icon={ClipboardCheck}
            title={t('reviews.none')}
            description={t('reviews.subtitle')}
            action={
              <Button size="sm" icon={MessageSquarePlus} onClick={() => setOpen(true)}>
                {t('reviews.request')}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <Card key={review.id}>
              <CardHeader
                title={review.subject}
                description={`${componentLabel(review.component)} · ${t('reviews.requestedOn')}: ${formatDate(review.requestedOn, meta.locale)}`}
                icon={ClipboardCheck}
                action={
                  <Badge tone={STATUS_TONES[review.status] || 'neutral'} dot>
                    {t(STATUS_KEYS[review.status] || 'reviews.pending')}
                  </Badge>
                }
              />
              <CardBody className="space-y-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                    {t('reviews.automatedFindings')}
                  </p>
                  <p className="clinical-term mt-1 text-[12px] leading-relaxed text-ink-soft">{review.automatedFinding}</p>
                  <DataOriginBadge origin="automated" className="mt-1.5" />
                </div>

                {review.patientMessage && (
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('reviews.message')}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{review.patientMessage}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-mute">
                  <span className="inline-flex items-center gap-1.5">
                    <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
                    {t('reviews.reviewer')}: {review.reviewer || '—'}
                  </span>
                  {review.completedOn && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                      {formatDate(review.completedOn, meta.locale)}
                    </span>
                  )}
                  {review.reviewer && (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                      {t('reviews.verifiedReviewer')}
                    </span>
                  )}
                </div>

                {review.professionalDecision ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-900">
                        {t('reviews.professionalDecision')}
                      </p>
                      <DataOriginBadge origin="clinician" />
                    </div>
                    <p className="clinical-term mt-1 text-[12px] leading-relaxed text-emerald-950">
                      {review.professionalDecision}
                    </p>
                    {review.notes && <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-900/80">{review.notes}</p>}
                  </div>
                ) : (
                  <p className="text-[11px] leading-relaxed text-ink-mute">{t('reviews.noDecision')}</p>
                )}
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <DisclaimerNote className="mt-6" />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('reviews.requestTitle')}
        description={t('reviews.subtitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="review-form" loading={submitting}>
              {t('common.submit')}
            </Button>
          </>
        }
      >
        <form id="review-form" onSubmit={submit} className="space-y-4" noValidate>
          {errors.form && <Alert tone="danger">{errors.form}</Alert>}

          <Field label={t('reviews.component')} htmlFor="review-component" required error={errors.component}>
            <Select
              id="review-component"
              value={form.component}
              onChange={(event) => setForm({ ...form, component: event.target.value })}
              error={Boolean(errors.component)}
            >
              <option value="">{t('common.select')}</option>
              {COMPONENTS.map((component) => (
                <option key={component.value} value={component.value}>
                  {t(component.labelKey)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={t('duplication.whyFlagged')} htmlFor="review-subject" hint={t('reviews.automatedFindings')} required error={errors.subject}>
            <Input
              id="review-subject"
              value={form.subject}
              onChange={(event) => setForm({ ...form, subject: event.target.value })}
              error={Boolean(errors.subject)}
              placeholder={t('reviews.component')}
            />
          </Field>

          {openAlerts.length > 0 && (
            <fieldset>
              <legend className="label">{t('reviews.selectItems')}</legend>
              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                {openAlerts.map((alert) => {
                  const selected = form.findings.includes(alert.title);
                  return (
                    <Checkbox
                      key={alert.id}
                      id={`finding-${alert.id}`}
                      label={alert.title}
                      description={alert.body}
                      checked={selected}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          findings: event.target.checked
                            ? [...form.findings, alert.title]
                            : form.findings.filter((item) => item !== alert.title),
                        })
                      }
                    />
                  );
                })}
              </div>
            </fieldset>
          )}

          <Field label={t('reviews.message')} htmlFor="review-message" required error={errors.message}>
            <Textarea
              id="review-message"
              rows={3}
              value={form.message}
              onChange={(event) => setForm({ ...form, message: event.target.value })}
              error={Boolean(errors.message)}
              placeholder={t('reviews.notesPlaceholder')}
            />
          </Field>

          <Alert tone="warning">{t('reviews.notForEmergency')}</Alert>
        </form>
      </Modal>
    </div>
  );
}

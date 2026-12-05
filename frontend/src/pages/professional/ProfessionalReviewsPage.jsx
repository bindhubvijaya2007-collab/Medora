import { useEffect, useState } from 'react';
import { ClipboardCheck, FileText, ShieldAlert, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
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
  EmptyState,
  Field,
  Modal,
  PageLoader,
  Tabs,
  Textarea,
} from '../../components/ui';
import {
  DataOriginBadge,
  DemoNotice,
  DisclaimerNote,
  SeverityBadge,
  SourceLine,
  VerifiedBadge,
} from '../../components/shared/Clinical';
import { reviewsApi } from '../../services/api';
import { formatDate } from '../../utils/format';

const STATUS_KEYS = { pending: 'reviews.pending', in_progress: 'reviews.inProgress', completed: 'reviews.completed' };
const STATUS_TONES = { pending: 'warning', in_progress: 'info', completed: 'success' };

export default function ProfessionalReviewsPage() {
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const { toast } = useToast();
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('open');
  const [active, setActive] = useState(null);
  const [decision, setDecision] = useState('');
  const [notes, setNotes] = useState('');
  const [evidenceReviewed, setEvidenceReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const verified = Boolean(user?.verified);

  useEffect(() => {
    let mounted = true;
    reviewsApi
      .professionalQueue()
      .then((data) => {
        if (mounted) setQueue(data);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!verified) {
    return (
      <div>
        <PageHeader eyebrow={t('nav.professional')} title={t('reviews.queue')} actions={<VerifiedBadge verified={false} />} />
        <Alert tone="warning" title={t('roles.pendingVerification')} icon={ShieldAlert}>
          {t('roles.verificationNotice')}
        </Alert>
      </div>
    );
  }

  if (loading) return <PageLoader label={t('common.loading')} />;

  const rows = queue.filter((review) =>
    filter === 'open' ? review.status !== 'completed' : review.status === 'completed'
  );

  const openReview = (review) => {
    setActive(review);
    setDecision(review.professionalDecision || '');
    setNotes(review.notes || '');
    setEvidenceReviewed(false);
    setError('');
  };

  const submitDecision = async (event) => {
    event.preventDefault();
    if (!decision.trim()) {
      setError(t('auth.requiredField'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await reviewsApi.submitDecision({
        id: active.id,
        decision,
        notes,
        evidenceReviewed: evidenceReviewed
          ? [active.source || t('reviews.sourceEvidence')]
          : [],
      });
      setQueue((current) =>
        current.map((review) =>
          review.id === active.id
            ? {
                ...review,
                status: 'completed',
                professionalDecision: result.professionalDecision,
                notes: result.notes,
                completedOn: new Date().toISOString(),
              }
            : review
        )
      );
      setActive(null);
      toast.success(t('reviews.decisionSaved'));
    } catch {
      setError(t('common.errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.professional')}
        title={t('reviews.queue')}
        description={t('reviews.subtitle')}
        actions={<VerifiedBadge verified />}
      />

      <DemoNotice className="mb-5" />

      <Alert tone="warning" className="mb-5" title={t('dashboard.automatedVsProfessional')} icon={Stethoscope}>
        {t('dashboard.automatedVsProfessional')}
      </Alert>

      <div className="mb-4">
        <Tabs
          ariaLabel={t('reviews.queue')}
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'open', label: t('reviews.awaiting'), count: queue.filter((review) => review.status !== 'completed').length },
            { id: 'completed', label: t('reviews.completed'), count: queue.filter((review) => review.status === 'completed').length },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardCheck} title={t('reviews.noQueue')} description={t('reviews.subtitle')} />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((review) => {
            const isMine =
              review.assignedTo === 'pro-meera' ? user.role === 'doctor' : user.role === 'pharmacist';
            return (
              <Card key={review.id}>
                <CardHeader
                  title={review.subject}
                  description={`${review.patientName} · ${t('reviews.requestedOn')}: ${formatDate(review.requestedOn, meta.locale)}`}
                  icon={FileText}
                  action={
                    <div className="flex flex-wrap gap-2">
                      {isMine && <Badge tone="info">{t('reviews.assigned')}</Badge>}
                      <Badge tone={STATUS_TONES[review.status] || 'neutral'} dot>
                        {t(STATUS_KEYS[review.status] || 'reviews.pending')}
                      </Badge>
                    </div>
                  }
                />
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={review.severity} />
                    <Badge tone="neutral">{t('reviews.component')}: {review.component}</Badge>
                  </div>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                      {t('reviews.automatedFindings')}
                    </p>
                    <p className="clinical-term mt-1 text-[12px] leading-relaxed text-ink-soft">{review.automatedFinding}</p>
                    <DataOriginBadge origin="automated" className="mt-1.5" />
                  </div>

                  <SourceLine source={review.source} />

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
                      {review.notes && <p className="mt-1 text-[11px] leading-relaxed text-emerald-900/80">{review.notes}</p>}
                    </div>
                  ) : (
                    <Button size="sm" icon={ClipboardCheck} onClick={() => openReview(review)}>
                      {t('reviews.saveDecision')}
                    </Button>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <DisclaimerNote className="mt-5" />

      <Modal
        open={Boolean(active)}
        onClose={() => setActive(null)}
        title={t('reviews.professionalDecision')}
        description={active ? `${active.patientName} — ${active.subject}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActive(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="decision-form" loading={saving}>
              {t('reviews.saveDecision')}
            </Button>
          </>
        }
      >
        <form id="decision-form" onSubmit={submitDecision} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}

          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('reviews.automatedFindings')}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{active?.automatedFinding}</p>
          </div>

          <Field label={t('reviews.professionalDecision')} htmlFor="decision" required>
            <Textarea
              id="decision"
              rows={4}
              value={decision}
              onChange={(event) => setDecision(event.target.value)}
              placeholder={t('reviews.reviewNotePlaceholder')}
              error={Boolean(error)}
            />
          </Field>

          <Field label={t('reviews.notes')} htmlFor="decision-notes">
            <Textarea
              id="decision-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={t('reviews.reviewNotePlaceholder')}
            />
          </Field>

          <Checkbox
            id="evidence-reviewed"
            label={t('reviews.evidence')}
            checked={evidenceReviewed}
            onChange={(event) => setEvidenceReviewed(event.target.checked)}
          />

          <p className="text-[10px] leading-relaxed text-ink-mute">{t('reviews.requiresVerified')}</p>
        </form>
      </Modal>
    </div>
  );
}

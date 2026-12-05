import { useState } from 'react';
import { AlertTriangle, Paperclip, Plus, ShieldAlert, Trash2 } from 'lucide-react';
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
  Modal,
  PageLoader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui';
import { DataOriginBadge, DemoNotice, DisclaimerNote, SeverityBadge } from '../../components/shared/Clinical';
import { formatDate } from '../../utils/format';
import { allergyApi } from '../../services/api';

const EMPTY_FORM = {
  allergen: '',
  type: 'known',
  reaction: '',
  severity: 'moderate',
  dateOfReaction: '',
  medicineOrSubstance: '',
  notes: '',
  document: '',
};

export default function AllergyManagementPage() {
  const { t, meta } = useI18n();
  const { record, loading, addAllergy, removeAllergy } = useData();
  const [tab, setTab] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [pendingDocument, setPendingDocument] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const allergies = record.allergies.filter((allergy) => {
    if (tab === 'all') return true;
    return allergy.type === tab;
  });

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPendingDocument({ name: file.name, size: file.size });
    try {
      await allergyApi.uploadDocument({ allergyId: 'pending', filename: file.name, size: file.size });
    } catch {
      // Metadata-only in this prototype; no clinical file is uploaded.
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.allergen.trim()) next.allergen = t('auth.requiredField');
    if (!form.reaction.trim()) next.reaction = t('auth.requiredField');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await addAllergy({
        allergen: form.allergen.trim(),
        type: form.type,
        reaction: form.reaction.trim(),
        severity: form.severity,
        dateOfReaction: form.dateOfReaction || new Date().toISOString().slice(0, 10),
        medicineOrSubstance: form.medicineOrSubstance || form.allergen,
        professionalConfirmed: false,
        confirmedBy: null,
        notes: form.notes,
        document: pendingDocument?.name || null,
      });
      setForm(EMPTY_FORM);
      setPendingDocument(null);
      setErrors({});
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await removeAllergy(removeTarget.id);
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.myHealth')}
        title={t('allergy.title')}
        description={t('allergy.subtitle')}
        actions={
          <Button icon={Plus} onClick={() => setAddOpen(true)}>
            {t('allergy.addAllergy')}
          </Button>
        }
      />

      <DemoNotice className="mb-5" />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          ariaLabel={t('allergy.type')}
          value={tab}
          onChange={setTab}
          items={[
            { id: 'all', label: t('common.all'), count: record.allergies.length },
            { id: 'known', label: t('allergy.known'), count: record.allergies.filter((item) => item.type === 'known').length },
            { id: 'suspected', label: t('allergy.suspected'), count: record.allergies.filter((item) => item.type === 'suspected').length },
          ]}
        />
        <p className="text-[11px] text-ink-mute">{t('allergy.recordUsed')}</p>
      </div>

      {allergies.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title={t('allergy.none')}
            description={t('allergy.patientReportedNote')}
            action={
              <Button size="sm" icon={Plus} onClick={() => setAddOpen(true)}>
                {t('allergy.addAllergy')}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {allergies.map((allergy) => (
            <Card key={allergy.id} className="flex flex-col">
              <CardHeader
                title={allergy.allergen}
                description={`${allergy.medicineOrSubstance} · ${formatDate(allergy.dateOfReaction, meta.locale)}`}
                icon={ShieldAlert}
                action={<SeverityBadge severity={allergy.severity} />}
              />
              <CardBody className="flex-1 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={allergy.type === 'known' ? 'info' : 'neutral'}>{t(`allergy.${allergy.type}`)}</Badge>
                  <Badge tone={allergy.professionalConfirmed ? 'success' : 'warning'}>
                    {allergy.professionalConfirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported')}
                  </Badge>
                  <DataOriginBadge origin={allergy.professionalConfirmed ? 'clinician' : 'user'} />
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('allergy.reaction')}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{allergy.reaction}</p>
                </div>

                {allergy.notes && (
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-mute">{t('allergy.notes')}</p>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">{allergy.notes}</p>
                  </div>
                )}

                {allergy.document && (
                  <p className="flex items-center gap-1.5 text-[11px] text-ink-mute">
                    <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
                    {allergy.document}
                  </p>
                )}

                {allergy.type === 'suspected' && (
                  <Alert tone="warning" className="text-[11px]">
                    {t('allergy.patientReportedNote')}
                  </Alert>
                )}

                <div className="mt-auto flex justify-end pt-1">
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => setRemoveTarget(allergy)}
                  >
                    {t('common.remove')}
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Alert tone="info" title={t('allergy.confirmationStatus')}>
          {t('roles.verificationNotice')}
        </Alert>
        <Alert tone="warning" title={t('allergy.crossReactivity')}>
          {t('allergy.crossNote')}
        </Alert>
      </div>

      <DisclaimerNote className="mt-6" />

      {/* Add allergy modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('allergy.addAllergy')}
        description={t('allergy.subtitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="allergy-form" loading={saving}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form id="allergy-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('allergy.allergen')}
            htmlFor="allergen"
            required
            hint={t('allergy.allergenHint')}
            error={errors.allergen}
            className="sm:col-span-2"
          >
            <Input
              id="allergen"
              value={form.allergen}
              onChange={(event) => setForm({ ...form, allergen: event.target.value })}
              error={Boolean(errors.allergen)}
              placeholder="Penicillin"
            />
          </Field>

          <Field label={t('allergy.type')} htmlFor="allergy-type" required>
            <Select
              id="allergy-type"
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
            >
              <option value="known">{t('allergy.known')}</option>
              <option value="suspected">{t('allergy.suspected')}</option>
            </Select>
          </Field>

          <Field label={t('allergy.severity')} htmlFor="allergy-severity" required>
            <Select
              id="allergy-severity"
              value={form.severity}
              onChange={(event) => setForm({ ...form, severity: event.target.value })}
            >
              <option value="mild">{t('allergy.mild')}</option>
              <option value="moderate">{t('allergy.moderate')}</option>
              <option value="severe">{t('allergy.severe')}</option>
              <option value="unknown">{t('allergy.unknownSeverity')}</option>
            </Select>
          </Field>

          <Field
            label={t('allergy.reaction')}
            htmlFor="allergy-reaction"
            required
            error={errors.reaction}
            className="sm:col-span-2"
          >
            <Textarea
              id="allergy-reaction"
              rows={2}
              value={form.reaction}
              onChange={(event) => setForm({ ...form, reaction: event.target.value })}
              error={Boolean(errors.reaction)}
              placeholder="Hives and facial swelling"
            />
          </Field>

          <Field label={t('allergy.dateOfReaction')} htmlFor="allergy-date">
            <Input
              id="allergy-date"
              type="date"
              value={form.dateOfReaction}
              onChange={(event) => setForm({ ...form, dateOfReaction: event.target.value })}
            />
          </Field>

          <Field label={t('allergy.medicineOrSubstance')} htmlFor="allergy-substance">
            <Input
              id="allergy-substance"
              value={form.medicineOrSubstance}
              onChange={(event) => setForm({ ...form, medicineOrSubstance: event.target.value })}
              placeholder="Amoxicillin"
            />
          </Field>

          <Field label={t('allergy.notes')} htmlFor="allergy-notes" className="sm:col-span-2">
            <Textarea
              id="allergy-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </Field>

          <Field
            label={t('allergy.supportingDocs')}
            htmlFor="allergy-document"
            hint={t('allergy.uploadHint')}
            className="sm:col-span-2"
          >
            <input
              id="allergy-document"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={handleFile}
              className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[13px] text-ink-soft file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-brand-700"
            />
            {pendingDocument && (
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-mute">
                <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
                {pendingDocument.name} · {(pendingDocument.size / 1024).toFixed(0)} KB (demo, not uploaded)
              </p>
            )}
          </Field>

          <p className="sm:col-span-2 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-ink-mute">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            {t('allergy.patientReportedNote')}
          </p>
        </form>
      </Modal>

      {/* Remove confirmation */}
      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={t('allergy.removeConfirm')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={removing} onClick={confirmRemove}>
              {t('common.remove')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">
          <span className="clinical-term font-semibold text-ink">{removeTarget?.allergen}</span> — {removeTarget?.reaction}
        </p>
      </Modal>
    </div>
  );
}

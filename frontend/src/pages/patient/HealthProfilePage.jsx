import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  FileText,
  FlaskConical,
  Pencil,
  Pill,
  ShieldAlert,
  Stethoscope,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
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
  DefinitionList,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  Textarea,
} from '../../components/ui';
import { DataOriginBadge, DemoNotice, DisclaimerNote, SeverityBadge } from '../../components/shared/Clinical';
import { formatDate } from '../../utils/format';
import { downloadBlob, downloadJson } from '../../utils/export';
import { profileApi } from '../../services/api';

export default function HealthProfilePage() {
  const { t, meta } = useI18n();
  const { record, loading, updateProfile, requestDeletion } = useData();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteDone, setDeleteDone] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const { patient } = record;

  const openEdit = () => {
    setForm({
      name: patient.name || '',
      mobile: patient.mobile || '',
      dob: patient.dob || '',
      gender: patient.gender || '',
      bloodGroup: patient.bloodGroup || '',
      address: patient.address || '',
      emergencyName: patient.emergencyContact?.name || '',
      emergencyRelation: patient.emergencyContact?.relation || '',
      emergencyPhone: patient.emergencyContact?.phone || '',
    });
    setEditOpen(true);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        name: form.name,
        mobile: form.mobile,
        dob: form.dob,
        gender: form.gender,
        bloodGroup: form.bloodGroup,
        address: form.address,
        emergencyContact: {
          name: form.emergencyName,
          relation: form.emergencyRelation,
          phone: form.emergencyPhone,
        },
      });
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const exportProfile = async () => {
    try {
      const data = await profileApi.exportAll();
      downloadJson(data, `medora-health-profile-${new Date().toISOString().slice(0, 10)}.json`);
      toast.success(t('profile.exportProfile'));
    } catch {
      toast.error(t('common.errorGeneric'));
    }
  };

  const downloadDocument = (document) => {
    downloadBlob(
      `MEDORA demo document\n\nName: ${document.name}\nCategory: ${document.category}\nUploaded: ${document.uploadedOn}\n\nThis Phase 1 prototype stores document metadata only. No real clinical file is attached.`,
      `${document.name.replace(/\s+/g, '-').toLowerCase()}.txt`,
      'text/plain;charset=utf-8'
    );
    toast.info(t('common.demoData'));
  };

  const submitDeletion = async () => {
    if (deleteConfirm.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await requestDeletion();
      setDeleteDone(true);
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.myHealth')}
        title={t('profile.title')}
        description={t('profile.subtitle')}
        actions={
          <>
            <Button variant="secondary" icon={Pencil} onClick={openEdit}>
              {t('common.edit')}
            </Button>
            <Button variant="secondary" icon={Download} onClick={exportProfile}>
              {t('profile.exportProfile')}
            </Button>
            <Button variant="danger-ghost" icon={Trash2} onClick={() => setDeleteOpen(true)}>
              {t('profile.requestDeletion')}
            </Button>
          </>
        }
      />

      <DemoNotice compact className="mb-4" />
      {deleteDone && (
        <Alert tone="success" className="mb-5">
          {t('profile.deleteRequested')}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader title={t('profile.personalInfo')} icon={UserRound} action={<DataOriginBadge origin="user" />} />
            <CardBody>
              <DefinitionList
                items={[
                  { label: t('auth.fullName'), value: patient.name },
                  { label: t('auth.email'), value: patient.email },
                  { label: t('auth.mobile'), value: patient.mobile || t('profile.notRecorded') },
                  { label: t('profile.dob'), value: patient.dob ? formatDate(patient.dob, meta.locale) : t('profile.notRecorded') },
                  { label: t('profile.gender'), value: patient.gender || t('profile.notRecorded') },
                  { label: t('profile.bloodGroup'), value: patient.bloodGroup || t('profile.notRecorded') },
                  { label: t('pharmacy.address'), value: patient.address || t('profile.notRecorded'), full: true },
                  {
                    label: t('profile.emergencyContact'),
                    value: patient.emergencyContact?.name
                      ? `${patient.emergencyContact.name} (${patient.emergencyContact.relation}) · ${patient.emergencyContact.phone}`
                      : t('profile.notRecorded'),
                    full: true,
                  },
                ]}
              />
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge tone={patient.emailVerified ? 'success' : 'warning'}>
                  {patient.emailVerified ? t('auth.verifiedEmail') : t('auth.emailNotVerified')}
                </Badge>
                <Badge tone="neutral">
                  {t('roles.patient')} · {t('profile.patientEntered')}
                </Badge>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.conditions')} icon={Stethoscope} />
            <CardBody>
              {record.conditions.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('profile.notRecorded')}</p>
              ) : (
                <ul className="space-y-3">
                  {record.conditions.map((condition) => (
                    <li key={condition.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">{condition.name}</p>
                          <p className="mt-0.5 text-[11px] text-ink-mute">
                            {condition.recordedBy} · {formatDate(condition.recordedOn, meta.locale)}
                          </p>
                        </div>
                        <DataOriginBadge origin={condition.type === 'clinician' ? 'clinician' : 'user'} />
                      </div>
                      {condition.notes && <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">{condition.notes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t('profile.medications')}
              icon={Pill}
              action={
                <Link to="/app/interactions" className="text-[13px] font-semibold text-brand-700 hover:underline">
                  {t('nav.interactions')}
                </Link>
              }
            />
            <CardBody className="space-y-5">
              <div>
                <h3 className="mb-2 text-[13px] font-semibold text-ink">{t('dashboard.currentMedications')}</h3>
                {record.medications.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('dashboard.noMedications')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {record.medications.map((medication) => (
                      <li key={medication.id} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0">
                        <div>
                          <p className="clinical-term text-[13px] font-semibold text-ink">
                            {medication.brand} <span className="font-normal text-ink-mute">({medication.name})</span>
                          </p>
                          <p className="text-[11px] text-ink-mute">
                            {medication.strength} · {medication.dosage}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-mute">
                            {t('common.from')} {formatDate(medication.startedOn, meta.locale)} · {medication.prescribedBy}
                          </p>
                        </div>
                        <Badge tone={medication.source === 'professional' ? 'success' : 'neutral'}>
                          {medication.source === 'professional' ? t('profile.professionalRecorded') : t('profile.patientEntered')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-2 text-[13px] font-semibold text-ink">{t('dashboard.previousMedications')}</h3>
                {record.previousMedications.length === 0 ? (
                  <p className="text-sm text-ink-mute">{t('profile.notRecorded')}</p>
                ) : (
                  <ul className="space-y-2">
                    {record.previousMedications.map((medication) => (
                      <li key={medication.id} className="rounded-lg bg-slate-50 p-3">
                        <p className="clinical-term text-[12px] font-medium text-ink">
                          {medication.brand} · {medication.strength}
                        </p>
                        <p className="text-[11px] text-ink-mute">
                          {formatDate(medication.startedOn, meta.locale)} – {formatDate(medication.endedOn, meta.locale)}
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{medication.reason}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.documents')} description={t('profile.documentNote')} icon={FileText} />
            <CardBody>
              {record.documents.length === 0 ? (
                <EmptyState icon={FileText} title={t('profile.noDocuments')} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {record.documents.map((document) => (
                    <li key={document.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-500">
                        <FileText aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{document.name}</p>
                        <p className="text-[11px] text-ink-mute">
                          {document.type} · {formatDate(document.uploadedOn, meta.locale)} · {Math.round(document.size / 1000)} KB
                        </p>
                      </div>
                      <DataOriginBadge origin={document.source === 'clinician' ? 'clinician' : 'imported'} />
                      <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadDocument(document)}>
                        {t('common.download')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('profile.allergies')} icon={ShieldAlert} action={<Link to="/app/allergies" className="text-[12px] font-semibold text-brand-700 hover:underline">{t('common.viewAll')}</Link>} />
            <CardBody>
              {record.allergies.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('dashboard.noAllergies')}</p>
              ) : (
                <ul className="space-y-2.5">
                  {record.allergies.map((allergy) => (
                    <li key={allergy.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="clinical-term text-[13px] font-semibold text-ink">{allergy.allergen}</p>
                        <SeverityBadge severity={allergy.severity} />
                      </div>
                      <p className="mt-1 text-[11px] text-ink-mute">{allergy.reaction}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone={allergy.type === 'known' ? 'info' : 'neutral'}>{t(`allergy.${allergy.type}`)}</Badge>
                        <Badge tone={allergy.professionalConfirmed ? 'success' : 'warning'}>
                          {allergy.professionalConfirmed ? t('allergy.professionallyConfirmed') : t('allergy.selfReported')}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.measurements')} icon={FlaskConical} />
            <CardBody>
              {record.measurements.length === 0 ? (
                <p className="text-sm text-ink-mute">{t('profile.notRecorded')}</p>
              ) : (
                <ul className="space-y-2.5">
                  {record.measurements.map((measurement) => (
                    <li key={measurement.id} className="flex items-baseline justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                      <div>
                        <p className="text-[12px] font-medium text-ink">{measurement.label}</p>
                        <p className="text-[10px] text-ink-mute">{formatDate(measurement.measuredOn, meta.locale)} · {measurement.source}</p>
                      </div>
                      <p className="text-sm font-semibold text-ink">
                        {measurement.value} <span className="text-[11px] font-normal text-ink-mute">{measurement.unit}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[10px] leading-relaxed text-ink-mute">{t('common.demoDataNote')}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.reviewInfo')} icon={Stethoscope} />
            <CardBody className="space-y-3">
              {record.reviews.filter((review) => review.status === 'completed').length === 0 ? (
                <p className="text-sm text-ink-mute">{t('profile.noProfessional')}</p>
              ) : (
                record.reviews
                  .filter((review) => review.status === 'completed')
                  .map((review) => (
                    <div key={review.id} className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                      <p className="text-[12px] font-semibold text-ink">{review.subject}</p>
                      <p className="mt-1 text-[11px] text-ink-mute">
                        {review.reviewer} · {formatDate(review.completedOn, meta.locale)}
                      </p>
                      <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">{review.professionalDecision}</p>
                      <DataOriginBadge origin="clinician" className="mt-2" />
                    </div>
                  ))
              )}
              <Link to="/app/reviews" className="text-[12px] font-semibold text-brand-700 hover:underline">
                {t('reviews.title')}
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('profile.medicalHistory')} icon={FileText} />
            <CardBody>
              <DefinitionList
                columns={1}
                items={[
                  { label: t('profile.conditions'), value: record.conditions.map((item) => item.name).join(', ') || t('profile.notRecorded') },
                  { label: t('dashboard.previousMedications'), value: record.previousMedications.map((item) => item.brand).join(', ') || t('profile.notRecorded') },
                  { label: t('profile.allergies'), value: record.allergies.map((item) => item.allergen).join(', ') || t('profile.notRecorded') },
                ]}
              />
            </CardBody>
          </Card>

          <DisclaimerNote />
        </div>
      </div>

      {/* Edit modal */}
      <Modal
        open={editOpen && Boolean(form)}
        onClose={() => setEditOpen(false)}
        title={t('profile.editTitle')}
        description={t('profile.dataOwnership')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="profile-form" loading={saving}>
              {t('common.saveChanges')}
            </Button>
          </>
        }
      >
        {form && (
          <form id="profile-form" onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <Field label={t('auth.fullName')} htmlFor="profile-name" required>
              <Input
                id="profile-name"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
              />
            </Field>
            <Field label={t('auth.mobile')} htmlFor="profile-mobile">
              <Input
                id="profile-mobile"
                type="tel"
                value={form.mobile}
                onChange={(event) => setForm({ ...form, mobile: event.target.value })}
              />
            </Field>
            <Field label={t('profile.dob')} htmlFor="profile-dob">
              <Input
                id="profile-dob"
                type="date"
                value={form.dob}
                onChange={(event) => setForm({ ...form, dob: event.target.value })}
              />
            </Field>
            <Field label={t('profile.gender')} htmlFor="profile-gender">
              <Select
                id="profile-gender"
                value={form.gender}
                onChange={(event) => setForm({ ...form, gender: event.target.value })}
              >
                <option value="">{t('common.select')}</option>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
                <option>Prefer not to say</option>
              </Select>
            </Field>
            <Field label={t('profile.bloodGroup')} htmlFor="profile-blood">
              <Select
                id="profile-blood"
                value={form.bloodGroup}
                onChange={(event) => setForm({ ...form, bloodGroup: event.target.value })}
              >
                <option value="">{t('common.select')}</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => (
                  <option key={group}>{group}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('pharmacy.address')} htmlFor="profile-address" className="sm:col-span-2">
              <Textarea
                id="profile-address"
                rows={2}
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <h3 className="mb-2 text-[13px] font-semibold text-ink">{t('profile.emergencyContact')}</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t('auth.fullName')} htmlFor="emergency-name">
                  <Input
                    id="emergency-name"
                    value={form.emergencyName}
                    onChange={(event) => setForm({ ...form, emergencyName: event.target.value })}
                  />
                </Field>
                <Field label={t('profile.gender')} htmlFor="emergency-relation">
                  <Input
                    id="emergency-relation"
                    value={form.emergencyRelation}
                    onChange={(event) => setForm({ ...form, emergencyRelation: event.target.value })}
                    placeholder="Sibling, spouse…"
                  />
                </Field>
                <Field label={t('auth.mobile')} htmlFor="emergency-phone">
                  <Input
                    id="emergency-phone"
                    value={form.emergencyPhone}
                    onChange={(event) => setForm({ ...form, emergencyPhone: event.target.value })}
                  />
                </Field>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Deletion modal */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('profile.requestDeletion')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={deleteConfirm.trim().toUpperCase() !== 'DELETE'}
              onClick={submitDeletion}
            >
              {t('common.submit')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="warning" title={t('profile.deleteWarning')} icon={AlertTriangle}>
            {t('settings.rightsNote')}
          </Alert>
          <Field label={t('settings.confirmDelete')} htmlFor="delete-confirm">
            <Input
              id="delete-confirm"
              value={deleteConfirm}
              onChange={(event) => setDeleteConfirm(event.target.value)}
              placeholder="DELETE"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

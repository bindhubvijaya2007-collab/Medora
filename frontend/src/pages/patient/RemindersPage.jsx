import { useState } from 'react';
import { BellRing, Clock, Info, Pause, Play, Plus, Trash2, CheckCircle2 } from 'lucide-react';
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
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  Textarea,
} from '../../components/ui';
import { DemoNotice, DisclaimerNote, MedicineSelect } from '../../components/shared/Clinical';
import { useCatalogue } from '../../hooks/useCatalogue';
import { formatDate, formatTime } from '../../utils/format';

const EMPTY_FORM = {
  medicineId: '',
  dose: '',
  frequency: 'daily',
  times: '09:00',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: '',
  notes: '',
  confirmed: false,
};

export default function RemindersPage() {
  const { medicines } = useCatalogue();
  const { t, meta } = useI18n();
  const { record, loading, addReminder, updateReminder, removeReminder } = useData();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.medicineId) next.medicineId = t('auth.requiredField');
    if (!form.times.trim()) next.times = t('auth.requiredField');
    if (!form.confirmed) next.confirmed = t('reminders.helper');
    setErrors(next);
    if (Object.keys(next).length) return;

    const medicine = medicines.find((item) => item.id === form.medicineId);
    setSaving(true);
    try {
      await addReminder({
        medicineId: form.medicineId,
        medicineName: medicine ? `${medicine.brand} (${medicine.name})` : form.medicineId,
        dose: form.dose || '—',
        frequency: form.frequency,
        times: form.times.split(',').map((time) => time.trim()).filter(Boolean),
        startDate: form.startDate,
        endDate: form.endDate,
        notes: form.notes,
      });
      setForm(EMPTY_FORM);
      setErrors({});
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const frequencyLabel = (frequency) => {
    const map = {
      daily: 'reminders.daily',
      twice_daily: 'reminders.twiceDaily',
      weekly: 'reminders.weekly',
      as_needed: 'reminders.custom',
    };
    return t(map[frequency] || 'reminders.custom');
  };

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.records')}
        title={t('reminders.title')}
        description={t('reminders.subtitle')}
        actions={
          <Button icon={Plus} onClick={() => setAddOpen(true)}>
            {t('reminders.add')}
          </Button>
        }
      />

      <DemoNotice className="mb-5" />

      <Alert tone="info" className="mb-5" title={t('reminders.helper')} icon={Info}>
        {t('reminders.dosageNote')} {t('reminders.permission')}
      </Alert>

      {record.reminders.length === 0 ? (
        <Card>
          <EmptyState
            icon={BellRing}
            title={t('reminders.none')}
            description={t('reminders.helper')}
            action={
              <Button size="sm" icon={Plus} onClick={() => setAddOpen(true)}>
                {t('reminders.create')}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {record.reminders.map((reminder) => (
            <Card key={reminder.id}>
              <CardHeader
                title={reminder.medicineName}
                description={`${reminder.dose} · ${frequencyLabel(reminder.frequency)}`}
                icon={BellRing}
                action={
                  <Badge tone={reminder.status === 'active' ? 'success' : 'neutral'} dot>
                    {reminder.status === 'active' ? t('reminders.active') : t('reminders.paused')}
                  </Badge>
                }
              />
              <CardBody className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {reminder.times.map((time) => (
                    <span key={time} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand-800">
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      {formatTime(time, meta.locale)}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-ink-mute">
                  <p>
                    {t('reminders.startDate')}: {formatDate(reminder.startDate, meta.locale)}
                  </p>
                  <p>
                    {t('reminders.endDate')}: {reminder.endDate ? formatDate(reminder.endDate, meta.locale) : '—'}
                  </p>
                  <p className="col-span-2">
                    {t('reminders.confirmedBy')}: {reminder.confirmedBy || t('profile.patientEntered')}
                  </p>
                </div>

                {reminder.notes && <p className="text-[11px] leading-relaxed text-ink-mute">{reminder.notes}</p>}

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={CheckCircle2}
                    onClick={() => toast.success(t('reminders.taken'))}
                  >
                    {t('reminders.markTaken')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toast.info(t('reminders.snooze'))}
                  >
                    {t('reminders.snooze')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={reminder.status === 'active' ? Pause : Play}
                    onClick={() =>
                      updateReminder(reminder.id, { status: reminder.status === 'active' ? 'paused' : 'active' })
                    }
                  >
                    {reminder.status === 'active' ? t('reminders.pause') : t('reminders.resume')}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    icon={Trash2}
                    onClick={() => setRemoveTarget(reminder)}
                  >
                    {t('common.remove')}
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <DisclaimerNote className="mt-6" />

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('reminders.create')}
        description={t('reminders.subtitle')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="reminder-form" loading={saving}>
              {t('reminders.create')}
            </Button>
          </>
        }
      >
        <form id="reminder-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label={t('reminders.medicine')} htmlFor="reminder-medicine" required error={errors.medicineId} className="sm:col-span-2">
            <MedicineSelect
              id="reminder-medicine"
              medicines={medicines}
              value={form.medicineId}
              onChange={(value) => {
                const medicine = medicines.find((item) => item.id === value);
                setForm({ ...form, medicineId: value, dose: form.dose || medicine?.strength || '' });
              }}
            />
          </Field>

          <Field label={t('reminders.frequency')} htmlFor="reminder-frequency" required>
            <Select
              id="reminder-frequency"
              value={form.frequency}
              onChange={(event) => setForm({ ...form, frequency: event.target.value })}
            >
              <option value="daily">{t('reminders.daily')}</option>
              <option value="twice_daily">{t('reminders.twiceDaily')}</option>
              <option value="weekly">{t('reminders.weekly')}</option>
              <option value="custom">{t('reminders.custom')}</option>
            </Select>
          </Field>

          <Field label={t('reminders.times')} htmlFor="reminder-times" hint="08:00, 20:00" required error={errors.times}>
            <Input
              id="reminder-times"
              value={form.times}
              onChange={(event) => setForm({ ...form, times: event.target.value })}
              error={Boolean(errors.times)}
              placeholder="08:00, 20:00"
            />
          </Field>

          <Field label={t('reminders.medicine') + ' — ' + t('reminders.dose')} htmlFor="reminder-dose">
            <Input
              id="reminder-dose"
              value={form.dose}
              onChange={(event) => setForm({ ...form, dose: event.target.value })}
              placeholder="As prescribed"
            />
          </Field>

          <Field label={t('reminders.startDate')} htmlFor="reminder-start" required>
            <Input
              id="reminder-start"
              type="date"
              value={form.startDate}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })}
            />
          </Field>

          <Field label={t('reminders.endDate')} htmlFor="reminder-end" optionalLabel={t('common.optional')}>
            <Input
              id="reminder-end"
              type="date"
              value={form.endDate}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })}
            />
          </Field>

          <Field label={t('reminders.notes')} htmlFor="reminder-notes" className="sm:col-span-2">
            <Textarea
              id="reminder-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </Field>

          <div className="sm:col-span-2">
            <Checkbox
              id="reminder-confirm"
              label={t('reminders.helper')}
              checked={form.confirmed}
              onChange={(event) => setForm({ ...form, confirmed: event.target.checked })}
            />
            {errors.confirmed && <p className="mt-1 text-xs font-medium text-rose-700">{errors.confirmed}</p>}
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={t('reminders.deleteConfirm')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                removeReminder(removeTarget.id);
                setRemoveTarget(null);
              }}
            >
              {t('common.remove')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">{removeTarget?.medicineName}</p>
      </Modal>
    </div>
  );
}

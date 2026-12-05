import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { USE_MOCK } from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useI18n } from '../i18n/I18nProvider';
import {
  addPendingChanges,
  cacheRecord,
  clearDownloads,
  clearPendingChanges,
  getDemoSeedVersion,
  getSyncMeta,
  listDownloads,
  loadCachedRecord,
  loadPendingChanges,
  removeDownload,
  saveDownload,
  setDemoSeedVersion,
  setSyncMeta,
} from '../services/storage';
import { DEMO_SEED_VERSION } from '../services/mockData';

const DataContext = createContext(null);

// Reminders are the only record collection this client still writes locally.
// Preserve only pending local additions that the server has not returned; an
// item already on the server always keeps the server version.
const preservePendingReminders = (remote, cached, hasPendingChanges) => {
  if (!hasPendingChanges || !cached) return remote;
  const serverIds = new Set((remote.reminders || []).map((item) => item.id));
  const localOnly = (cached.reminders || []).filter(
    (item) => item.id && !serverIds.has(item.id)
  );
  if (localOnly.length === 0) return remote;
  return { ...remote, reminders: [...localOnly, ...(remote.reminders || [])] };
};

// Collections the patient can add to in demo mode. A newer demo seed replaces
// the seeded entries; entries the seed does not contain are carried across so
// nothing the patient entered is lost.
const DEMO_MERGE_COLLECTIONS = [
  'allergies',
  'medications',
  'reminders',
  'allergyChecks',
  'interactionChecks',
  'duplicationChecks',
  'reviews',
  'screeningHistory',
];

const mergeDemoRecord = (seed, cached) => {
  if (!cached) return seed;
  const next = { ...seed };
  // Profile details and notification preferences belong to the patient.
  next.patient = { ...seed.patient, ...cached.patient };
  next.preferences = { ...seed.preferences, ...cached.preferences };
  DEMO_MERGE_COLLECTIONS.forEach((key) => {
    const seedItems = seed[key] || [];
    const seedIds = new Set(seedItems.map((item) => item?.id).filter(Boolean));
    const entered = (cached[key] || []).filter((item) => item?.id && !seedIds.has(item.id));
    next[key] = [...entered, ...seedItems];
  });
  return next;
};

// Map locally changed record collections to the sync contract. A single
// collection can cover several top-level keys (for example medications and
// reminders), so the queue stores sync record types rather than raw objects.
const RECORD_SYNC_TYPES = {
  allergies: 'allergies',
  medications: 'medications',
  reminders: 'medications',
  allergyChecks: 'allergy_checks',
  interactionChecks: 'interaction_checks',
  duplicationChecks: 'duplication_checks',
  reviews: 'reviews',
  screeningHistory: 'screening',
  patient: 'profile',
  preferences: 'profile',
  consents: 'profile',
};

const SYNC_PAYLOADS = {
  allergies: (record) => ({ allergies: record.allergies || [] }),
  medications: (record) => ({
    current: record.medications || [],
    previous: record.previousMedications || [],
    reminders: record.reminders || [],
  }),
  allergy_checks: (record) => ({ checks: record.allergyChecks || [] }),
  interaction_checks: (record) => ({ checks: record.interactionChecks || [] }),
  duplication_checks: (record) => ({ checks: record.duplicationChecks || [] }),
  reviews: (record) => ({ reviews: record.reviews || [] }),
  screening: (record) => ({ screeningHistory: record.screeningHistory || [] }),
  profile: (record) => ({
    patient: record.patient,
    preferences: record.preferences,
    consents: record.consents || [],
  }),
  report: (record) => record,
};

const ALL_SYNC_TYPES = Object.keys(SYNC_PAYLOADS).filter((type) => type !== 'report');

const buildSyncRecords = (record, userId, types, versions) => {
  if (!record || !userId) return [];
  return types
    .filter((type) => SYNC_PAYLOADS[type])
    .map((type) => ({
      recordType: type,
      recordId: userId,
      clientVersion: Number(versions[type]) || 1,
      payload: SYNC_PAYLOADS[type](record),
    }));
};

/** A new patient starts with empty records — nothing is ever fabricated. */
const blankRecord = (user) => ({
  patient: {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile || '',
    dob: '',
    gender: '',
    bloodGroup: '',
    address: '',
    memberSince: new Date().toISOString().slice(0, 10),
    emailVerified: Boolean(user.emailVerified),
    language: user.language || 'en',
    emergencyContact: { name: '', relation: '', phone: '' },
  },
  conditions: [],
  allergies: [],
  medications: [],
  previousMedications: [],
  measurements: [],
  documents: [],
  screeningHistory: [],
  allergyChecks: [],
  interactionChecks: [],
  duplicationChecks: [],
  reminders: [],
  notifications: [],
  reviews: [],
  alerts: [],
  consents: [
    {
      id: 'consent-health',
      label: 'Health data processing for medicine safety features',
      status: 'granted',
      updatedOn: new Date().toISOString().slice(0, 10),
      required: true,
    },
    {
      id: 'consent-sharing',
      label: 'Share selected records with verified professionals',
      status: 'withdrawn',
      updatedOn: new Date().toISOString().slice(0, 10),
      required: false,
    },
  ],
  sessions: [],
  preferences: {
    emailNotifications: true,
    smsNotifications: false,
    inAppNotifications: true,
    medicationReminders: true,
    productUpdates: false,
    lowDataMode: false,
  },
});

export function DataProvider({ children }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const { toast } = useToast();

  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(0);
  const [lastSync, setLastSync] = useState(null);
  const [downloads, setDownloads] = useState([]);

  /* ------------------------------------------------------------- initial load */
  useEffect(() => {
    if (!user || user.role !== 'patient') {
      setRecord(null);
      setLoading(false);
      setError(null);
      setDownloads([]);
      return undefined;
    }

    let active = true;
    const cached = loadCachedRecord(user.id);
    const meta = getSyncMeta(user.id);
    // Older builds stamped lastSync on record load. Only a timestamp recorded
    // by the sync action is evidence of an actual successful synchronisation.
    const hasSuccessfulSync = meta.source === 'sync';

    if (cached) setRecord(cached);
    setLoading(!cached);
    setError(null);
    setPending(meta.pending || 0);
    setLastSync(hasSuccessfulSync ? meta.lastSync : null);
    if (!hasSuccessfulSync && meta.lastSync) {
      setSyncMeta(user.id, { ...meta, lastSync: null, source: null });
    }
    setDownloads(listDownloads(user.id));

    // In demo mode there is no server holding the patient's own edits, so the
    // locally cached record is the record. A newer demo seed replaces the
    // seeded entries once, keeping what the patient entered, so seed fixes
    // still reach a browser that already holds a record.
    const seedIsStale =
      USE_MOCK && Boolean(cached) && getDemoSeedVersion(user.id) !== DEMO_SEED_VERSION;
    const loader =
      USE_MOCK && cached && !seedIsStale
        ? Promise.resolve(cached)
        : USE_MOCK && user.id !== 'user-ananya'
          ? Promise.resolve(blankRecord(user))
          : api.records.getMine();

    loader
      .then((remote) => {
        if (!active) return;
        // In API mode the server record is authoritative. Only pending
        // local-only reminders that the server has never seen are carried
        // across this load. In demo mode a stale seed is merged into the
        // cached record instead.
        const nextRecord = USE_MOCK
          ? seedIsStale
            ? mergeDemoRecord(remote, cached)
            : remote
          : preservePendingReminders(remote, cached, (meta.pending || 0) > 0);
        if (USE_MOCK) setDemoSeedVersion(user.id, DEMO_SEED_VERSION);
        setRecord(nextRecord);
        cacheRecord(user.id, nextRecord);
        setLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError);
        setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  const markPending = useCallback(() => {
    if (!user?.id) return;
    setPending((current) => {
      const next = current + 1;
      const meta = getSyncMeta(user.id);
      setSyncMeta(user.id, { ...meta, lastSync, pending: next, source: lastSync ? 'sync' : null });
      return next;
    });
  }, [user?.id, lastSync]);

  /** Apply a local change, persist it, and flag it for synchronisation. */
  const commit = useCallback(
    (updater, { mark = true } = {}) => {
      setRecord((current) => {
        if (!current) return current;
        const next = typeof updater === 'function' ? updater(current) : updater;
        if (user?.id) {
          if (mark) {
            const changedKeys = Object.keys(next).filter((key) => next[key] !== current[key]);
            const types = [
              ...new Set(changedKeys.map((key) => RECORD_SYNC_TYPES[key]).filter(Boolean)),
            ];
            if (changedKeys.some((key) => !RECORD_SYNC_TYPES[key])) types.push('report');
            if (types.length > 0) addPendingChanges(user.id, types);
          }
          cacheRecord(user.id, next);
        }
        return next;
      });
      if (mark) markPending();
    },
    [user?.id, markPending]
  );

  /* ---------------------------------------------------------------- allergies */
  const addAllergy = useCallback(
    async (payload) => {
      const created = await api.allergies.create(payload);
      commit((current) => ({ ...current, allergies: [created, ...current.allergies] }));
      toast.success(t('allergy.added'));
      return created;
    },
    [commit, toast, t]
  );

  const updateAllergy = useCallback(
    async (id, changes) => {
      await api.allergies.update(id, changes);
      commit((current) => ({
        ...current,
        allergies: current.allergies.map((item) => (item.id === id ? { ...item, ...changes } : item)),
      }));
      toast.success(t('allergy.updated'));
    },
    [commit, toast, t]
  );

  const removeAllergy = useCallback(
    async (id) => {
      await api.allergies.remove(id);
      commit((current) => ({
        ...current,
        allergies: current.allergies.filter((item) => item.id !== id),
      }));
      toast.success(t('allergy.removed'));
    },
    [commit, toast, t]
  );

  /* -------------------------------------------------------------- medications */
  const addMedication = useCallback(
    async ({ medicine, dosage, frequency, times, source = 'patient' }) => {
      const created = await api.medications.add({
        medicineId: medicine.id,
        name: medicine.name,
        brand: medicine.brand,
        strength: medicine.strength,
        form: medicine.form,
        dosage,
        frequency,
        times,
        startedOn: new Date().toISOString().slice(0, 10),
        prescribedBy: source === 'patient' ? 'Patient' : 'Professional',
        source,
      });
      commit((current) => ({ ...current, medications: [...current.medications, created] }));
      toast.success(t('medicine.addedToMeds'));
      return created;
    },
    [commit, toast, t]
  );

  const removeMedication = useCallback(
    async (id) => {
      await api.medications.remove(id);
      commit((current) => ({
        ...current,
        medications: current.medications.filter((item) => item.id !== id),
      }));
      toast.success(t('common.removed'));
    },
    [commit, toast, t]
  );

  /* ----------------------------------------------------------------- reminders */
  const addReminder = useCallback(
    async (payload) => {
      const reminder = {
        ...payload,
        id: `rem-${Date.now()}`,
        status: 'active',
        createdBy: 'patient',
        confirmedBy: null,
      };
      commit((current) => ({ ...current, reminders: [reminder, ...current.reminders] }));
      toast.success(t('reminders.saved'));
      return reminder;
    },
    [commit, toast, t]
  );

  const updateReminder = useCallback(
    (id, changes) => {
      commit((current) => ({
        ...current,
        reminders: current.reminders.map((item) => (item.id === id ? { ...item, ...changes } : item)),
      }));
      toast.success(t('common.saved'));
    },
    [commit, toast, t]
  );

  const removeReminder = useCallback(
    (id) => {
      commit((current) => ({
        ...current,
        reminders: current.reminders.filter((item) => item.id !== id),
      }));
      toast.success(t('reminders.removed'));
    },
    [commit, toast, t]
  );

  /* ------------------------------------------------------------- notifications */
  const markNotificationRead = useCallback(
    async (id) => {
      try {
        await api.notifications.markRead(id);
      } catch {
        toast.error(t('common.errorGeneric'));
        return;
      }
      commit(
        (current) => ({
          ...current,
          notifications: current.notifications.map((item) =>
            item.id === id ? { ...item, read: true } : item
          ),
          alerts: current.alerts.map((alert) =>
            alert.id === id ? { ...alert, resolved: true } : alert
          ),
        }),
        { mark: false }
      );
    },
    [commit, toast, t]
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await api.notifications.markAllRead();
    } catch {
      toast.error(t('common.errorGeneric'));
      return;
    }
    commit(
      (current) => ({
        ...current,
        notifications: current.notifications.map((item) => ({ ...item, read: true })),
        alerts: current.alerts.map((alert) => ({ ...alert, resolved: true })),
      }),
      { mark: false }
    );
    toast.success(t('notifications.allRead'));
  }, [commit, toast, t]);

  /* -------------------------------------------------------------- check history */
  const logAllergyCheck = useCallback(
    ({ medicineId, medicineName, category, summary }) => {
      commit(
        (current) => ({
          ...current,
          allergyChecks: [
            {
              id: `ac-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              medicineId,
              medicineName,
              category,
              summary,
            },
            ...current.allergyChecks,
          ],
        }),
        { mark: false }
      );
    },
    [commit]
  );

  const logInteractionCheck = useCallback(
    ({ medicineNames, overall, findingCount, summary }) => {
      commit(
        (current) => ({
          ...current,
          interactionChecks: [
            {
              id: `ic-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              medicineNames,
              overall,
              findingCount,
              summary,
            },
            ...current.interactionChecks,
          ],
        }),
        { mark: false }
      );
    },
    [commit]
  );

  const logDuplicationCheck = useCallback(
    ({ first, second, category, shared }) => {
      commit(
        (current) => ({
          ...current,
          duplicationChecks: [
            {
              id: `dc-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              first,
              second,
              category,
              shared,
            },
            ...current.duplicationChecks,
          ],
        }),
        { mark: false }
      );
    },
    [commit]
  );

  const addScreeningResult = useCallback(
    (result) => {
      const entry = {
        id: `scr-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        symptoms: result.reportedSymptoms,
        duration: result.duration,
        severity: result.severity,
        result: result.level,
        areas: result.areas,
        nextStep: result.nextStep,
        professionalAssessmentAdvised: result.professionalAssessmentAdvised,
      };
      commit((current) => ({ ...current, screeningHistory: [entry, ...current.screeningHistory] }));
      return entry;
    },
    [commit]
  );

  /** Re-read the record from the service so server-created alerts appear. */
  const refreshRecord = useCallback(async () => {
    // Demo mode has no service to ask; its record is the cached one.
    if (USE_MOCK || !user?.id) return null;
    const remote = await api.records.getMine();
    setRecord((current) => {
      const next = preservePendingReminders(remote, current, pending > 0);
      cacheRecord(user.id, next);
      return next;
    });
    return remote;
  }, [user?.id, pending]);

  /* -------------------------------------------------------------------- reviews */
  const requestReview = useCallback(
    async (payload) => {
      const created = await api.reviews.create(payload);
      commit((current) => ({ ...current, reviews: [created, ...current.reviews] }));
      toast.success(t('reviews.requestSent'));
      return created;
    },
    [commit, toast, t]
  );

  /* ---------------------------------------------------------- profile & consent */
  const updateProfile = useCallback(
    async (patch) => {
      await api.profile.update(patch);
      commit((current) => ({ ...current, patient: { ...current.patient, ...patch } }));
      toast.success(t('profile.savedProfile'));
    },
    [commit, toast, t]
  );

  const updatePreferences = useCallback(
    async (patch) => {
      try {
        await api.notifications.preferences(patch);
      } catch {
        toast.error(t('common.errorGeneric'));
        return;
      }
      commit(
        (current) => ({
          ...current,
          preferences: { ...current.preferences, ...patch },
        }),
        { mark: false }
      );
      toast.success(t('settings.saved'));
    },
    [commit, toast, t]
  );

  const setConsent = useCallback(
    async (id, status) => {
      await api.profile.updateConsent(id, status);
      commit(
        (current) => ({
          ...current,
          consents: current.consents.map((item) =>
            item.id === id
              ? { ...item, status, updatedOn: new Date().toISOString().slice(0, 10) }
              : item
          ),
        }),
        { mark: false }
      );
      toast.success(t('common.saved'));
    },
    [commit, toast, t]
  );

  const requestDeletion = useCallback(async () => {
    await api.profile.requestDeletion('Patient initiated request from settings');
    toast.success(t('settings.deleteRequestSubmitted'));
  }, [toast, t]);

  /* ------------------------------------------------------------------ offline */
  const saveOfflineRecord = useCallback(
    (type, title, payload) => {
      if (!user?.id) return null;
      const list = saveDownload({
        id: `off-${type}`,
        userId: user.id,
        type,
        title,
        savedAt: new Date().toISOString(),
        payload,
        sizeBytes: new Blob([JSON.stringify(payload)]).size,
      });
      setDownloads(list);
      return list;
    },
    [user?.id]
  );

  const removeOfflineRecord = useCallback(
    (type) => {
      if (!user?.id) return;
      setDownloads(removeDownload(user.id, type));
    },
    [user?.id]
  );

  const clearAllDownloads = useCallback(() => {
    if (!user?.id) return;
    setDownloads(clearDownloads(user.id));
    toast.success(t('offline.cleared'));
  }, [user?.id, toast, t]);

  const syncNow = useCallback(async () => {
    const meta = user?.id ? getSyncMeta(user.id) : {};
    const versions = { ...(meta.versions || {}) };
    const queuedTypes = user?.id ? loadPendingChanges(user.id) : [];
    const types =
      queuedTypes.length > 0
        ? queuedTypes
        : (meta.pending || pending) > 0
          ? ALL_SYNC_TYPES
          : [];
    const records = buildSyncRecords(record, user?.id, types, versions);
    const result = await api.sync.sync(records);
    const results = result.results || [];
    const conflicts =
      result.conflicts?.length > 0
        ? result.conflicts
        : results.filter((item) => item.status === 'conflict');

    const acceptedVersions = { ...versions };
    results.forEach((item) => {
      if (item.status !== 'conflict' && item.serverVersion) {
        acceptedVersions[item.recordType] = item.serverVersion;
      }
    });

    const rejected = records.filter(
      (item) =>
        !results.some(
          (accepted) =>
            accepted.recordType === item.recordType &&
            accepted.recordId === item.recordId &&
            accepted.status !== 'conflict'
        )
    );

    if (conflicts.length > 0 || rejected.length > 0) {
      // Some records were not accepted, so keep the local queue and pending
      // count. Server versions for accepted records are retained so a retry
      // does not manufacture a conflict for those records.
      if (user?.id) setSyncMeta(user.id, { ...meta, versions: acceptedVersions });
      const error = new Error(t('offline.syncConflict'));
      error.code = conflicts.length > 0 ? 'sync_conflict' : 'sync_incomplete';
      error.conflicts = conflicts;
      throw error;
    }

    setLastSync(result.syncedAt);
    setPending(0);
    if (user?.id) {
      clearPendingChanges(user.id);
      setSyncMeta(user.id, {
        ...meta,
        lastSync: result.syncedAt,
        pending: 0,
        source: 'sync',
        versions: acceptedVersions,
      });
    }
    toast.success(t('offline.syncSuccess'));
    return result;
  }, [user?.id, toast, t, record, pending]);

  const value = useMemo(
    () => ({
      record,
      loading,
      error,
      pending,
      lastSync,
      downloads,
      unreadCount: record?.notifications?.filter((item) => !item.read).length || 0,
      activeMedications: record?.medications?.filter((item) => item.active) || [],
      openAlerts: record?.alerts?.filter((item) => !item.resolved) || [],
      addAllergy,
      updateAllergy,
      removeAllergy,
      addMedication,
      removeMedication,
      addReminder,
      updateReminder,
      removeReminder,
      markNotificationRead,
      markAllNotificationsRead,
      logAllergyCheck,
      logInteractionCheck,
      logDuplicationCheck,
      addScreeningResult,
      refreshRecord,
      requestReview,
      updateProfile,
      updatePreferences,
      setConsent,
      requestDeletion,
      saveOfflineRecord,
      removeOfflineRecord,
      clearAllDownloads,
      syncNow,
    }),
    [
      record,
      loading,
      error,
      pending,
      lastSync,
      downloads,
      addAllergy,
      updateAllergy,
      removeAllergy,
      addMedication,
      removeMedication,
      addReminder,
      updateReminder,
      removeReminder,
      markNotificationRead,
      markAllNotificationsRead,
      logAllergyCheck,
      logInteractionCheck,
      logDuplicationCheck,
      addScreeningResult,
      refreshRecord,
      requestReview,
      updateProfile,
      updatePreferences,
      setConsent,
      requestDeletion,
      saveOfflineRecord,
      removeOfflineRecord,
      clearAllDownloads,
      syncNow,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}

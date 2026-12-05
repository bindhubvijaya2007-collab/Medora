/* ---------------------------------------------------------------------------
 * MEDORA CENTRAL API SERVICE
 * ---------------------------------------------------------------------------
 * Every screen talks to the backend through this module.
 *
 *  - VITE_API_BASE_URL + VITE_USE_MOCK_API=false -> real fetch() calls
 *  - otherwise                                  -> DEMO layer (mockData.js)
 *
 * Demo results are labelled in the UI and must never be represented as live
 * medical evidence or real pharmacy stock. No function here diagnoses or
 * prescribes; results are decision support only.
 */
import {
  ADMIN_ACTIVITY,
  ADMIN_USERS,
  CONSENT_SUMMARY,
  DATA_SOURCES,
  DEMO_PASSWORD,
  INGESTION_RUNS,
  INTERACTIONS,
  MEDICINES,
  PHARMACIES,
  PROFESSIONALS,
  PROFESSIONAL_REVIEWS,
  SYSTEM_ERRORS,
  AUDIT_LOGS,
  createPatientRecord,
  demoAccounts,
  findMedicine,
} from './mockData';
import {
  checkAllergyAgainstMedicine,
  checkMedicineCombination,
  detectDuplication,
  searchMedicines,
} from '../utils/medicine';
import { coverageByLanguage } from '../i18n';
import { loadSession, readJson, writeJson } from './storage';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const MOCK_FLAG = String(import.meta.env.VITE_USE_MOCK_API ?? 'true').toLowerCase() !== 'false';

export const USE_MOCK = MOCK_FLAG || !BASE_URL;
export const API_MODE = USE_MOCK ? 'demo' : 'api';

export class ApiError extends Error {
  constructor(message, { status = 400, code = 'request_failed', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const wait = (ms = 420) => new Promise((resolve) => setTimeout(resolve, ms));

const clone = (value) => {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
};

/** Real transport used once VITE_API_BASE_URL is configured. */
async function request(path, { method = 'GET', body, signal, query } = {}) {
  const session = loadSession();
  let urlString = `${BASE_URL}${path}`;
  if (query) {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.set(key, value);
    });
    const qs = params.toString();
    if (qs) urlString += `?${qs}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  if (signal) signal.addEventListener('abort', () => controller.abort());

  try {
    const response = await fetch(urlString, {
      method,
      headers: {
        Accept: 'application/json',
        // Drives the backend's five-language responses; clinical text stays
        // authoritative English with an explicit translation notice.
        'Accept-Language':
          (typeof document !== 'undefined' && document.documentElement.lang) || 'en',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const payload = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
      throw new ApiError(payload?.message || 'The request could not be completed.', {
        status: response.status,
        code: payload?.code || 'request_failed',
        details: payload?.details || null,
      });
    }
    return payload?.data ?? payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === 'AbortError') {
      throw new ApiError('The request took too long.', { code: 'timeout', status: 408 });
    }
    throw new ApiError('Could not reach the service. Check your connection and try again.', {
      code: 'network',
      status: 0,
    });
  } finally {
    clearTimeout(timeout);
  }
}

/* --------------------------------------------------------------------- auth */
const REGISTERED_KEY = 'medora.demo.users';

const loadRegistered = () => readJson(REGISTERED_KEY, []);

const toPublicUser = (account) => {
  const professional = PROFESSIONALS.find((item) => item.id === account.professionalId) || null;
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    username: account.username,
    role: account.role,
    verified: Boolean(account.verified),
    emailVerified: account.emailVerified !== false,
    language: account.language || 'en',
    subtitle: account.subtitle || '',
    professional,
  };
};

const findAccount = (identifier) => {
  const needle = identifier.trim().toLowerCase();
  const registered = loadRegistered();
  const all = [
    ...demoAccounts.map((account) => ({
      ...account,
      password: DEMO_PASSWORD,
      professionalId:
        account.role === 'doctor' && account.id === 'user-meera'
          ? 'pro-meera'
          : account.role === 'pharmacist'
            ? 'pro-rahul'
            : null,
    })),
    ...registered,
  ];
  return all.find(
    (account) =>
      account.email.toLowerCase() === needle || account.username?.toLowerCase() === needle
  );
};

export const authApi = {
  async login({ identifier, password }) {
    if (!USE_MOCK) return request('/auth/login', { method: 'POST', body: { identifier, password } });
    await wait(520);
    const account = findAccount(identifier || '');
    if (!account || account.password !== password) {
      throw new ApiError('The email or password is incorrect.', {
        status: 401,
        code: 'invalid_credentials',
      });
    }
    return { token: `demo.${account.id}.${Date.now()}`, user: toPublicUser(account) };
  },

  async register(payload) {
    if (!USE_MOCK) return request('/auth/register', { method: 'POST', body: payload });
    await wait(560);
    if (findAccount(payload.email || '')) {
      throw new ApiError('An account with this email already exists.', {
        status: 409,
        code: 'account_exists',
      });
    }
    const role = ['patient', 'doctor', 'pharmacist'].includes(payload.role) ? payload.role : 'patient';
    const account = {
      id: `user-${Date.now()}`,
      name: payload.fullName,
      email: payload.email.trim().toLowerCase(),
      username: payload.email.split('@')[0],
      password: payload.password,
      role,
      // Professional accounts can never self-verify; an administrator must approve.
      verified: role === 'patient',
      emailVerified: false,
      language: payload.language || 'en',
      mobile: payload.mobile || '',
      subtitle: role === 'patient' ? 'Patient' : 'Verification pending',
    };
    writeJson(REGISTERED_KEY, [...loadRegistered(), account]);
    return {
      user: toPublicUser(account),
      verificationRequired: true,
      message:
        'Account created. Email verification is simulated in this Phase 1 prototype; no message is sent.',
    };
  },

  async logout() {
    if (!USE_MOCK) return request('/auth/logout', { method: 'POST' });
    await wait(120);
    return { ok: true };
  },

  async me() {
    if (!USE_MOCK) return request('/auth/me');
    const session = loadSession();
    if (!session?.user) throw new ApiError('Your session has expired.', { status: 401 });
    return session.user;
  },

  async requestPasswordReset(email) {
    if (!USE_MOCK) return request('/auth/password/forgot', { method: 'POST', body: { email } });
    await wait(500);
    return {
      sent: true,
      message:
        'If an account exists for that address, password reset instructions have been sent. This demo does not send real email.',
    };
  },

  async resetPassword({ token, password }) {
    if (!USE_MOCK) return request('/auth/password/reset', { method: 'POST', body: { token, password } });
    await wait(500);
    if (!token) throw new ApiError('The reset link is invalid or has expired.', { status: 400 });
    return { ok: true };
  },

  async verifyEmail({ code }) {
    if (!USE_MOCK) return request('/auth/email/verify', { method: 'POST', body: { code } });
    await wait(420);
    return { verified: true, message: 'Email verified.' };
  },

  async resendVerification(email) {
    if (!USE_MOCK) {
      return request('/auth/email/resend', { method: 'POST', body: { email } });
    }
    await wait(420);
    return {
      sent: true,
      verificationToken: null,
      message: 'Verification instructions generated. This demo does not send email.',
    };
  },

  async changePassword({ currentPassword, newPassword }) {
    if (!USE_MOCK) {
      return request('/auth/password/change', { method: 'POST', body: { currentPassword, newPassword } });
    }
    await wait(480);
    if (!currentPassword || currentPassword.length < 6) {
      throw new ApiError('The current password is incorrect.', { status: 400 });
    }
    if (!newPassword || newPassword.length < 8) {
      throw new ApiError('The new password is too short.', { status: 400 });
    }
    return { ok: true };
  },
};

/* ------------------------------------------------------------ profile / consent */
export const profileApi = {
  async get() {
    if (!USE_MOCK) return request('/profile');
    await wait(260);
    const record = createPatientRecord();
    return { ...record.patient, preferences: record.preferences, consents: record.consents };
  },

  async update(payload) {
    if (!USE_MOCK) return request('/profile', { method: 'PATCH', body: payload });
    await wait(360);
    return clone(payload);
  },

  async requestDeletion(reason) {
    if (!USE_MOCK) return request('/profile/deletion-request', { method: 'POST', body: { reason } });
    await wait(420);
    return { requestId: `del-${Date.now()}`, status: 'submitted', submittedAt: new Date().toISOString() };
  },

  async exportAll() {
    if (!USE_MOCK) return request('/profile/export');
    await wait(300);
    return createPatientRecord();
  },

  async getConsents() {
    if (!USE_MOCK) return request('/profile/consents');
    await wait(200);
    return createPatientRecord().consents;
  },

  async updateConsent(id, status) {
    if (!USE_MOCK) return request(`/profile/consents/${id}`, { method: 'PATCH', body: { status } });
    await wait(280);
    return { id, status, updatedOn: new Date().toISOString().slice(0, 10) };
  },
};

/* ----------------------------------------------------------------- allergies */
export const allergyApi = {
  async list() {
    if (!USE_MOCK) return request('/allergies');
    await wait(260);
    return createPatientRecord().allergies;
  },

  async create(allergy) {
    if (!USE_MOCK) return request('/allergies', { method: 'POST', body: allergy });
    await wait(320);
    return { ...clone(allergy), id: `alg-${Date.now()}` };
  },

  async update(id, changes) {
    if (!USE_MOCK) return request(`/allergies/${id}`, { method: 'PATCH', body: changes });
    await wait(300);
    return { ...clone(changes), id };
  },

  async remove(id) {
    if (!USE_MOCK) return request(`/allergies/${id}`, { method: 'DELETE' });
    await wait(260);
    return { id, removed: true };
  },

  async uploadDocument({ allergyId, filename, size }) {
    if (!USE_MOCK) {
      // Real uploads use multipart/form-data; this placeholder signals the shape.
      return request(`/allergies/${allergyId}/documents`, {
        method: 'POST',
        body: { filename, size },
      });
    }
    await wait(300);
    return {
      id: `doc-${Date.now()}`,
      name: filename,
      size,
      uploadedOn: new Date().toISOString().slice(0, 10),
      storedLocally: true,
    };
  },
};

/* ------------------------------------------------------------------ medicines */
export const medicineApi = {
  async search(query) {
    if (!USE_MOCK) return request('/medicines/search', { query: { q: query } });
    await wait(320);
    return clone(searchMedicines(MEDICINES, query));
  },

  async list(limit = 100) {
    if (!USE_MOCK) {
      const payload = await request('/medicines', { query: { limit } });
      return payload?.items || [];
    }
    await wait(260);
    return clone(MEDICINES);
  },

  async getById(id) {
    if (!USE_MOCK) return request(`/medicines/${id}`);
    await wait(240);
    return clone(findMedicine(id));
  },

  async ingredients(id) {
    if (!USE_MOCK) return request(`/medicines/${id}/ingredients`);
    await wait(220);
    const medicine = findMedicine(id);
    if (!medicine) return null;
    return {
      medicineId: id,
      active: medicine.activeIngredients,
      inactive: medicine.inactiveIngredients,
      incomplete: Boolean(medicine.incompleteData) || medicine.inactiveIngredients.length === 0,
      source: medicine.source,
      updatedAt: medicine.updatedAt,
    };
  },

  async checkAllergy(id, allergies = []) {
    if (!USE_MOCK) {
      return request(`/medicines/${id}/allergy-check`, { method: 'POST', body: { allergies } });
    }
    await wait(420);
    const medicine = findMedicine(id);
    if (!medicine) throw new ApiError('Medicine not found in the demo catalogue.', { status: 404 });
    return { medicine: clone(medicine), result: checkAllergyAgainstMedicine(medicine, allergies, translateForService) };
  },
};

/** Service-level English labels; the interface translates its own headings. */
const translateForService = (key) => {
  const labels = {
    'medicine.resultKnownConflict': 'Known allergy conflict',
    'medicine.resultKnownConflictBody':
      'A recorded allergy matches an ingredient in this product. Do not take it before speaking to a doctor or pharmacist.',
    'medicine.resultPotentialReview': 'Potentially relevant — professional review required',
    'medicine.resultPotentialBody':
      'A possible clinically recognised relationship was found. This needs assessment by a qualified professional.',
    'medicine.resultNoMatch': 'No recorded allergy match found',
    'medicine.resultNoMatchBody':
      'No match with your recorded allergies was found. This does not guarantee the medicine is safe for you.',
    'medicine.resultInsufficient': 'Insufficient information',
    'medicine.resultInsufficientBody':
      'The ingredients needed to check this product are incomplete in the available data.',
  };
  return labels[key] || key;
};

/* --------------------------------------------------------------- medication */
export const medicationApi = {
  async list() {
    if (!USE_MOCK) return request('/medications');
    await wait(260);
    const record = createPatientRecord();
    return { current: record.medications, previous: record.previousMedications };
  },

  async add(medication) {
    if (!USE_MOCK) return request('/medications', { method: 'POST', body: medication });
    await wait(320);
    return { ...clone(medication), id: `m-${Date.now()}`, active: true };
  },

  async remove(id) {
    if (!USE_MOCK) return request(`/medications/${id}`, { method: 'DELETE' });
    await wait(260);
    return { id, removed: true };
  },
};

/* -------------------------------------------------------------- interactions */
export const interactionApi = {
  async check(medicineIds = []) {
    if (!USE_MOCK) {
      return request('/interactions/check', { method: 'POST', body: { medicineIds } });
    }
    await wait(520);
    const medicines = medicineIds.map(findMedicine).filter(Boolean);
    const evaluation = checkMedicineCombination(medicines, INTERACTIONS);
    return {
      checkedAt: new Date().toISOString(),
      medicines: clone(medicines),
      overall: evaluation.overall,
      pairs: evaluation.pairs.map((pair) => ({
        first: { id: pair.first.id, name: pair.first.name, brand: pair.first.brand },
        second: { id: pair.second.id, name: pair.second.name, brand: pair.second.brand },
        findings: clone(pair.interactions),
      })),
      findings: clone(evaluation.found),
      incompleteProducts: evaluation.withoutEvidence.map((pair) => ({
        first: pair.first.brand,
        second: pair.second.brand,
      })),
      source: 'Demo interaction evidence set (illustrative — not a clinical database)',
      requiresProfessionalReview: evaluation.overall !== 'none',
      disclaimer:
        'This automated check cannot assess your full clinical situation. Never change a prescribed medicine based only on this result.',
    };
  },
};

/* -------------------------------------------------------------- duplication */
export const duplicationApi = {
  async check(firstId, secondId) {
    if (!USE_MOCK) {
      return request('/duplication/check', { method: 'POST', body: { firstId, secondId } });
    }
    await wait(480);
    const first = findMedicine(firstId);
    const second = findMedicine(secondId);
    if (!first || !second) {
      throw new ApiError('Product information is unavailable for this comparison.', { status: 404 });
    }
    const result = detectDuplication(first, second);
    return {
      checkedAt: new Date().toISOString(),
      first: clone(first),
      second: clone(second),
      category: result.category,
      shared: result.shared,
      strengthsDiffer: Boolean(result.strengthsDiffer),
      source: 'Demo product catalogue (illustrative)',
      requiresProfessionalReview: result.category !== 'none',
    };
  },
};

/* ---------------------------------------------------------------- screening */
const RED_FLAGS = [
  'chest pain',
  'crushing chest',
  'difficulty breathing',
  'shortness of breath',
  'cannot breathe',
  'severe bleeding',
  'uncontrolled bleeding',
  'unconscious',
  'fainted',
  'fainting',
  'sudden weakness',
  'face drooping',
  'slurred speech',
  'seizure',
  'confusion',
  'stiff neck',
  'suicidal',
];

const AREA_RULES = [
  { key: 'respiratory', terms: ['cough', 'breath', 'sore throat', 'wheez', 'phlegm', 'chest'], concern: 'Respiratory symptoms' },
  { key: 'neurological', terms: ['headache', 'dizzy', 'dizziness', 'weakness', 'numb', 'vision', 'confusion', 'migraine'], concern: 'Neurological symptoms' },
  { key: 'gastrointestinal', terms: ['vomit', 'nausea', 'diarr', 'stomach', 'abdominal', 'constipation'], concern: 'Gastrointestinal symptoms' },
  { key: 'dermatological', terms: ['rash', 'itch', 'hives', 'skin', 'swelling'], concern: 'Skin or allergic symptoms' },
  { key: 'musculoskeletal', terms: ['joint', 'back pain', 'muscle', 'sprain'], concern: 'Musculoskeletal symptoms' },
  { key: 'general', terms: ['fever', 'fatigue', 'tired', 'weight loss', 'chills'], concern: 'General symptoms' },
];

function screenSymptoms({ symptoms = '', duration = '', unit = 'days', severity = 'moderate', history = '', other = '' }) {
  const list = String(symptoms)
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const text = `${symptoms} ${other} ${history}`.toLowerCase();

  const urgentFlags = RED_FLAGS.filter((flag) => text.includes(flag));
  const areas = AREA_RULES.filter((rule) => rule.terms.some((term) => text.includes(term))).map(
    (rule) => rule.concern
  );

  const numericDuration = Number(duration) || 0;
  const durationDays = unit === 'weeks' ? numericDuration * 7 : unit === 'hours' ? numericDuration / 24 : numericDuration;
  const persistent = durationDays >= 7;
  const feverPersistent = text.includes('fever') && durationDays >= 3;

  let level = 'low';
  if (urgentFlags.length > 0) level = 'urgent';
  else if (severity === 'severe' || feverPersistent) level = 'high';
  else if (severity === 'moderate' || persistent || list.length >= 3) level = 'moderate';

  const warningSigns = [
    'New or worsening shortness of breath',
    'Chest pain or pressure',
    'Fainting, confusion or difficulty waking',
    'Severe or uncontrolled bleeding',
    'A high fever that does not settle, especially with a stiff neck or rash',
  ];

  if (areas.includes('Respiratory symptoms')) warningSigns.push('Breathing that becomes rapid or laboured');
  if (areas.includes('Gastrointestinal symptoms')) warningSigns.push('Inability to keep fluids down, or signs of dehydration');
  if (areas.includes('Neurological symptoms')) warningSigns.push('Sudden weakness on one side, facial droop or slurred speech');

  const nextStep =
    level === 'urgent'
      ? 'Seek emergency care now. Do not wait for an online review.'
      : level === 'high'
        ? 'Arrange a medical assessment today. If symptoms worsen, seek emergency care.'
        : level === 'moderate'
          ? 'Book an appointment with a doctor or visit a clinic if symptoms persist beyond 48 hours.'
          : 'Monitor your symptoms. If they persist, worsen, or new warning signs appear, seek medical advice.';

  return {
    generatedAt: new Date().toISOString(),
    reportedSymptoms: list,
    duration: `${duration || '—'} ${unit}`,
    durationDays,
    severity,
    history: history || null,
    areas: areas.length > 0 ? areas : ['No specific area identified from the entered text'],
    level,
    urgentFlags,
    warningSigns,
    uncertainty:
      'This screening uses only the text you entered. It does not examine you, does not read laboratory results, and cannot rule out serious conditions that share these symptoms.',
    nextStep,
    professionalAssessmentAdvised: level !== 'low',
    emergency: level === 'urgent',
    disclaimer:
      'This screening is not a disease diagnosis. It cannot confirm or rule out any condition and must not replace clinical evaluation. MEDORA does not recommend prescription treatment.',
  };
}

export const screeningApi = {
  async run(payload) {
    if (!USE_MOCK) return request('/screening', { method: 'POST', body: payload });
    await wait(620);
    return screenSymptoms(payload);
  },

  async history() {
    if (!USE_MOCK) return request('/screening');
    await wait(220);
    return createPatientRecord().screeningHistory;
  },
};

/* ------------------------------------------------------------------ reports */
const withinRange = (date, from, to) => {
  if (!date) return true;
  const value = new Date(date).getTime();
  if (Number.isNaN(value)) return true;
  if (from && value < new Date(from).getTime()) return false;
  if (to && value > new Date(`${to}T23:59:59`).getTime()) return false;
  return true;
};

export const reportsApi = {
  async generate({ record, from, to } = {}) {
    if (!USE_MOCK) {
      return request('/reports', {
        method: 'POST',
        body: { from: from || null, to: to || null },
      });
    }
    await wait(640);
    const source = record || createPatientRecord();
    return {
      generatedAt: new Date().toISOString(),
      period: { from: from || null, to: to || null },
      patient: source.patient,
      allergies: source.allergies.filter((item) => withinRange(item.dateOfReaction, from, to)),
      reactions: source.allergies.filter((item) => item.reaction),
      medications: source.medications,
      previousMedications: source.previousMedications.filter((item) =>
        withinRange(item.endedOn || item.startedOn, from, to)
      ),
      conditions: source.conditions,
      measurements: source.measurements.filter((item) => withinRange(item.measuredOn, from, to)),
      documents: source.documents.filter((item) => withinRange(item.uploadedOn, from, to)),
      screeningHistory: source.screeningHistory.filter((item) => withinRange(item.date, from, to)),
      allergyChecks: source.allergyChecks.filter((item) => withinRange(item.date, from, to)),
      interactionChecks: source.interactionChecks.filter((item) => withinRange(item.date, from, to)),
      duplicationChecks: source.duplicationChecks.filter((item) => withinRange(item.date, from, to)),
      reviews: source.reviews.filter((item) => withinRange(item.requestedOn, from, to)),
      alerts: source.alerts.filter((item) => !item.resolved),
      counts: {
        allergies: source.allergies.length,
        medications: source.medications.length,
        documents: source.documents.length,
        reviews: source.reviews.length,
      },
    };
  },

  async downloadPdf(reportId) {
    if (USE_MOCK) return null;
    const session = loadSession();
    const response = await fetch(`${BASE_URL}/reports/${reportId}/pdf`, {
      headers: {
        Accept: 'application/pdf',
        'Accept-Language':
          (typeof document !== 'undefined' && document.documentElement.lang) || 'en',
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      },
    });
    if (!response.ok) {
      throw new ApiError('The PDF could not be downloaded.', { status: response.status });
    }
    return response.blob();
  },

  async share({ reportId, professionalId, consent, note }) {
    if (!USE_MOCK) {
      return request(`/reports/${reportId}/share`, {
        method: 'POST',
        body: { professionalId, consent, note },
      });
    }
    await wait(520);
    if (!consent) {
      throw new ApiError('Explicit consent is required before sharing.', { status: 400, code: 'consent_required' });
    }
    const professional = PROFESSIONALS.find((item) => item.id === professionalId);
    if (!professional) throw new ApiError('Select a verified professional.', { status: 400 });
    return {
      shared: true,
      with: professional.name,
      sharedAt: new Date().toISOString(),
      message: 'Report shared with the selected professional.',
    };
  },
};

/* ------------------------------------------------------------------ pharmacy */
const availabilityFor = (pharmacy, medicineId) => {
  if (!medicineId) return { status: 'unknown', updatedAt: null };
  const entry = pharmacy.inventory[medicineId];
  if (entry) return entry;
  if (pharmacy.integration === 'none') return { status: 'no_integration', updatedAt: null };
  return { status: 'unknown', updatedAt: null };
};

export const pharmacyApi = {
  async search({ query = '', medicineId = '', ingredient = '' } = {}) {
    if (!USE_MOCK) {
      const payload = await request('/pharmacies/search', {
        query: { q: query, medicineId, ingredient },
      });
      // The API returns availability fields on each pharmacy; the UI expects a
      // nested `availability` object, so normalise it here.
      return {
        ...payload,
        pharmacies: (payload?.pharmacies || []).map((pharmacy) => ({
          ...pharmacy,
          availability:
            pharmacy.availability ||
            {
              status: pharmacy.status || 'unknown',
              statusLabel: pharmacy.statusLabel,
              updatedAt: pharmacy.updatedAt,
              stale: Boolean(pharmacy.stale),
              verified: Boolean(pharmacy.verified),
              source: pharmacy.source,
              note: pharmacy.note,
            },
        })),
      };
    }
    await wait(480);
    const medicine = medicineId ? findMedicine(medicineId) : null;
    const needle = (query || ingredient || '').toLowerCase();

    const results = PHARMACIES.filter((pharmacy) => {
      if (!needle) return true;
      return `${pharmacy.name} ${pharmacy.address}`.toLowerCase().includes(needle);
    })
      .map((pharmacy) => ({
        ...clone(pharmacy),
        availability: availabilityFor(pharmacy, medicineId),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return {
      medicine: medicine ? clone(medicine) : null,
      pharmacies: results,
      source: 'Demo pharmacy directory (illustrative availability, not live stock)',
      searchedAt: new Date().toISOString(),
      regulatory: {
        body: 'Central Drugs Standard Control Organisation (CDSCO)',
        importNote:
          'Importing medicines may require authorisation and a prescription. Check official requirements before acting.',
      },
    };
  },

  async availability(medicineId) {
    if (!USE_MOCK) {
      const rows = await request('/pharmacies/availability', { query: { medicineId } });
      return (rows || []).map((row) => ({
        ...row,
        availability: row.availability || {
          status: row.status || 'unknown',
          statusLabel: row.statusLabel,
          updatedAt: row.updatedAt,
          stale: Boolean(row.stale),
          verified: Boolean(row.verified),
          source: row.source,
          note: row.note,
        },
      }));
    }
    await wait(360);
    return PHARMACIES.map((pharmacy) => ({
      pharmacyId: pharmacy.id,
      name: pharmacy.name,
      ...availabilityFor(pharmacy, medicineId),
    }));
  },
};

/* ------------------------------------------------------------ professionals */
export const professionalApi = {
  async list() {
    if (!USE_MOCK) return request('/professionals');
    await wait(220);
    return clone(PROFESSIONALS.filter((professional) => professional.verified));
  },

  async patients() {
    if (!USE_MOCK) return request('/professional/patients');
    await wait(320);
    return clone(PROFESSIONAL_PATIENTS);
  },

  async patient(patientId) {
    if (!USE_MOCK) return request(`/records/${patientId}`);
    await wait(320);
    if (patientId !== 'user-ananya') {
      throw new ApiError('This patient record is not shared with your account.', { status: 403 });
    }
    return createPatientRecord();
  },

  async overview() {
    if (!USE_MOCK) return request('/professional/overview');
    await wait(260);
    return {
      patients: PROFESSIONAL_PATIENTS.length,
      openReviews: PROFESSIONAL_PATIENTS.reduce((sum, patient) => sum + patient.openFindings, 0),
    };
  },
};

/* -------------------------------------------------------------- records / sync */
export const recordsApi = {
  async getMine() {
    if (!USE_MOCK) return request('/records/me');
    await wait(360);
    return createPatientRecord();
  },

  async getPatient(patientId) {
    if (!USE_MOCK) return request(`/records/${patientId}`);
    await wait(320);
    if (patientId !== 'user-ananya') {
      throw new ApiError('This patient record is not shared with your account.', { status: 403 });
    }
    return createPatientRecord();
  },
};

export const syncApi = {
  async status() {
    if (!USE_MOCK) return request('/sync/status');
    await wait(200);
    return { lastSync: new Date().toISOString(), pending: 0, online: navigator.onLine };
  },

  async download(types = []) {
    if (!USE_MOCK) {
      return request('/sync/download', { query: { types: types.join(',') } });
    }
    await wait(320);
    return createPatientRecord();
  },

  async sync(records = []) {
    if (!USE_MOCK) return request('/sync', { method: 'POST', body: { records } });
    await wait(700);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError('Synchronisation needs an internet connection.', { code: 'network', status: 0 });
    }
    return {
      syncedAt: new Date().toISOString(),
      pending: 0,
      results: records.map((record) => ({
        recordType: record.recordType,
        recordId: record.recordId,
        status: 'created',
        serverVersion: record.clientVersion || 1,
      })),
      conflicts: [],
    };
  },
};

/* --------------------------------------------------------------- notifications */
export const notificationsApi = {
  async markRead(id) {
    if (!USE_MOCK) return request(`/notifications/${id}/read`, { method: 'POST' });
    await wait(160);
    return { id, read: true };
  },

  async markAllRead() {
    if (!USE_MOCK) return request('/notifications/read-all', { method: 'POST' });
    await wait(200);
    return { updated: createPatientRecord().notifications.length };
  },

  async preferences(payload) {
    if (!USE_MOCK) return request('/notifications/preferences', { method: 'PATCH', body: payload });
    await wait(280);
    return clone(payload);
  },
};

/* -------------------------------------------------------------------- reviews */
export const reviewsApi = {
  async create(payload) {
    if (!USE_MOCK) return request('/reviews', { method: 'POST', body: payload });
    await wait(460);
    return {
      id: `rev-${Date.now()}`,
      status: 'pending',
      requestedOn: new Date().toISOString().slice(0, 10),
      reviewer: null,
      ...clone(payload),
    };
  },

  async professionalQueue() {
    if (!USE_MOCK) return request('/reviews/queue');
    await wait(380);
    return clone(PROFESSIONAL_REVIEWS);
  },

  async submitDecision({ id, decision, notes, evidenceReviewed }) {
    if (!USE_MOCK) {
      return request(`/reviews/${id}/decision`, { method: 'POST', body: { decision, notes, evidenceReviewed } });
    }
    await wait(520);
    return {
      id,
      status: 'completed',
      professionalDecision: decision,
      notes,
      evidenceReviewed,
      completedOn: new Date().toISOString(),
    };
  },
};

/* ---------------------------------------------------------------- administration */
export const adminApi = {
  async overview() {
    if (!USE_MOCK) return request('/admin/overview');
    await wait(420);
    return {
      users: ADMIN_USERS.length,
      patients: ADMIN_USERS.filter((user) => user.role === 'patient').length,
      verifiedProfessionals: ADMIN_USERS.filter((user) => user.verified && user.role !== 'patient' && user.role !== 'admin').length,
      pendingVerifications: ADMIN_USERS.filter((user) => !user.verified).length,
      translationCoverage: coverageByLanguage(),
      lastIngest: '2026-12-04 02:11',
      uptime: '99.94%',
      openErrors: SYSTEM_ERRORS.filter((error) => error.status === 'open').length,
      environment: 'Preview',
      dataMode: API_MODE,
    };
  },

  async users() {
    if (!USE_MOCK) return request('/admin/users');
    await wait(360);
    return clone(ADMIN_USERS);
  },

  async verifyProfessional(userId, approved) {
    if (!USE_MOCK) {
      return request(`/admin/users/${userId}/verification`, { method: 'POST', body: { approved } });
    }
    await wait(420);
    return { userId, verified: Boolean(approved), reviewedAt: new Date().toISOString() };
  },

  async updateRole(userId, role) {
    if (!USE_MOCK) return request(`/admin/users/${userId}/role`, { method: 'PATCH', body: { role } });
    await wait(380);
    return { userId, role };
  },

  async sources() {
    if (!USE_MOCK) return request('/admin/sources');
    await wait(300);
    return clone(DATA_SOURCES);
  },

  async ingestion() {
    if (!USE_MOCK) return request('/admin/ingestion');
    await wait(300);
    return clone(INGESTION_RUNS);
  },

  async auditLogs() {
    if (!USE_MOCK) return request('/admin/audit-logs');
    await wait(320);
    return clone(AUDIT_LOGS);
  },

  async errors() {
    if (!USE_MOCK) return request('/admin/errors');
    await wait(280);
    return clone(SYSTEM_ERRORS);
  },

  async activity() {
    if (!USE_MOCK) return request('/admin/activity');
    await wait(280);
    return clone(ADMIN_ACTIVITY);
  },

  async consents() {
    if (!USE_MOCK) return request('/admin/consents');
    await wait(280);
    return clone(CONSENT_SUMMARY);
  },

  async translations() {
    if (!USE_MOCK) return request('/admin/translations');
    await wait(200);
    return coverageByLanguage();
  },
};

export const api = {
  auth: authApi,
  profile: profileApi,
  allergies: allergyApi,
  medicines: medicineApi,
  medications: medicationApi,
  interactions: interactionApi,
  duplication: duplicationApi,
  screening: screeningApi,
  reports: reportsApi,
  pharmacy: pharmacyApi,
  records: recordsApi,
  professionals: professionalApi,
  sync: syncApi,
  notifications: notificationsApi,
  reviews: reviewsApi,
  admin: adminApi,
};

export default api;

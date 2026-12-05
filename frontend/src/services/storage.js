const SESSION_KEY = 'medora.session';
const OFFLINE_KEY = 'medora.offline.v1';
const RECORD_PREFIX = 'medora.record.';
const PENDING_PREFIX = 'medora.pending.';

const canUseStorage = () => {
  try {
    const probe = '__medora_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
};

export const storageAvailable = canUseStorage();

export function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ session */
export function saveSession(session, remember = true) {
  const payload = JSON.stringify(session);
  try {
    if (remember) {
      window.localStorage.setItem(SESSION_KEY, payload);
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, payload);
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Session stays in memory only; auth context still works for this tab.
  }
}

export function loadSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY) || window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    return session?.user ? session : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    window.localStorage.removeItem(SESSION_KEY);
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

/* --------------------------------------------------------- local record cache */
export const cacheRecord = (userId, record) => writeJson(`${RECORD_PREFIX}${userId}`, record);
export const loadCachedRecord = (userId) => readJson(`${RECORD_PREFIX}${userId}`, null);

export const getDemoSeedVersion = (userId) => readJson(`medora.seed.${userId}`, null);
export const setDemoSeedVersion = (userId, version) => writeJson(`medora.seed.${userId}`, version);

export const cachePendingChanges = (userId, changes) => writeJson(`${PENDING_PREFIX}${userId}`, changes);
export const loadPendingChanges = (userId) => readJson(`${PENDING_PREFIX}${userId}`, []);

export function addPendingChanges(userId, changes) {
  const next = [...new Set([...loadPendingChanges(userId), ...changes])];
  cachePendingChanges(userId, next);
  return next;
}

export function clearPendingChanges(userId) {
  cachePendingChanges(userId, []);
}

/* --------------------------------------------------------- offline downloads */
/**
 * Downloads are stored per user in localStorage with a savedAt timestamp.
 * They are never put in a Service Worker cache under a public URL, and the UI
 * warns the user that this browser profile holds sensitive health information.
 */
export function listDownloads(userId) {
  const all = readJson(OFFLINE_KEY, []);
  return all
    .filter((item) => item.userId === userId)
    .sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
}

export function saveDownload(download) {
  const all = readJson(OFFLINE_KEY, []);
  const next = [
    download,
    ...all.filter((item) => !(item.userId === download.userId && item.type === download.type)),
  ];
  writeJson(OFFLINE_KEY, next);
  return listDownloads(download.userId);
}

export function removeDownload(userId, type) {
  const all = readJson(OFFLINE_KEY, []);
  writeJson(
    OFFLINE_KEY,
    all.filter((item) => !(item.userId === userId && item.type === type))
  );
  return listDownloads(userId);
}

export function clearDownloads(userId) {
  const all = readJson(OFFLINE_KEY, []);
  writeJson(
    OFFLINE_KEY,
    all.filter((item) => item.userId !== userId)
  );
  return [];
}

export function getSyncMeta(userId) {
  return readJson(`medora.sync.${userId}`, {
    lastSync: null,
    pending: 0,
    source: null,
    versions: {},
  });
}

export function setSyncMeta(userId, meta) {
  writeJson(`medora.sync.${userId}`, meta);
  return meta;
}

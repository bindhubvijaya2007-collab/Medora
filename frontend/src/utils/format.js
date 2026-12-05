/** Join conditional class names. */
export const cx = (...parts) => parts.filter(Boolean).join(' ');

export const DEFAULT_LOCALE = 'en-IN';

export function formatDate(value, locale = DEFAULT_LOCALE, options = {}) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
  });
}

export function formatDateTime(value, locale = DEFAULT_LOCALE) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(value, locale = DEFAULT_LOCALE) {
  if (!value) return '—';
  const [hours, minutes] = String(value).split(':');
  const date = new Date();
  date.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0);
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export function relativeTime(value, locale = DEFAULT_LOCALE) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = date.getTime() - Date.now();
  const diffDays = Math.round(diffMs / 86400000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(diffDays) >= 1) return rtf.format(diffDays, 'day');
  const diffHours = Math.round(diffMs / 3600000);
  if (Math.abs(diffHours) >= 1) return rtf.format(diffHours, 'hour');
  const diffMinutes = Math.round(diffMs / 60000);
  return rtf.format(diffMinutes, 'minute');
}

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export const titleCase = (value = '') =>
  value
    .toString()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

/** UI tone for a clinical severity. Drives colour, never the wording. */
export function toneForSeverity(severity) {
  switch (severity) {
    case 'major':
    case 'serious':
    case 'severe':
    case 'urgent':
      return 'danger';
    case 'moderate':
      return 'warning';
    case 'minor':
    case 'mild':
      return 'info';
    case 'none':
      return 'success';
    default:
      return 'neutral';
  }
}

export const toneForStatus = (status) => {
  switch (status) {
    case 'confirmed':
    case 'completed':
    case 'active':
    case 'available':
      return 'success';
    case 'pending':
    case 'reported':
    case 'in_progress':
      return 'warning';
    case 'out_of_stock':
    case 'rejected':
    case 'urgent':
      return 'danger';
    default:
      return 'neutral';
  }
};

export const pct = (value) => `${Math.max(0, Math.min(100, Math.round(value)))}%`;

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const daysBetween = (a, b) =>
  Math.round(Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86400000);

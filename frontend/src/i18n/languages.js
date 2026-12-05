/**
 * Language metadata for MEDORA.
 * Exactly five languages are supported. `medicallyVerified` marks whether the
 * translation of *clinical* content has been reviewed by a qualified reviewer.
 * Until Phase 2 review, only English is marked verified; every other locale is
 * shown with a visible "translation not medically verified" marker.
 */
export const LANGUAGES = [
  {
    code: 'kn',
    label: 'ಕನ್ನಡ',
    english: 'Kannada',
    locale: 'kn-IN',
    script: 'kannada',
    medicallyVerified: false,
  },
  {
    code: 'en',
    label: 'English',
    english: 'English',
    locale: 'en-IN',
    script: 'latin',
    medicallyVerified: true,
  },
  {
    code: 'hi',
    label: 'हिन्दी',
    english: 'Hindi',
    locale: 'hi-IN',
    script: 'devanagari',
    medicallyVerified: false,
  },
  {
    code: 'te',
    label: 'తెలుగు',
    english: 'Telugu',
    locale: 'te-IN',
    script: 'telugu',
    medicallyVerified: false,
  },
  {
    code: 'ta',
    label: 'தமிழ்',
    english: 'Tamil',
    locale: 'ta-IN',
    script: 'tamil',
    medicallyVerified: false,
  },
];

export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

export const getLanguage = (code) =>
  LANGUAGES.find((l) => l.code === code) || LANGUAGES.find((l) => l.code === DEFAULT_LANGUAGE);

export const isSupportedLanguage = (code) => LANGUAGE_CODES.includes(code);

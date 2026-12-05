import en from './dictionaries/en';
import kn from './dictionaries/kn';
import hi from './dictionaries/hi';
import te from './dictionaries/te';
import ta from './dictionaries/ta';
import { DEFAULT_LANGUAGE, LANGUAGES, getLanguage } from './languages';

export const dictionaries = { en, kn, hi, te, ta };

const interpolationPattern = /\{(\w+)\}/g;

const interpolate = (value, vars) => {
  if (!vars) return value;
  return value.replace(interpolationPattern, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  );
};

/**
 * Translate a dot-path key. Missing keys fall back to English and then to the
 * key itself, so a partially translated locale never renders "undefined".
 */
export function translate(language, key, vars) {
  const dict = dictionaries[language] || {};
  const source = dict[key] ?? en[key] ?? key;
  return interpolate(source, vars);
}

/** English text is authoritative and is shown alongside clinical warnings. */
export function translateEnglish(key, vars) {
  return interpolate(en[key] ?? key, vars);
}

export function hasTranslation(language, key) {
  if (language === DEFAULT_LANGUAGE) return true;
  return Boolean(dictionaries[language] && dictionaries[language][key]);
}

export function translationCoverage(language) {
  if (language === DEFAULT_LANGUAGE) return 100;
  const dict = dictionaries[language] || {};
  const total = Object.keys(en).length;
  const translated = Object.keys(en).filter((key) => dict[key]).length;
  return total === 0 ? 0 : Math.round((translated / total) * 100);
}

export function coverageByLanguage() {
  return LANGUAGES.map((lang) => ({
    ...lang,
    coverage: translationCoverage(lang.code),
    translatedKeys: lang.code === 'en' ? Object.keys(en).length : Object.keys(dictionaries[lang.code] || {}).length,
    totalKeys: Object.keys(en).length,
    verifiedKeys: lang.code === 'en' ? Object.keys(en).length : 0,
  }));
}

export { LANGUAGES, DEFAULT_LANGUAGE, getLanguage };
export default dictionaries;

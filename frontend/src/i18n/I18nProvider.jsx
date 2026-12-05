import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LANGUAGE, LANGUAGES, getLanguage, isSupportedLanguage } from './languages';
import { translate, translateEnglish, hasTranslation, translationCoverage } from './index';

const STORAGE_KEY = 'medora.language';

const I18nContext = createContext(null);

const readInitialLanguage = () => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isSupportedLanguage(stored)) return stored;
  } catch {
    // Storage may be unavailable (private mode); fall back to English.
  }
  return DEFAULT_LANGUAGE;
};

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(readInitialLanguage);

  useEffect(() => {
    const meta = getLanguage(language);
    document.documentElement.lang = meta.code;
    document.documentElement.dataset.script = meta.script;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Non-fatal: preference simply does not persist.
    }
  }, [language]);

  const setLanguage = useCallback((code) => {
    if (isSupportedLanguage(code)) setLanguageState(code);
  }, []);

  const value = useMemo(() => {
    const meta = getLanguage(language);
    return {
      language,
      meta,
      languages: LANGUAGES,
      setLanguage,
      t: (key, vars) => translate(language, key, vars),
      tEnglish: (key, vars) => translateEnglish(key, vars),
      hasTranslation: (key) => hasTranslation(language, key),
      coverage: translationCoverage(language),
      /** Clinical safety copy is only "verified" when the locale is English. */
      clinicalVerified: meta.medicallyVerified,
    };
  }, [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

export default I18nProvider;

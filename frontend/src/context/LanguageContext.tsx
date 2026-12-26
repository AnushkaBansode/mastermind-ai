import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SupportedLanguage } from '../types/grievance';
import { en, type TranslationDictionary } from '../i18n/en';
import { mr } from '../i18n/mr';
import { hi } from '../i18n/hi';

const DICTIONARIES: Record<SupportedLanguage, TranslationDictionary> = {
  en,
  mr,
  hi,
};

export const LANGUAGE_OPTIONS: { code: SupportedLanguage; nativeLabel: string; englishLabel: string }[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English' },
  { code: 'mr', nativeLabel: 'मराठी', englishLabel: 'Marathi' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi' },
];

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: TranslationDictionary;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);
const STORAGE_KEY = 'mastermind_lang';

export function normalizeSupportedLanguage(raw: unknown): SupportedLanguage {
  if (raw === 'en' || raw === 'mr' || raw === 'hi') {
    return raw;
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return normalizeSupportedLanguage(saved);
    } catch {
      // Ignore storage access errors
    }
    return 'en';
  });

  const setLanguage = (next: SupportedLanguage) => {
    setLanguageState(normalizeSupportedLanguage(next));
  };

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage access errors
    }
  }, [language]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: DICTIONARIES[language],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}

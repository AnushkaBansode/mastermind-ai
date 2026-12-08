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

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'mr' || saved === 'hi') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'en';
  });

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
        setLanguage: setLanguageState,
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

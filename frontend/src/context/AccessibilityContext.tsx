import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

const FONT_SCALE_ORDER: FontScale[] = ['sm', 'md', 'lg', 'xl'];

interface AccessibilityContextValue {
  fontScale: FontScale;
  highContrast: boolean;
  decreaseFontSize: () => void;
  resetFontSize: () => void;
  increaseFontSize: () => void;
  toggleHighContrast: () => void;
  setHighContrast: (enabled: boolean) => void;
  canDecrease: boolean;
  canIncrease: boolean;
}

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);
const FONT_STORAGE_KEY = 'mastermind_font_scale';
const CONTRAST_STORAGE_KEY = 'mastermind_high_contrast';

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [fontScale, setFontScale] = useState<FontScale>(() => {
    try {
      const saved = window.localStorage.getItem(FONT_STORAGE_KEY);
      if (saved === 'sm' || saved === 'md' || saved === 'lg' || saved === 'xl') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'md';
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(CONTRAST_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-font-scale', fontScale);
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, fontScale);
    } catch {
      // Ignore storage access errors
    }
  }, [fontScale]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
    try {
      window.localStorage.setItem(CONTRAST_STORAGE_KEY, String(highContrast));
    } catch {
      // Ignore storage access errors
    }
  }, [highContrast]);

  const currentIdx = FONT_SCALE_ORDER.indexOf(fontScale);

  const decreaseFontSize = () => {
    setFontScale((prev) => {
      const idx = FONT_SCALE_ORDER.indexOf(prev);
      return idx > 0 ? FONT_SCALE_ORDER[idx - 1] : prev;
    });
  };

  const resetFontSize = () => setFontScale('md');

  const increaseFontSize = () => {
    setFontScale((prev) => {
      const idx = FONT_SCALE_ORDER.indexOf(prev);
      return idx < FONT_SCALE_ORDER.length - 1 ? FONT_SCALE_ORDER[idx + 1] : prev;
    });
  };

  const toggleHighContrast = () => setHighContrastState((prev) => !prev);

  return (
    <AccessibilityContext.Provider
      value={{
        fontScale,
        highContrast,
        decreaseFontSize,
        resetFontSize,
        increaseFontSize,
        toggleHighContrast,
        setHighContrast: setHighContrastState,
        canDecrease: currentIdx > 0,
        canIncrease: currentIdx < FONT_SCALE_ORDER.length - 1,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used inside AccessibilityProvider');
  }
  return ctx;
}

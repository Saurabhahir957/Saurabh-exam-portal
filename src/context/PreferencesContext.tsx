import React, { createContext, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS, type SupportedLanguage } from '@/i18n/translations';

type ThemeMode = 'light' | 'dark';

interface PreferencesContextValue {
  theme: ThemeMode;
  language: SupportedLanguage;
  motion: boolean;
  toggleMotion: () => void;
  toggleTheme: () => void;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: string) => string;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    return localStorage.getItem('sep_palette') === 'white-blue' && localStorage.getItem('sep_theme') === 'dark' ? 'dark' : 'light';
  });
  const [motion, setMotion] = useState(() => localStorage.getItem('sep_motion') !== 'off');
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    return (localStorage.getItem('sep_lang') as SupportedLanguage) || 'en';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('sep_theme', theme);
    localStorage.setItem('sep_palette', 'white-blue');
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.motion = motion ? 'on' : 'off';
    localStorage.setItem('sep_motion', motion ? 'on' : 'off');
  }, [motion]);

  const toggleMotion = () => setMotion(prev => !prev);
  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    localStorage.setItem('sep_lang', lang);
  };

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  const t = (key: string) => TRANSLATIONS[language]?.[key] ?? TRANSLATIONS.en[key] ?? key;

  return (
    <PreferencesContext.Provider value={{ theme, language, motion, toggleMotion, toggleTheme, setLanguage, t }}>
      {children}
    </PreferencesContext.Provider>
  );
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}

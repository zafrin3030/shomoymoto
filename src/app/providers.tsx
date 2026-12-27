import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  checkIsAdmin,
  fetchPrivateProfile,
  fetchUserAccount,
  updateUserPreferences,
} from '../lib/firestoreApi';
import { translations, type TranslationDict } from '../lib/i18n';
import { DEFAULT_TIMEZONE } from '../lib/timezone';
import type { Language, ThemeMode, UserAccount, UserPrivateProfile } from '../types/models';

// ---------------------------------------------------------------------------
// Theme & Locale Context (works on public + authenticated routes)
// ---------------------------------------------------------------------------
interface PreferencesContextValue {
  theme: ThemeMode;
  language: Language;
  timezone: string;
  t: TranslationDict;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  toggleLanguage: () => void;
  setLanguage: (lang: Language) => void;
  setTimezone: (tz: string) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

// ---------------------------------------------------------------------------
// Toast Context
// ---------------------------------------------------------------------------
interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastContextValue {
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// ---------------------------------------------------------------------------
// Auth & Account Context (Real Firebase Auth only)
// ---------------------------------------------------------------------------
interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  emailVerified: boolean;
  account: UserAccount | null;
  privateProfile: UserPrivateProfile | null;
  isAdmin: boolean;
  profileLoading: boolean;
  refreshUserData: () => Promise<void>;
  refreshAuthState: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const THEME_KEY = 'shomoymoto_theme';
const LANG_KEY = 'shomoymoto_lang';
const TZ_KEY = 'shomoymoto_tz';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage access issues
  }
  return 'dark';
}

function readInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function readInitialTz(): string {
  try {
    return localStorage.getItem(TZ_KEY) || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const [language, setLanguageState] = useState<Language>(readInitialLang);
  const [timezone, setTimezoneState] = useState<string>(readInitialTz);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivateProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((rawMessage: string, tone: ToastItem['tone'] = 'info') => {
    const message = (!rawMessage || rawMessage.trim().startsWith('{') || rawMessage.includes('"authInfo"') || rawMessage.length > 220)
      ? 'Something went wrong. Please try again in a moment.'
      : rawMessage;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  // Apply Tailwind v4 `.dark` class cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
    try {
      localStorage.setItem(LANG_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(TZ_KEY, timezone);
    } catch {
      // ignore
    }
  }, [timezone]);

  const loadAccountForUser = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setAccount(null);
      setPrivateProfile(null);
      setIsAdmin(false);
      return;
    }
    setProfileLoading(true);
    try {
      const [acc, pii, adminFlag] = await Promise.all([
        fetchUserAccount(currentUser.uid).catch(() => null),
        fetchPrivateProfile(currentUser.uid).catch(() => null),
        checkIsAdmin(currentUser).catch(() => false),
      ]);
      setAccount(acc);
      setPrivateProfile(pii);
      setIsAdmin(adminFlag);
      if (acc) {
        setThemeState(acc.theme);
        setLanguageState(acc.language);
        setTimezoneState(acc.timezone || DEFAULT_TIMEZONE);
      }
    } catch (error) {
      console.error('Failed to load profile:', error instanceof Error ? error.message : String(error));
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void loadAccountForUser(firebaseUser);
    });
    return unsubscribe;
  }, [loadAccountForUser]);

  const refreshUserData = useCallback(async () => {
    await loadAccountForUser(auth.currentUser);
  }, [loadAccountForUser]);

  const refreshAuthState = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setUser(auth.currentUser);
    if (auth.currentUser?.emailVerified) {
      await loadAccountForUser(auth.currentUser);
      return true;
    }
    return false;
  }, [loadAccountForUser]);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      if (auth.currentUser && account) {
        void updateUserPreferences({ theme: mode }).catch(() => {});
      }
    },
    [account],
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      if (auth.currentUser && account) {
        void updateUserPreferences({ language: lang }).catch(() => {});
      }
    },
    [account],
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'bn' : 'en');
  }, [language, setLanguage]);

  const setTimezone = useCallback(
    (tz: string) => {
      setTimezoneState(tz);
      if (auth.currentUser && account) {
        void updateUserPreferences({ timezone: tz }).catch(() => {});
      }
    },
    [account],
  );

  const prefsValue = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      language,
      timezone,
      t: translations[language],
      toggleTheme,
      setTheme,
      toggleLanguage,
      setLanguage,
      setTimezone,
    }),
    [theme, language, timezone, toggleTheme, setTheme, toggleLanguage, setLanguage, setTimezone],
  );

  const authValue = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      emailVerified: Boolean(user?.emailVerified),
      account,
      privateProfile,
      isAdmin,
      profileLoading,
      refreshUserData,
      refreshAuthState,
    }),
    [user, authReady, account, privateProfile, isAdmin, profileLoading, refreshUserData, refreshAuthState],
  );

  const toastValue = useMemo<ToastContextValue>(() => ({ pushToast }), [pushToast]);

  return (
    <PreferencesContext.Provider value={prefsValue}>
      <ToastContext.Provider value={toastValue}>
        <AuthContext.Provider value={authValue}>
          {children}
          {/* Accessible live toast region */}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`sm-toast-in pointer-events-auto rounded-full px-5 py-3 text-[13px] font-semibold shadow-lg ${
                  toast.tone === 'error'
                    ? 'border border-red-400/50 bg-[#102A43] text-white dark:bg-white dark:text-[#102A43]'
                    : toast.tone === 'success'
                      ? 'border border-transparent bg-[#0F7A46] text-[#FFFFFF] dark:bg-[#32D583] dark:text-[#050D1A]'
                      : 'bg-[#102A43] text-white dark:bg-white dark:text-[#102A43]'
                }`}
              >
                {toast.message}
              </div>
            ))}
          </div>
        </AuthContext.Provider>
      </ToastContext.Provider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside AppProviders');
  return ctx;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside AppProviders');
  return ctx;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../services/api';
import { clearSession, loadSession, saveSession } from '../services/storage';
import { useI18n } from '../i18n/I18nProvider';

const AuthContext = createContext(null);
const VERIFICATION_TOKEN_KEY = 'medora.verificationToken';

const rememberVerificationToken = (result) => {
  const token = result?.verification?.token;
  if (!token) return;
  try {
    window.sessionStorage.setItem(VERIFICATION_TOKEN_KEY, token);
  } catch {
    // The verification screen can request a new token if storage is unavailable.
  }
};

export const ROLE_HOME = {
  patient: '/app',
  doctor: '/app/professional',
  pharmacist: '/app/professional',
  admin: '/app/admin',
};

export const homePathForRole = (role) => ROLE_HOME[role] || '/app';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => loadSession());
  const [booting, setBooting] = useState(true);
  const { setLanguage } = useI18n();

  useEffect(() => {
    // Session is read synchronously; this only prevents a login flash on reload.
    setBooting(false);
  }, []);

  const login = useCallback(
    async ({ identifier, password, remember = true }) => {
      const result = await authApi.login({ identifier, password });
      saveSession(result, remember);
      setSession(result);
      if (result.user?.language) setLanguage(result.user.language);
      return result.user;
    },
    [setLanguage]
  );

  const register = useCallback(
    async (payload) => {
      const result = await authApi.register(payload);
      rememberVerificationToken(result);
      // A session left over from a different account must not survive a new
      // registration, or the next screen would open that account's data.
      const leftover = loadSession();
      const registeredEmail = (payload.email || '').trim().toLowerCase();
      if (leftover?.user?.email && leftover.user.email.trim().toLowerCase() !== registeredEmail) {
        clearSession();
        setSession(null);
      }
      // Demo mode auto-signs in. The real API requires email verification
      // before login, so the verification screen handles that flow.
      try {
        const signedIn = await authApi.login({
          identifier: payload.email,
          password: payload.password,
        });
        saveSession(signedIn, true);
        setSession(signedIn);
        if (payload.language) setLanguage(payload.language);
      } catch {
        // Registration succeeded; the user can sign in manually.
      }
      return result;
    },
    [setLanguage]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
      setSession(null);
    }
  }, []);

  const updateUser = useCallback((patch) => {
    setSession((current) => {
      if (!current?.user) return current;
      const next = { ...current, user: { ...current.user, ...patch } };
      // Preserve the original storage choice (local vs session) where possible.
      const persisted = loadSession();
      saveSession(next, Boolean(persisted && window.localStorage.getItem('medora.session')));
      return next;
    });
  }, []);

  const hasRole = useCallback(
    (...roles) => Boolean(session?.user && roles.flat().includes(session.user.role)),
    [session]
  );

  const value = useMemo(
    () => ({
      user: session?.user || null,
      token: session?.token || null,
      isAuthenticated: Boolean(session?.user),
      booting,
      login,
      register,
      logout,
      updateUser,
      hasRole,
      homePath: homePathForRole(session?.user?.role),
      isVerifiedProfessional:
        Boolean(session?.user) &&
        ['doctor', 'pharmacist'].includes(session.user.role) &&
        Boolean(session.user.verified),
    }),
    [session, booting, login, register, logout, updateUser, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

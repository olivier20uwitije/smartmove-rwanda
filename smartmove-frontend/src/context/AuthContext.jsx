import { useCallback, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/auth.service';
import { AuthContext } from './auth-context';
import {
  AUTH_UNAUTHORISED_EVENT,
  clearAuthSession,
  readAuthSession,
  writeAuthSession,
} from '../utils/authStorage';

function toSession(payload, token, remember = true) {
  return {
    token,
    user: payload.user,
    redirectTo: payload.redirectTo || payload.user?.role?.dashboardRoute || '/dashboard',
    companyId: payload.user?.company?.id || payload.user?.companies?.[0]?.id || null,
    remember,
  };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readAuthSession());
  const [loading, setLoading] = useState(() => Boolean(readAuthSession()?.token));
  const [error, setError] = useState('');

  const clearSession = useCallback(() => {
    clearAuthSession();
    setSession(null);
    setError('');
  }, []);

  const refresh = useCallback(async () => {
    const current = readAuthSession();
    if (!current?.token) {
      setLoading(false);
      return null;
    }

    setLoading(true);
    try {
      const result = await authService.getCurrentUser();
      const next = {
        ...current,
        user: result.user,
        companyId: result.session?.companyId || result.user?.company?.id || null,
      };
      writeAuthSession(next, current.remember !== false);
      setSession(next);
      setError('');
      return next;
    } catch (requestError) {
      if (requestError?.isNetworkError) {
        setError(requestError.message);
        return current;
      }
      clearSession();
      setError(requestError.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    function handleUnauthorised() {
      clearSession();
    }

    window.addEventListener(AUTH_UNAUTHORISED_EVENT, handleUnauthorised);
    return () => window.removeEventListener(AUTH_UNAUTHORISED_EVENT, handleUnauthorised);
  }, [clearSession]);

  const establishSession = useCallback((result, remember = true) => {
    const next = toSession(result, result.token, remember);
    writeAuthSession(next, remember);
    setSession(next);
    return next;
  }, []);

  const login = useCallback(
    async ({ identifier, password, remember = true }) => {
      setError('');
      const result = await authService.login({ identifier, password });
      return establishSession(result, remember);
    },
    [establishSession],
  );

  const register = useCallback(
    async ({ fullName, email, phone, password, acceptTerms = true }) => {
      setError('');
      const result = await authService.register({ fullName, email, phone, password, acceptTerms });
      return establishSession(result, true);
    },
    [establishSession],
  );

  const registerPassenger = useCallback(
    async (payload) => {
      setError('');
      const result = await authService.registerPassenger(payload);
      return establishSession(result, true);
    },
    [establishSession],
  );

  const registerCompany = useCallback(async (payload) => {
    setError('');
    return authService.registerCompany(payload);
  }, []);

  const registerStaff = useCallback(
    async (payload) => {
      setError('');
      const result = await authService.registerStaff(payload);
      const current = readAuthSession();
      if (
        current?.token &&
        current.user?.id != null &&
        result?.user?.id != null &&
        String(current.user.id) !== String(result.user.id)
      ) {
        return { ...result, sessionPreserved: true };
      }
      return establishSession(result, true);
    },
    [establishSession],
  );

  const registerAdmin = useCallback(
    async (payload) => {
      setError('');
      const result = await authService.registerAdmin(payload);
      const current = readAuthSession();
      if (
        current?.token &&
        current.user?.id != null &&
        result?.user?.id != null &&
        String(current.user.id) !== String(result.user.id)
      ) {
        return { ...result, sessionPreserved: true };
      }
      return establishSession(result, true);
    },
    [establishSession],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      clearSession();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateUser = useCallback((userPatch) => {
    setSession((current) => {
      if (!current) return current;
      const next = {
        ...current,
        user: { ...current.user, ...userPatch },
      };
      writeAuthSession(next, current.remember !== false);
      return next;
    });
  }, []);

  const hasPermission = useCallback(
    (permission) => {
      const permissions = session?.user?.permissions || [];
      return permissions.includes('*') || permissions.includes(permission);
    },
    [session],
  );

  const hasRole = useCallback(
    (role) => {
      const roles = Array.isArray(role) ? role : [role];
      return roles.includes(session?.user?.role?.key);
    },
    [session],
  );

  const value = useMemo(
    () => ({
      user: session?.user || null,
      token: session?.token || null,
      companyId: session?.companyId || null,
      redirectTo: session?.redirectTo || null,
      isAuthenticated: Boolean(session?.token && session?.user),
      loading,
      error,
      login,
      register,
      registerPassenger,
      registerCompany,
      registerStaff,
      registerAdmin,
      logout,
      refresh,
      updateUser,
      hasPermission,
      hasRole,
    }),
    [
      session,
      loading,
      error,
      login,
      register,
      registerPassenger,
      registerCompany,
      registerStaff,
      registerAdmin,
      logout,
      refresh,
      updateUser,
      hasPermission,
      hasRole,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;

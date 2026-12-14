import { isAxiosError } from 'axios';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, userApi } from '@/api/endpoints';
import { TOKEN_STORAGE_KEYS } from '@/api/client';
import type { User } from '@/types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string, currency?: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const USER_CACHE_KEY = 'spendwise_cached_user';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS);
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await userApi.getMe();
      setUser(me);
      try {
        localStorage.setItem(USER_CACHE_KEY, JSON.stringify(me));
      } catch {
        /* storage full: not critical */
      }
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401 || status === 403) {
        // The login really expired: sign out.
        localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS);
        localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH);
        localStorage.removeItem(USER_CACHE_KEY);
        setUser(null);
      } else {
        // No network, or the server is waking up: stay signed in with the saved profile so the app opens offline.
        try {
          const cached = localStorage.getItem(USER_CACHE_KEY);
          setUser(cached ? (JSON.parse(cached) as User) : null);
        } catch {
          setUser(null);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    localStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS, res.accessToken);
    localStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH, res.refreshToken);
    setUser(res.user);
    return res.user;
  };

  const register = async (fullName: string, email: string, password: string, currency = 'INR') => {
    const res = await authApi.register({ fullName, email, password, currency });
    localStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS, res.accessToken);
    localStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH, res.refreshToken);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem(TOKEN_STORAGE_KEYS.REFRESH);
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
    localStorage.removeItem(TOKEN_STORAGE_KEYS.ACCESS);
    localStorage.removeItem(TOKEN_STORAGE_KEYS.REFRESH);
    localStorage.removeItem(USER_CACHE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

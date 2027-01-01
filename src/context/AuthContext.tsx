import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getEnvConfig } from '@/config/env';
import { getDataService } from '@/services/dataService';
import type { Profile } from '@/types/domain';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  configError: string | null;
  mode: 'local' | 'supabase';
  login: (email: string, password: string) => Promise<Profile>;
  registerStudent: (input: {
    full_name: string;
    email: string;
    password: string;
    roll_number?: string;
    board_class?: string;
  }) => Promise<Profile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const env = getEnvConfig();
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshProfile = useCallback(async () => {
    if (env.configurationError) {
      setLoading(false);
      return;
    }
    try {
      const session = await getDataService().getCurrentSession();
      setUser(session?.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [env.configurationError]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const root = document.documentElement;
    if (user?.accessibility_accommodations?.highContrast) root.classList.add('high-contrast');
    else root.classList.remove('high-contrast');
    if (user?.accessibility_accommodations?.largeText) root.classList.add('large-text');
    else root.classList.remove('large-text');
  }, [user]);

  const login = async (email: string, password: string): Promise<Profile> => {
    const session = await getDataService().login(email, password);
    setUser(session.user);
    return session.user;
  };

  const registerStudent = async (input: {
    full_name: string;
    email: string;
    password: string;
    roll_number?: string;
    board_class?: string;
  }): Promise<Profile> => {
    const session = await getDataService().registerStudent(input);
    setUser(session.user);
    return session.user;
  };

  const logout = async () => {
    await getDataService().logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configError: env.configurationError,
        mode: env.mode,
        login,
        registerStudent,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  fetchMeRequest,
  loginRequest,
  setAuthTokenHeader,
} from '@/services/api';
import { clearToken, getToken, saveToken } from '@/services/authStorage';
import { AuthUser } from '@/types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  signIn: (phone: string, password: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedToken = await getToken();
        if (!storedToken) {
          setAuthTokenHeader(null);
          if (active) {
            setToken(null);
            setUser(null);
          }
          return;
        }

        setAuthTokenHeader(storedToken);
        const currentUser = await fetchMeRequest();
        if (active) {
          setToken(storedToken);
          setUser(currentUser);
        }
      } catch {
        await clearToken();
        setAuthTokenHeader(null);
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (phone: string, password: string) => {
    const res = await loginRequest(phone.trim(), password);
    await saveToken(res.token);
    setAuthTokenHeader(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setAuthTokenHeader(null);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await fetchMeRequest();
    setUser(currentUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      signIn,
      signOut,
      refreshUser,
    }),
    [user, token, isLoading, signIn, signOut, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, json } from './api';
import type { User } from './types';
type Auth = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    api<{ user: User }>('/auth/me')
      .then((r) => {
        if (alive) setUser(r.user);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Context.Provider
      value={{
        user,
        loading,
        login: async (email, password) => {
          const r = await api<{ user: User }>('/auth/login', json({ email, password }));
          setUser(r.user);
          return r.user;
        },
        logout: async () => {
          await api('/auth/logout', { method: 'POST' });
          setUser(null);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('Auth provider missing');
  return value;
}

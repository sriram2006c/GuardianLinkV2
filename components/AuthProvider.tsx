import React, { createContext, useContext, useEffect, useState } from 'react';

type User = { phone?: string; name?: string } | null;

interface AuthContextValue {
  user: User;
  login: (user?: User) => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User>(null);

  const apiBase = typeof window !== 'undefined' ? (import.meta.env.DEV ? 'http://localhost:4000' : '') : '';

  const refresh = async () => {
    try {
      const res = await fetch(`${apiBase}/api/me`, { credentials: 'include' });
      const data = await res.json();
      if (data.ok && data.user) setUser(data.user);
      else setUser(null);
    } catch (err) {
      setUser(null);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const login = (u?: User) => {
    setUser(u || null);
  };

  const logout = async () => {
    try {
      await fetch(`${apiBase}/api/logout`, { method: 'POST', credentials: 'include' });
    } catch (err) {
      // ignore
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export default AuthProvider;

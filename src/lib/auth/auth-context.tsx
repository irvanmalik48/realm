"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  provider: string;
  created_at: string;
}

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      } else if (res.status === 401) {
        setUser(null);
      }
      setIsLoading(false);
    } catch {
      // An outage says nothing about the session, so keep the user as is
      // react-doctor-disable-next-line react-doctor/no-loading-flag-reset-outside-finally
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const timer = setTimeout(() => {
      if (!ignore) {
        void refresh();
      }
    }, 0);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  // Signs out at Realm Accounts too, via a POST so it cannot be triggered cross-site.
  const logout = useCallback(async () => {
    setUser(null);
    const form = document.createElement("form");
    form.method = "post";
    form.action = "/auth/sign-out";
    document.body.appendChild(form);
    form.submit();
  }, []);

  const authContextValue = React.useMemo(
    () => ({ user, isLoading, logout }),
    [user, isLoading, logout]
  );

  return (
    <AuthContext.Provider value={authContextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

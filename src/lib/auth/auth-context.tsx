"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export interface ConnectedAccount {
  provider: string;
  email?: string | null;
  avatar_url?: string | null;
}

export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url?: string | null;
  provider: string;
  has_password: boolean;
  connected_providers: string[];
  connected_accounts?: ConnectedAccount[];
  created_at: string;
}

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (credentials: { identifier: string; password: string }) => Promise<{ success: boolean; twoFactorRequired?: boolean; error?: string }>;
  /** Completes a sign-in that required a second factor (TOTP or recovery code). */
  verify2FA: (code: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: {
    email: string;
    username: string;
    password: string;
    full_name: string;
    avatar_url?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (data: { full_name?: string; username?: string; avatar_url?: string }) => Promise<{ success: boolean; error?: string }>;
  uploadAvatar: (file: File) => Promise<{ success: boolean; url?: string; error?: string }>;
  setPassword: (data: { current_password?: string; new_password: string }) => Promise<{ success: boolean; error?: string }>;
  unlinkOAuth: (provider: string) => Promise<{ success: boolean; error?: string }>;
  refresh: () => Promise<void>;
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
      } else {
        setUser(null);
      }
      setIsLoading(false);
    } catch {
      setUser(null);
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

  const login = useCallback(async (credentials: { identifier: string; password: string }) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || "Login failed" };
      }
      if (data.two_factor_required) {
        // No session yet: the server holds the challenge in an HttpOnly cookie
        return { success: true, twoFactorRequired: true };
      }
      setUser(data.user);
      return { success: true };
    } catch {
      return { success: false, error: "Network error during login" };
    }
  }, []);

  const verify2FA = useCallback(async (code: string) => {
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: data.error || "Verification failed" };
      }
      setUser(data.user || null);
      return { success: true };
    } catch {
      return { success: false, error: "Network error during verification" };
    }
  }, []);

  const register = useCallback(async (data: {
    email: string;
    username: string;
    password: string;
    full_name: string;
    avatar_url?: string;
  }) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) {
        return { success: false, error: resData.error || "Registration failed" };
      }
      setUser(resData.user);
      return { success: true };
    } catch {
      return { success: false, error: "Network error during registration" };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore network errors on logout
    }
    setUser(null);
    window.location.replace("/");
  }, []);

  const updateProfile = useCallback(async (data: { full_name?: string; username?: string; avatar_url?: string }) => {
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) {
        return { success: false, error: resData.error || "Profile update failed" };
      }
      setUser(resData.user);
      return { success: true };
    } catch {
      return { success: false, error: "Network error during profile update" };
    }
  }, []);

  const uploadAvatar = useCallback(async (file: File) => {
    try {
      // Obtain direct backend upload URL and session token (bypassing Vercel 4.5 MB serverless limit)
      let uploadUrl = "/api/auth/storage/upload";
      let token = "";

      try {
        const tokenRes = await fetch("/api/auth/storage/token", {
          cache: "no-store",
        });
        if (tokenRes.ok) {
          const authData = await tokenRes.json();
          if (authData.uploadUrl) uploadUrl = authData.uploadUrl;
          if (authData.token) token = authData.token;
        }
      } catch {
        // Fallback to local route if token fetch fails
      }

      const formData = new FormData();
      formData.append("file", file);

      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(uploadUrl, {
        method: "POST",
        headers,
        body: formData,
        credentials: "include",
      });

      if (!res.ok) {
        let errorMsg = "Avatar upload failed";
        try {
          const resData = await res.json();
          if (resData.error) errorMsg = resData.error;
          else if (resData.message) errorMsg = resData.message;
        } catch {
          const text = await res.text();
          if (text.includes("FUNCTION_PAYLOAD_TOO_LARGE")) {
            errorMsg = "File exceeds the serverless payload limit.";
          } else if (text) {
            errorMsg = text.slice(0, 100);
          }
        }
        return { success: false, error: errorMsg };
      }

      const resData = await res.json();
      const fileUrl = resData.file?.url;
      if (!fileUrl) {
        return { success: false, error: "Missing avatar URL from response" };
      }

      // Automatically update profile with newly uploaded avatar URL
      const profileRes = await updateProfile({ avatar_url: fileUrl });
      if (!profileRes.success) {
        return { success: false, error: profileRes.error || "Failed to link uploaded avatar to profile" };
      }

      return { success: true, url: fileUrl };
    } catch {
      return { success: false, error: "Network error during avatar upload" };
    }
  }, [updateProfile]);

  const setPassword = useCallback(async (data: { current_password?: string; new_password: string }) => {
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) {
        return { success: false, error: resData.error || "Failed to update password" };
      }
      // Refresh user profile so has_password becomes true
      await refresh();
      return { success: true };
    } catch {
      return { success: false, error: "Network error during password update" };
    }
  }, [refresh]);

  const unlinkOAuth = useCallback(async (provider: string) => {
    try {
      const res = await fetch(`/api/auth/oauth/${provider}`, {
        method: "DELETE",
      });
      const resData = await res.json();
      if (!res.ok) {
        return { success: false, error: resData.error || `Failed to disconnect ${provider}` };
      }
      // Refresh user profile
      await refresh();
      return { success: true };
    } catch {
      return { success: false, error: `Network error disconnecting ${provider}` };
    }
  }, [refresh]);

  const authContextValue = React.useMemo(
    () => ({
      user,
      isLoading,
      login,
      verify2FA,
      register,
      logout,
      updateProfile,
      uploadAvatar,
      setPassword,
      unlinkOAuth,
      refresh,
    }),
    [
      user,
      isLoading,
      login,
      verify2FA,
      register,
      logout,
      updateProfile,
      uploadAvatar,
      setPassword,
      unlinkOAuth,
      refresh,
    ]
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

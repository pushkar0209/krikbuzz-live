"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { apiFetch } from "@/lib/api";
import { ToastProvider } from "@/components/ui/Toast";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: string;
  reputation: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  theme: "dark" | "light";
  toggleTheme: () => void;
  setSession: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const savedTheme = localStorage.getItem("kb_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }

    const token = localStorage.getItem("kb_access_token");
    if (!token) {
      setLoading(false);
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    setAccessToken(token);
    apiFetch<{ user: AuthUser }>("/api/v1/auth/me", { token })
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem("kb_access_token");
        localStorage.removeItem("kb_refresh_token");
        setAccessToken(null);
      })
      .finally(() => setLoading(false));

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("kb_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const setSession = useCallback((u: AuthUser, access: string, refresh: string) => {
    localStorage.setItem("kb_access_token", access);
    localStorage.setItem("kb_refresh_token", refresh);
    setAccessToken(access);
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem("kb_refresh_token");
    if (refreshToken) {
      await apiFetch("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
    localStorage.removeItem("kb_access_token");
    localStorage.removeItem("kb_refresh_token");
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AuthContext.Provider
            value={{ user, accessToken, loading, theme, toggleTheme, setSession, logout }}
          >
            {isOffline && (
              <div
                role="status"
                className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-xs font-semibold text-amber-300"
              >
                Offline Mode — Viewing cached shell &amp; last-known scorecard data.
              </div>
            )}
            <div className="pb-16 md:pb-0">{children}</div>
          </AuthContext.Provider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within Providers");
  return ctx;
}

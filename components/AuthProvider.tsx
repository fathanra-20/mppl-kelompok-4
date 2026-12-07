"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert, ArrowLeft, Pill } from "lucide-react";
import { authenticateUser } from "@/lib/db";
import type { AppUser } from "@/lib/types";

const AUTH_STORAGE_KEY = "sima_auth_user";

interface AuthContextValue {
  user: AppUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AppUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const pathname = usePathname();
  const router = useRouter();

  // Hydrate session from localStorage on client mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppUser;
        if (parsed && parsed.email && parsed.role) {
          setUser(parsed);
        } else {
          window.localStorage.removeItem(AUTH_STORAGE_KEY);
        }
      }
    } catch {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Route protection redirects
  useEffect(() => {
    if (isLoading) return;

    const isLoginPage = pathname === "/login";
    if (!user && !isLoginPage) {
      router.replace("/login");
      return;
    }

    if (user && isLoginPage) {
      router.replace(user.role === "ADMIN" ? "/admin" : "/");
    }
  }, [user, isLoading, pathname, router]);

  const login = useCallback(
    async (email: string, password: string): Promise<AppUser> => {
      const loggedIn = await authenticateUser(email, password);
      const sessionUser: AppUser = {
        id: loggedIn.id,
        full_name: loggedIn.full_name,
        email: loggedIn.email,
        role: loggedIn.role,
        shift: loggedIn.shift,
        is_active: loggedIn.is_active,
        created_at: loggedIn.created_at,
      };
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
      }
      setUser(sessionUser);
      router.replace(sessionUser.role === "ADMIN" ? "/admin" : "/");
      return sessionUser;
    },
    [router]
  );

  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setUser(null);
    router.replace("/login");
  }, [router]);

  const isLoginPage = pathname === "/login";
  const isAdminRoute = pathname === "/admin" || pathname?.startsWith("/admin/");

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-muted-foreground gap-3">
        <div className="h-11 w-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md animate-pulse">
          <Pill className="h-6 w-6" />
        </div>
        <p className="text-xs font-medium">Memuat sesi SIMA Apotek PRO...</p>
      </div>
    );
  }

  if (!user && !isLoginPage) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-muted-foreground gap-2">
        <p className="text-xs font-medium">Mengalihkan ke halaman login...</p>
      </div>
    );
  }

  if (user && isLoginPage) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-muted-foreground gap-2">
        <p className="text-xs font-medium">Mengalihkan ke workspace...</p>
      </div>
    );
  }

  if (user && user.role === "KASIR" && isAdminRoute) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-lg text-center space-y-4">
          <div className="h-14 w-14 rounded-full bg-rose-500/10 text-rose-600 mx-auto flex items-center justify-center">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-foreground">
              Akses Terbatas (Khusus Admin / Apoteker)
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Akun Anda ({user.full_name} &bull; Role <span className="font-mono font-semibold">{user.role}</span>) tidak memiliki izin untuk mengakses halaman Dashboard Admin & Kelola Sistem.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Kasir (POS)
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus dipanggil di dalam AuthProvider.");
  }
  return ctx;
}

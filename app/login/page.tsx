"use client";

import { useState } from "react";
import {
  Pill,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  Stethoscope,
  ShoppingBag,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const DEMO_ACCOUNTS = [
  {
    label: "Admin",
    name: "dr. Hendra Wijaya",
    email: "admin@sima.id",
    pass: "admin123",
    shift: "Full Day",
    icon: ShieldCheck,
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  {
    label: "Apoteker",
    name: "apt. Rina Kusuma",
    email: "apoteker@sima.id",
    pass: "apoteker123",
    shift: "Shift Pagi",
    icon: Stethoscope,
    badgeClass: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    label: "Kasir",
    name: "Budi Santoso",
    email: "kasir@sima.id",
    pass: "kasir123",
    shift: "Shift Siang",
    icon: ShoppingBag,
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal masuk ke sistem.";
      setError(msg);
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10 relative overflow-hidden">
      {/* Subtle Pharmacy Backdrop Accent */}
      <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-emerald-600/10 blur-3xl" />

      <div className="relative w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
            <Pill className="h-7 w-7" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">SIMA Apotek</h1>
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              PRO
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Sistem Informasi Manajemen Apotek &amp; Kasir FEFO Terintegrasi
          </p>
        </div>

        {/* Main Login Card */}
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 shadow-xl space-y-5">
          <div>
            <h2 className="text-base font-bold text-foreground">Masuk ke Workspace</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gunakan kredensial staf untuk memulai sesi operasional.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-semibold text-foreground block">
                Email Staf
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sima.id"
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-semibold text-foreground block">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 pl-9 pr-10 rounded-lg border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="absolute right-2.5 top-2 p-1 rounded text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <LogIn className="h-4 w-4" />
              {isSubmitting ? "Memverifikasi..." : "Masuk ke Sistem"}
            </button>
          </form>

          {/* Quick Demo Accounts Panel */}
          <div className="pt-4 border-t border-border space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Akun Demo Cepat
              </span>
              <span className="text-[10px] text-muted-foreground">Klik untuk isi otomatis</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const isSelected = email === acc.email && password === acc.pass;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleFillDemo(acc.email, acc.pass)}
                    className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center transition-all ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-500/10 ring-1 ring-emerald-600"
                        : "border-border bg-muted/40 hover:bg-muted hover:border-emerald-500/40"
                    }`}
                  >
                    <span className={`inline-flex items-center justify-center h-7 w-7 rounded-lg border ${acc.badgeClass}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-bold text-foreground">{acc.label}</span>
                    <span className="text-[10px] font-mono text-muted-foreground truncate max-w-full">
                      {acc.shift}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-muted-foreground">
          SIMA Apotek PRO &bull; Kontrol Stok FEFO &amp; Multi-Satuan
        </p>
      </div>
    </div>
  );
}

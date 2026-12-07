"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pill, ShoppingBag, PackageSearch, ShieldCheck, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((p) => !/^(dr\.|apt\.)$/i.test(p));
  const source = parts.length > 0 ? parts : fullName.trim().split(/\s+/);
  return source
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [time, setTime] = useState<string>("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  if (pathname === "/login") {
    return null;
  }

  const canAccessAdmin = user?.role === "ADMIN" || user?.role === "APOTEKER";

  const navItems = [
    { href: "/", label: "Kasir (POS)", icon: ShoppingBag },
    { href: "/inventory", label: "Inventaris (FEFO)", icon: PackageSearch },
    ...(canAccessAdmin
      ? [{ href: "/admin", label: "Admin & Kelola", icon: ShieldCheck }]
      : []),
  ];

  const initials = user ? getInitials(user.full_name) : "U";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between px-6 gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm shrink-0">
            <Pill className="h-5 w-5" />
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-lg text-foreground">SIMA Apotek</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                PRO
              </span>
            </div>
            <p className="text-xs text-muted-foreground">Sistem Manajemen &amp; Kasir Farmasi</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border/50 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 px-3 sm:px-4 py-2 rounded-md text-xs sm:text-sm font-medium transition-all whitespace-nowrap",
                  active
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-card/50"
                )}
              >
                <Icon className={cn("h-4 w-4", active ? "text-emerald-600" : "")} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Status, User Info & Logout */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="hidden lg:flex flex-col text-right">
            <span className="text-xs font-mono font-semibold text-foreground">{time || "--:--:--"}</span>
            <span className="text-[11px] text-muted-foreground flex items-center gap-1 justify-end">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              FEFO Active
            </span>
          </div>

          <div className="flex items-center gap-2.5 border-l border-border pl-3 sm:pl-4">
            <div className="h-8 w-8 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
              {initials}
            </div>
            <div className="hidden md:block text-left text-xs">
              <p className="font-semibold text-foreground leading-tight">
                {user?.full_name || "Apoteker / Kasir"}
              </p>
              <p className="text-muted-foreground text-[10px] flex items-center gap-1">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {user?.role || "STAFF"}
                </span>
                <span>&bull;</span>
                <span>{user?.shift || "Shift"}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Keluar (Logout)"
              className="ml-1 h-8 w-8 rounded-lg border border-border bg-background hover:bg-rose-50 hover:text-rose-600 hover:border-rose-500/30 dark:hover:bg-rose-950/50 text-muted-foreground flex items-center justify-center transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

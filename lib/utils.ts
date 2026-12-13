import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ProductBatch, ProductUnit } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Parses a DATE string (YYYY-MM-DD) as a local calendar date.
 * Avoids the UTC-midnight shift caused by `new Date("YYYY-MM-DD")`, which
 * previously made a batch expiring "today" look expired for most of the day.
 */
function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Whole calendar days until expiry. 0 means "expires today", negative means
 * "already expired". A batch is still saleable on its expiry date, matching
 * the FEFO rule `expiry_date >= CURRENT_DATE` used by the Supabase RPC.
 */
export function getDaysRemaining(expiryDateStr: string): number {
  const expiry = parseDateOnly(expiryDateStr);
  if (!expiry) return Number.NaN;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function isBatchExpired(expiryDateStr: string): boolean {
  const days = getDaysRemaining(expiryDateStr);
  // Invalid dates are treated as expired so unknown stock is never sold.
  return Number.isNaN(days) || days < 0;
}

export function getExpiryStatus(expiryDateStr: string): {
  status: "CRITICAL" | "WARNING" | "SAFE" | "EXPIRED";
  label: string;
  badgeClass: string;
  days: number;
} {
  const days = getDaysRemaining(expiryDateStr);

  if (Number.isNaN(days) || days < 0) {
    return {
      status: "EXPIRED",
      label: "Kadaluarsa",
      badgeClass: "bg-red-500/10 text-red-600 border-red-500/30",
      days,
    };
  }

  if (days === 0) {
    return {
      status: "CRITICAL",
      label: "Berakhir hari ini",
      badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/40 font-semibold",
      days,
    };
  }

  if (days <= 30) {
    return {
      status: "CRITICAL",
      label: `${days} hari lagi`,
      badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/40 font-semibold",
      days,
    };
  }

  if (days <= 90) {
    return {
      status: "WARNING",
      label: `${days} hari lagi`,
      badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/40",
      days,
    };
  }

  return {
    status: "SAFE",
    label: "Aman",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
    days,
  };
}

export function getSaleableStockBase(batches: ProductBatch[]): number {
  return batches.reduce(
    (total, batch) =>
      total + (isBatchExpired(batch.expiry_date) ? 0 : Math.max(0, batch.stock_base_unit)),
    0
  );
}

/**
 * Breaks down base unit stock into highest packaging units.
 * Example: 235 Tablets -> "2 Box, 3 Strip, 5 Tab"
 */
export function formatStockHierarchy(totalBaseUnits: number, units: ProductUnit[]): string {
  if (!units || units.length === 0 || totalBaseUnits <= 0) {
    return "0";
  }

  // Sort units descending by conversion_factor
  const sorted = [...units].sort((a, b) => b.conversion_factor - a.conversion_factor);
  const parts: string[] = [];
  let remainder = totalBaseUnits;

  for (const u of sorted) {
    if (u.conversion_factor <= 0) continue;
    const count = Math.floor(remainder / u.conversion_factor);
    remainder = remainder % u.conversion_factor;
    if (count > 0) {
      parts.push(`${count} ${u.unit_name}`);
    }
  }

  return parts.length > 0 ? parts.join(", ") : `0 ${sorted[sorted.length - 1]?.unit_name || ""}`;
}

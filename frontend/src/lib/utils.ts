import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Stable keys for fixed-length render loops where there is no real id. */
export function rangeKeys(length: number, prefix = "k"): string[] {
  return Array.from({ length }, (_, i) => `${prefix}-${i}`);
}

/** Formats a number or string as rupiah, with or without the "Rp" prefix. */
export function formatRupiah(val: string | number | null, withPrefix = false) {
    if (!val) return withPrefix ? "Rp 0" : "0";
    const num = typeof val === "string" ? parseFloat(val) : val;
    if (isNaN(num)) return withPrefix ? "Rp 0" : "0";
    
    if (withPrefix) {
        return new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(num);
    }
    
    return new Intl.NumberFormat("id-ID").format(num);
}

/** Strips every character but the digits (useful in a form input's onchange) */
export function parseRupiah(val: string) {
    return val.replaceAll(/[^0-9]/g, "");
}

/** Rupiah thousands separator, no currency symbol — callers prefix "Rp " themselves. */
export const rupiah = (n: number) => new Intl.NumberFormat("id-ID").format(n);

import { colors } from "../theme/colors";
import type { HoardingStatus, VendorHoarding } from "../api/client";

/** Where a listing is, in the vendor's words */
export const HOARDING_STATUS: Record<
  HoardingStatus,
  { label: string; color: string; text: string }
> = {
  pending: {
    label: "In review",
    color: colors.warning,
    text: colors.warningText,
  },
  live: {
    label: "Live on Lasan Mart",
    color: colors.success,
    text: colors.successText,
  },
  rejected: {
    label: "Needs changes",
    color: colors.danger,
    text: colors.danger,
  },
  hidden: {
    label: "Hidden",
    color: colors.textLight,
    text: colors.textMid,
  },
};

/** ₹1,25,000 — Indian grouping */
export function rupees(n: number | null | undefined): string {
  if (n == null) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

export function sizeLabel(h: Pick<VendorHoarding, "width_ft" | "height_ft">) {
  if (!h.width_ft || !h.height_ft) return null;
  return `${h.width_ft} × ${h.height_ft} ft`;
}

/**
 * "17.4483, 78.3915" as Google Maps copies it. Null when empty, false
 * when it doesn't read as a pin. Same rule as the console.
 */
export function parsePin(
  raw: string,
): { lat: number; lng: number } | null | false {
  const v = raw.trim();
  if (!v) return null;
  const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return false;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  return { lat, lng };
}

/** DD-MM-YYYY (what people type) → YYYY-MM-DD (what the API stores) */
export function toIsoDate(dmy: string): string | null | false {
  const v = dmy.trim();
  if (!v) return null;
  const m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!m) return false;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return false;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** YYYY-MM-DD → DD-MM-YYYY */
export function fromIsoDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}-${m}-${y}` : "";
}

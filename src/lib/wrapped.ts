/**
 * ECJ 2026 Wrapped — shared settings, types and helpers.
 * The open/closed state lives in the ecj_wrapped_campaigns table; read it with
 * fetchCampaign() and check it with isCampaignOpen(). Nothing else decides it.
 */
import type { createClient } from "@/lib/supabase/client";

type Supabase = ReturnType<typeof createClient>;

export const WRAPPED_CAMPAIGN_ID = "ecj-2026";
export const WRAPPED_TABLE = "ecj_2026_wrapped_submissions";
export const WRAPPED_BUCKET = "wrapped-memories";

export const MAX_ANSWER = 2000;
export const MAX_NAME = 80;
/** Largest photo people may pick on their phone (it is shrunk before upload). */
export const MAX_PHOTO_PICK = 15 * 1024 * 1024;
/** Largest photo the server accepts after the in-browser shrink. */
export const MAX_PHOTO_UPLOAD = 4 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export type SubmissionType = "future_self_wish" | "ecj_wish" | "ecj_memory";
export type PublicationStatus = "new" | "selected" | "published";

export interface WrappedCampaign {
  id: string;
  name: string;
  campaign_year: number;
  is_open: boolean;
  intro: string | null;
  deadline: string | null;
  updated_at: string;
}

export interface WrappedSubmission {
  id: string;
  submission_type: SubmissionType;
  content: string;
  contributor_name: string | null;
  image_path: string | null;
  social_media_consent: boolean | null;
  publication_status: PublicationStatus | null;
  created_at: string;
  updated_at: string;
}

export const STATUS_LABEL: Record<PublicationStatus, string> = {
  new: "New",
  selected: "Selected for Social Media",
  published: "Published",
};

export function isCampaignOpen(c: Pick<WrappedCampaign, "is_open" | "deadline"> | null, now = new Date()) {
  if (!c || !c.is_open) return false;
  return !c.deadline || now < new Date(c.deadline);
}

export async function fetchCampaign(supabase: Supabase): Promise<WrappedCampaign | null> {
  const { data } = await supabase
    .from("ecj_wrapped_campaigns")
    .select("*")
    .eq("id", WRAPPED_CAMPAIGN_ID)
    .maybeSingle();
  return (data as WrappedCampaign | null) ?? null;
}

/**
 * Reads the public open/closed state with a plain anonymous REST call
 * (no auth client, no session), for teasers outside the campaign page.
 */
export async function fetchCampaignStatus(): Promise<Pick<WrappedCampaign, "is_open" | "deadline"> | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/ecj_wrapped_campaigns?id=eq.${WRAPPED_CAMPAIGN_ID}&select=is_open,deadline`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      credentials: "omit",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Pick<WrappedCampaign, "is_open" | "deadline">[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

/** Whole days left until 1 January of `year` in Jakarta time (0 once it has arrived). */
export function daysUntilNewYear(year: number, now = new Date()) {
  const target = new Date(`${year}-01-01T00:00:00+07:00`).getTime();
  return Math.max(0, Math.ceil((target - now.getTime()) / 86_400_000));
}

/**
 * Shrinks a photo to at most 1800 px on its long side as a JPEG.
 * Redrawing it also drops the EXIF block (camera, GPS location) from phone photos.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the image"))), "image/jpeg", 0.85)
  );
}

export function formatWrappedDate(iso: string, withTime = false) {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Jakarta",
  });
}

export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

/** One CSV cell, quoted, with spreadsheet formulas neutralised. */
function csvCell(value: unknown) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function downloadCsv(filename: string, header: string[], rows: unknown[][]) {
  const body = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  // BOM so Excel opens Indonesian/emoji text correctly.
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  triggerDownload(blob, filename);
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

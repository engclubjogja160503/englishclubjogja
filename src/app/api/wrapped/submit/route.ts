import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import {
  MAX_ANSWER,
  MAX_NAME,
  MAX_PHOTO_UPLOAD,
  PHOTO_TYPES,
  WRAPPED_BUCKET,
} from "@/lib/wrapped";

/**
 * POST /api/wrapped/submit — the only way a 2026 Wrapped submission is saved.
 *
 * Privacy: this route never reads cookies, auth headers or the client IP, and
 * talks to Supabase as an anonymous visitor (no session), so a signed-in
 * member's account can never be attached to what they write. It is also left
 * out of src/proxy.ts, so no session lookup happens while someone submits.
 * Nothing here is logged.
 */
export const runtime = "nodejs";

type Fail = { error: string; field?: string };

const fail = (status: number, body: Fail) => Response.json(body, { status });

function text(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
}

/** Checks the real file signature, not just the name or the browser's claim. */
function looksLikeImage(buf: Buffer) {
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  return jpg || png || webp;
}

const DB_ERRORS: Record<string, [number, Fail]> = {
  CAMPAIGN_CLOSED: [409, { error: "The time capsule is closed now. Thank you for being part of our 2026 story!" }],
  INVALID_CONTENT: [400, { error: "Please fill in all three reflections (up to 2,000 characters each)." }],
  INVALID_NAME: [400, { error: "Please tell us how to credit your memory.", field: "contributorName" }],
  INVALID_IMAGE: [400, { error: "We couldn't attach that photo. Please try another one.", field: "photo" }],
};

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, { error: "We couldn't read your answers. Please try again." });
  }

  // Spam trap: a field people never see. Pretend it worked.
  if (text(form, "website")) return Response.json({ ok: true });

  const futureSelf = text(form, "futureSelf");
  const ecjWish = text(form, "ecjWish");
  const memory = text(form, "memory");
  const contributorName = text(form, "contributorName").replace(/\s+/g, " ");
  const consent = form.get("consent") === "true";

  for (const [field, value, label] of [
    ["futureSelf", futureSelf, "your note to your future self"],
    ["ecjWish", ecjWish, "your wish for ECJ"],
    ["memory", memory, "your favourite ECJ memory"],
  ] as const) {
    if (!value) return fail(400, { error: `Please write ${label}.`, field });
    if (value.length > MAX_ANSWER) {
      return fail(400, { error: `Please keep ${label} under ${MAX_ANSWER.toLocaleString("en")} characters.`, field });
    }
  }
  if (!contributorName || contributorName.length > MAX_NAME) {
    return fail(400, { error: "Please add your name or initials (up to 80 characters).", field: "contributorName" });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return fail(500, { error: "Submissions aren't available right now. Please try again later." });

  // Anonymous client: no stored session, no cookies, no user token.
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // Check the campaign before accepting an upload.
  const { data: campaign } = await supabase
    .from("ecj_wrapped_campaigns")
    .select("is_open, deadline")
    .eq("id", "ecj-2026")
    .maybeSingle();
  if (!campaign || !campaign.is_open || (campaign.deadline && new Date() >= new Date(campaign.deadline))) {
    return fail(409, DB_ERRORS.CAMPAIGN_CLOSED[1]);
  }

  let imagePath: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (!(PHOTO_TYPES as readonly string[]).includes(photo.type)) {
      return fail(400, { error: "Photos must be JPG, PNG or WEBP.", field: "photo" });
    }
    if (photo.size > MAX_PHOTO_UPLOAD) {
      return fail(400, { error: "That photo is too large. Please pick one under 4 MB.", field: "photo" });
    }
    const input = Buffer.from(await photo.arrayBuffer());
    if (!looksLikeImage(input)) {
      return fail(400, { error: "That file doesn't look like a photo. Please pick a JPG, PNG or WEBP.", field: "photo" });
    }

    let output: Buffer;
    try {
      // Re-encode: proves it's a real image and drops all metadata (EXIF, GPS).
      output = await sharp(input, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer();
    } catch {
      return fail(400, { error: "We couldn't read that photo. Please try another one.", field: "photo" });
    }

    imagePath = `memories/${crypto.randomUUID()}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from(WRAPPED_BUCKET)
      .upload(imagePath, output, { contentType: "image/jpeg", upsert: false });
    if (uploadError) {
      return fail(502, { error: "Your photo didn't upload. Please try again, or send your memories without it.", field: "photo" });
    }
  }

  const { error } = await supabase.rpc("submit_ecj_wrapped", {
    p_future_self: futureSelf,
    p_ecj_wish: ecjWish,
    p_memory: memory,
    p_contributor_name: contributorName,
    p_image_path: imagePath,
    p_social_media_consent: consent,
  });

  if (error) {
    const known = Object.keys(DB_ERRORS).find((code) => error.message?.includes(code));
    if (known) return fail(DB_ERRORS[known][0], DB_ERRORS[known][1]);
    return fail(502, { error: "Something went wrong while saving. Your answers are still here, so please try again." });
  }

  return Response.json({ ok: true });
}

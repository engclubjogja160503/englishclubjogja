"use client";

import { useEffect, useRef, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { ArrowDown, ArrowLeft, ImagePlus, Loader2, Lock, RefreshCw, Trash2, UserRound } from "lucide-react";
import Footer from "@/components/Footer";
import { DoodleShape, type DoodleKind } from "@/components/ui/doodle-crew-footer";
import { Balloon, FESTIVE_CSS, Garland } from "@/components/wrapped/Festive";
import groupHearts from "@/assets/photos/group-hearts.jpg";
import rooftopSession from "@/assets/photos/rooftop-session.jpg";
import micCircle from "@/assets/photos/mic-circle.jpg";
import {
  MAX_ANSWER,
  MAX_NAME,
  MAX_PHOTO_PICK,
  MAX_PHOTO_UPLOAD,
  PHOTO_ACCEPT,
  PHOTO_TYPES,
  WRAPPED_CAMPAIGN_ID,
  type WrappedCampaign,
  formatWrappedDate,
  isCampaignOpen,
  preparePhoto,
} from "@/lib/wrapped";

/**
 * /2026-wrapped — "A Little Time Capsule of Us".
 *
 * Privacy: this page has no Navbar and never reads the member session. The
 * campaign is read with a cookie-less anonymous client, and answers go to
 * /api/wrapped/submit, which also never sees who is signed in.
 */

type Field = "futureSelf" | "ecjWish" | "memory" | "contributorName" | "photo";
type Phase = "loading" | "open" | "closed" | "done";

let anon: ReturnType<typeof createClient> | null = null;

/** One cookie-less anonymous client per page load (never sees the member session). */
function anonClient() {
  anon ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "ecj-wrapped-anon" },
  });
  return anon;
}

export default function WrappedPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [campaign, setCampaign] = useState<WrappedCampaign | null>(null);

  useEffect(() => {
    let ignore = false;
    anonClient()
      .from("ecj_wrapped_campaigns")
      .select("*")
      .eq("id", WRAPPED_CAMPAIGN_ID)
      .maybeSingle()
      .then(({ data }) => {
        if (ignore) return;
        const c = (data as WrappedCampaign | null) ?? null;
        setCampaign(c);
        setPhase(isCampaignOpen(c) ? "open" : "closed");
      });
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F0E8]">
      <WrappedHeader />
      <main className="flex-1">
        <Hero
          intro={campaign?.intro}
          deadline={phase === "open" ? campaign?.deadline ?? null : null}
          ctaVisible={phase === "open"}
        />
        <Marquee />
        <section id="capsule" className="wr-dots scroll-mt-20 border-t-2 border-[#1A1A1A]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            {phase === "loading" && (
              <div aria-busy="true" className="space-y-6">
                <div className="h-28 rounded-lg bg-[#EDE5D8] animate-pulse" />
                <div className="h-80 rounded-lg bg-[#EDE5D8] animate-pulse" />
              </div>
            )}
            {phase === "closed" && <ClosedNote />}
            {phase === "open" && <CapsuleForm onDone={() => setPhase("done")} onClosed={() => setPhase("closed")} />}
            {phase === "done" && <SuccessNote />}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

/* ───────────────────────── Header ───────────────────────── */

function WrappedHeader() {
  return (
    <header className="sticky top-0 z-40 bg-[#F5F0E8]/95 border-b-2 border-[#1A1A1A]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0" aria-label="English Club Jogja, home">
          <Image src="/images/logo-wordmark.png" alt="English Club Jogja" width={648} height={438} className="h-10 w-auto" preload />
          <span className="hidden sm:inline eyebrow text-[#B4570F] border-l-2 border-[#1A1A1A] pl-3">2026 Wrapped</span>
        </Link>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A1A1A] hover:text-[#D96A15]">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to the club
        </Link>
      </div>
    </header>
  );
}

/* ───────────────────────── Hero ───────────────────────── */

const POLAROIDS: { src: StaticImageData; alt: string; caption: string; r: number; cls: string; tape: string }[] = [
  {
    src: rooftopSession,
    alt: "ECJ members talking in a circle on a rooftop at night",
    caption: "rooftop talks ☾",
    r: -7,
    cls: "left-0 top-8 w-[46%] z-10",
    tape: "-top-3 left-1/2 -translate-x-1/2 -rotate-6",
  },
  {
    src: groupHearts,
    alt: "ECJ members making heart shapes with their hands",
    caption: "us, 2026 ♡",
    r: 5,
    cls: "right-0 top-0 w-[46%] z-30",
    tape: "blue -top-3 right-4 rotate-12",
  },
  {
    src: micCircle,
    alt: "A member holding the microphone during a Saturday session",
    caption: "your turn to talk!",
    r: -2,
    cls: "left-[38%] bottom-0 w-[46%] z-20",
    tape: "cream -top-3 left-6 -rotate-3",
  },
];

const HERO_DOODLES: { kind: DoodleKind; cls: string; twinkle?: boolean }[] = [
  { kind: "star", cls: "-left-3 top-1/3 w-9 text-[#F47B20]", twinkle: true },
  { kind: "sparkle", cls: "-right-2 bottom-24 w-9", twinkle: true },
];

function Hero({ intro, deadline, ctaVisible }: { intro?: string | null; deadline: string | null; ctaVisible: boolean }) {
  const scrollToForm = () => {
    const el = document.getElementById("capsule");
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <section className="wr-paper overflow-hidden relative">
      <style>{FESTIVE_CSS}</style>
      <Garland className="absolute inset-x-0 top-0 h-9 sm:h-12" />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-16 lg:pb-24 grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        <div className="lg:col-span-6 flex flex-col gap-6">
          <p className="eyebrow text-[#B4570F]">English Club Jogja · 2026 Wrapped</p>
          <h1 className="font-display font-extrabold text-[clamp(2.7rem,7.6vw,5.4rem)] leading-[0.9] text-[#1A1A1A] word-rise">
            <span>A</span> <span style={{ animationDelay: "70ms" }}>Little</span>{" "}
            <span style={{ animationDelay: "140ms" }}>Time</span>{" "}
            <span style={{ animationDelay: "210ms" }}>Capsule</span>{" "}
            <span style={{ animationDelay: "280ms" }}>of</span>{" "}
            <span className="relative text-[#F47B20]" style={{ animationDelay: "350ms" }}>
              Us.
              <svg className="wr-underline absolute left-0 -bottom-2 w-full h-3" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength={1} d="M2 8 C25 3 45 11 70 6 S92 4 98 7" />
              </svg>
            </span>
          </h1>
          <p className="font-display font-medium text-[clamp(1.2rem,2.2vw,1.6rem)] leading-snug text-[#2D5FA8] max-w-xl">
            Every conversation, every laugh, every little moment. Let&apos;s keep a piece of 2026 with us.
          </p>
          <div className="space-y-3 text-[17px] leading-relaxed text-[#374151] max-w-[54ch]">
            <p>
              {intro ||
                "A year full of conversations, unexpected friendships, new experiences, and little moments worth remembering."}
            </p>
            <p>
              Whether you joined us for one session or have been part of ECJ for a long time, your story is part of ours.
            </p>
          </div>
          {ctaVisible && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
              <button
                type="button"
                onClick={scrollToForm}
                className="group inline-flex items-center gap-2.5 px-7 py-4 bg-[#F47B20] hover:bg-[#D96A15] text-white text-lg font-semibold rounded-md border-2 border-[#1A1A1A] shadow-[4px_4px_0_#1A1A1A] hover:shadow-[2px_2px_0_#1A1A1A] hover:translate-x-[2px] hover:translate-y-[2px] transition-all"
              >
                Leave Your Memories
                <ArrowDown size={20} className="group-hover:translate-y-0.5 transition-transform" aria-hidden="true" />
              </button>
              <span className="font-hand text-2xl text-[#374151] -rotate-2">
                {deadline ? `open until ${formatWrappedDate(deadline)}` : "takes about 5 minutes ✎"}
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 relative h-[420px] sm:h-[540px] w-full max-w-[560px] mx-auto">
          {POLAROIDS.map((p, i) => (
            <figure
              key={p.caption}
              className={`wr-polaroid wr-settle absolute ${p.cls}`}
              style={{ "--r": `${p.r}deg`, "--r-from": `${p.r * 2}deg`, animationDelay: `${150 + i * 140}ms` } as React.CSSProperties}
            >
              <span className={`wr-tape ${p.tape}`} aria-hidden="true" />
              <div className="relative aspect-square overflow-hidden bg-[#EDE5D8]">
                <Image src={p.src} alt={p.alt} fill sizes="(min-width: 1024px) 280px, 50vw" className="object-cover" placeholder="blur" />
              </div>
              <figcaption className="font-hand text-[22px] sm:text-2xl leading-none text-[#1A1A1A] text-center">{p.caption}</figcaption>
            </figure>
          ))}
          {/* New Year balloons tied to the stack */}
          <Balloon color="#F47B20" className="absolute z-[5] left-[41%] -top-12 w-12 sm:w-14" style={{ "--tilt": "-5deg", "--dur": "6.2s" } as React.CSSProperties} />
          <Balloon color="#FFD166" className="absolute z-[35] left-[22%] bottom-14 w-10 sm:w-12" style={{ "--tilt": "6deg", "--dur": "5.4s", "--delay": "1s" } as React.CSSProperties} />
          {HERO_DOODLES.map((d) => (
            <span key={d.kind} className={`absolute z-40 ${d.cls}`} aria-hidden="true">
              <svg viewBox="-16 -16 32 32" className={`crew-art w-full h-auto ${d.twinkle ? "wr-twinkle" : "wr-drift"}`}>
                <DoodleShape kind={d.kind} />
              </svg>
            </span>
          ))}
          <span className="absolute z-40 bottom-8 left-1 wr-stamp text-[#B4570F] bg-[#F5F0E8]/80">
            ECJ · Vol. 2026
          </span>
        </div>
      </div>
    </section>
  );
}

function Marquee() {
  const line = "every conversation ✦ every laugh ✦ every little moment ✦ see you in 2027 ✦ ";
  return (
    <div className="overflow-hidden border-t-2 border-[#1A1A1A] bg-[#1A1A1A] text-[#F5F0E8] py-3" aria-hidden="true">
      <div className="marquee-track flex w-max whitespace-nowrap font-hand text-2xl">
        <span className="pr-2">{line.repeat(4)}</span>
        <span className="pr-2">{line.repeat(4)}</span>
      </div>
    </div>
  );
}

/* ───────────────────────── Form ───────────────────────── */

const FIELD_ORDER: Field[] = ["futureSelf", "ecjWish", "memory", "photo", "contributorName"];

function CapsuleForm({ onDone, onClosed }: { onDone: () => void; onClosed: () => void }) {
  const [futureSelf, setFutureSelf] = useState("");
  const [ecjWish, setEcjWish] = useState("");
  const [memory, setMemory] = useState("");
  const [contributorName, setContributorName] = useState("");
  const [consent, setConsent] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string; name: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);

  // Free the preview URL when the photo changes or the form unmounts.
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.preview);
  }, [photo]);

  const clearError = (f: Field) => setErrors((e) => (e[f] ? { ...e, [f]: undefined } : e));

  const focusFirstError = (errs: Partial<Record<Field, string>>) => {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (!first) return;
    const el = document.getElementById(`wr-${first}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el instanceof HTMLElement) el.focus({ preventScroll: true });
  };

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    clearError("photo");
    const okType = (PHOTO_TYPES as readonly string[]).includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!okType) {
      setErrors((e) => ({ ...e, photo: "Please pick a JPG, PNG or WEBP photo. (iPhone HEIC photos: take a screenshot of it, or share it as JPG.)" }));
      return;
    }
    if (file.size > MAX_PHOTO_PICK) {
      setErrors((e) => ({ ...e, photo: "That photo is over 15 MB. Please pick a smaller one." }));
      return;
    }
    setPhotoBusy(true);
    try {
      const blob = await preparePhoto(file);
      if (blob.size > MAX_PHOTO_UPLOAD) throw new Error("too big");
      setPhoto({ blob, preview: URL.createObjectURL(blob), name: file.name });
    } catch {
      setErrors((e) => ({ ...e, photo: "We couldn't read that photo. Please try another one." }));
    } finally {
      setPhotoBusy(false);
    }
  }

  function validate() {
    const errs: Partial<Record<Field, string>> = {};
    if (!futureSelf.trim()) errs.futureSelf = "Write a little something to your future self.";
    if (!ecjWish.trim()) errs.ecjWish = "Share one wish for English Club Jogja.";
    if (!memory.trim()) errs.memory = "Tell us about a moment you'll remember.";
    if (!contributorName.trim()) errs.contributorName = "Add your name or initials so we can credit your memory.";
    return errs;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current || photoBusy) return;
    setFormError("");
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError("A few pages are still empty. Fill them in and try again.");
      focusFirstError(errs);
      return;
    }

    sending.current = true;
    setSubmitting(true);
    try {
      const body = new FormData();
      body.set("futureSelf", futureSelf);
      body.set("ecjWish", ecjWish);
      body.set("memory", memory);
      body.set("contributorName", contributorName);
      body.set("consent", consent ? "true" : "false");
      body.set("website", honeypot.current?.value || "");
      if (photo) body.set("photo", new File([photo.blob], "memory.jpg", { type: "image/jpeg" }));

      const res = await fetch("/api/wrapped/submit", { method: "POST", body, credentials: "omit", cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: Field };
      if (res.ok && data.ok) {
        window.scrollTo({ top: document.getElementById("capsule")?.offsetTop ?? 0, behavior: "smooth" });
        onDone();
        return;
      }
      if (res.status === 409) {
        onClosed();
        return;
      }
      const message = data.error || "Something went wrong. Your answers are still here, so please try again.";
      setFormError(message);
      if (data.field) {
        const fieldErrs = { [data.field]: message };
        setErrors(fieldErrs);
        focusFirstError(fieldErrs);
      }
    } catch {
      setFormError("We couldn't reach the server. Check your connection; your answers are still here.");
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-10 sm:gap-14">
      <PrivacyNote />

      {/* Spam trap: hidden from people and screen readers. */}
      <div className="absolute -left-[9999px] w-px h-px overflow-hidden" aria-hidden="true">
        <label>
          Website
          <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <QuestionCard
        no="01"
        tag="Anonymous"
        kicker="A note to my future self"
        question="If you could leave a message for the person you'll become in the future, what would you say?"
        help="Write a little reminder, a wish, a promise, or anything you want your future self to remember about the person you were in 2026."
        tilt="sm:-rotate-[0.6deg]"
        tape="left-10"
      >
        <AnswerBox id="futureSelf" value={futureSelf} onChange={(v) => { setFutureSelf(v); clearError("futureSelf"); }} placeholder="Dear future me..." error={errors.futureSelf} label="Your note to your future self" />
      </QuestionCard>

      <QuestionCard
        no="02"
        tag="Anonymous"
        kicker="A wish for ECJ"
        question="What is one thing you wish for English Club Jogja in the future?"
        help="Maybe it's more meaningful conversations, stronger friendships, bigger opportunities, or simply a community that keeps growing together. Whatever it is, we'd love to hear it."
        tilt="sm:rotate-[0.5deg]"
        tape="right-12 blue"
      >
        <AnswerBox id="ecjWish" value={ecjWish} onChange={(v) => { setEcjWish(v); clearError("ecjWish"); }} placeholder="Dear English Club Jogja, I hope..." error={errors.ecjWish} label="Your wish for English Club Jogja" />
      </QuestionCard>

      <QuestionCard
        no="03"
        tag="Credited"
        kicker="My favourite ECJ memory"
        question="What is your most memorable moment with English Club Jogja in 2026?"
        help="Tell us about a moment that made you smile, laugh, learn something new, or feel like you belong. We'd love to keep these little pieces of our journey as part of ECJ's memory collection."
        tilt="sm:-rotate-[0.4deg]"
        tape="left-1/2 -translate-x-1/2 cream"
      >
        <div className="flex flex-col gap-7">
          <AnswerBox id="memory" value={memory} onChange={(v) => { setMemory(v); clearError("memory"); }} placeholder="One moment I'll never forget is..." error={errors.memory} label="Your favourite ECJ memory" />
          <PhotoPicker photo={photo} busy={photoBusy} error={errors.photo} onPick={pickPhoto} onRemove={() => { setPhoto(null); clearError("photo"); }} />

          <div className="wr-perforation -mx-6 sm:-mx-10" aria-hidden="true" />

          <div className="flex flex-col gap-3">
            <label htmlFor="wr-contributorName" className="font-display font-bold text-xl text-[#1A1A1A] flex items-center gap-2">
              <UserRound size={20} className="text-[#3B7DD8]" aria-hidden="true" />
              How should we credit this memory?
            </label>
            <p id="wr-contributorName-help" className="text-[15px] text-[#4B5563] leading-relaxed">
              You can use your full name or just your initials. This memory may be featured on ECJ&apos;s social media as part of our 2026 memory collection.
            </p>
            <input
              id="wr-contributorName"
              type="text"
              value={contributorName}
              onChange={(e) => { setContributorName(e.target.value); clearError("contributorName"); }}
              maxLength={MAX_NAME}
              autoComplete="off"
              placeholder="Your name or initials..."
              aria-invalid={!!errors.contributorName}
              aria-describedby={`wr-contributorName-help${errors.contributorName ? " wr-contributorName-err" : ""}`}
              className={`w-full sm:max-w-sm px-4 py-3 rounded-md border-2 bg-white text-[#1A1A1A] text-lg placeholder:text-[#9CA3AF] ${errors.contributorName ? "border-[#DC2626]" : "border-[#1A1A1A]"}`}
            />
            {errors.contributorName && <FieldError id="wr-contributorName-err">{errors.contributorName}</FieldError>}
          </div>

          <label className="flex items-start gap-3 p-4 rounded-md bg-[#FFF3EB] border border-[#F6C9A6] cursor-pointer">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 w-5 h-5 shrink-0" />
            <span className="text-[15px] leading-relaxed text-[#374151]">
              I understand that my ECJ memory and uploaded photo may be featured on English Club Jogja&apos;s social media as part of our 2026 memory collection.
              <span className="block mt-1 text-[13px] text-[#6B7280]">Applies to this memory only. Leave it unticked and we&apos;ll keep your memory in the capsule without posting it.</span>
            </span>
          </label>
        </div>
      </QuestionCard>

      <div className="flex flex-col items-center gap-4 text-center pt-2">
        {formError && (
          <p role="alert" className="w-full p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[15px]">
            {formError}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || photoBusy}
          aria-busy={submitting}
          className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-9 py-4 bg-[#F47B20] hover:bg-[#D96A15] disabled:bg-[#F4A867] disabled:cursor-wait text-white text-lg font-semibold rounded-md border-2 border-[#1A1A1A] shadow-[4px_4px_0_#1A1A1A] enabled:hover:shadow-[2px_2px_0_#1A1A1A] enabled:hover:translate-x-[2px] enabled:hover:translate-y-[2px] transition-all"
        >
          {submitting ? (
            <>
              <Loader2 size={20} className="animate-spin" aria-hidden="true" />
              Sealing your capsule...
            </>
          ) : (
            "Save My Little Memories"
          )}
        </button>
        <p className="font-hand text-xl text-[#6B7280]">one tap, and it&apos;s sealed ✉</p>
      </div>
    </form>
  );
}

function PrivacyNote() {
  return (
    <aside className="relative bg-[#FFFBEA] border-2 border-[#1A1A1A] rounded-md p-5 sm:p-6 rotate-[0.4deg] shadow-[3px_3px_0_#1A1A1A]">
      <span className="wr-tape blue -top-3 left-6 -rotate-3" aria-hidden="true" />
      <div className="flex gap-4">
        <Lock size={22} className="text-[#2D5FA8] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="eyebrow text-[#2D5FA8]">Before you start</p>
          <p className="text-[16px] leading-relaxed text-[#1A1A1A]">
            Your first two reflections are completely anonymous. Your member account will not be linked to your answers. Only your ECJ memory submission will include the name or initials you choose to provide.
          </p>
        </div>
      </div>
    </aside>
  );
}

function QuestionCard({
  no,
  tag,
  kicker,
  question,
  help,
  tilt,
  tape,
  children,
}: {
  no: string;
  tag: "Anonymous" | "Credited";
  kicker: string;
  question: string;
  help: string;
  tilt: string;
  tape: string;
  children: React.ReactNode;
}) {
  const anon = tag === "Anonymous";
  return (
    <fieldset className={`relative bg-white border-2 border-[#1A1A1A] rounded-md p-6 sm:p-10 shadow-[6px_6px_0_#1A1A1A] ${tilt} min-w-0`}>
      <span className={`wr-tape -top-3 ${tape}`} aria-hidden="true" />
      <legend className="sr-only">
        Question {no}: {kicker}
      </legend>
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <p className="eyebrow text-[#6B7280]">Question {no}</p>
          <p className="font-hand text-[28px] leading-none text-[#F47B20] mt-1">{kicker}</p>
        </div>
        <span className={`wr-stamp shrink-0 ${anon ? "text-[#2D5FA8]" : "text-[#B4570F]"}`}>
          {anon ? <Lock size={12} aria-hidden="true" /> : <UserRound size={12} aria-hidden="true" />}
          {tag}
        </span>
      </div>
      <div className="flex gap-4 sm:gap-6">
        <span className="hidden sm:block font-display font-extrabold text-6xl leading-none text-[#EDE5D8] select-none" aria-hidden="true">
          {no}
        </span>
        <div className="flex-1 min-w-0 flex flex-col gap-3 mb-6">
          <h2 className="font-display font-bold text-[clamp(1.35rem,3vw,1.75rem)] leading-tight text-[#1A1A1A]">{question}</h2>
          <p className="text-[16px] leading-relaxed text-[#4B5563]">{help}</p>
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function AnswerBox({
  id,
  value,
  onChange,
  placeholder,
  error,
  label,
}: {
  id: Field;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  error?: string;
  label: string;
}) {
  const left = MAX_ANSWER - value.length;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`wr-${id}`} className="sr-only">
        {label}
      </label>
      <textarea
        id={`wr-${id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_ANSWER}
        rows={6}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={`wr-${id}-count${error ? ` wr-${id}-err` : ""}`}
        className={`wr-lined w-full min-h-[200px] rounded-md border-2 text-[17px] text-[#1A1A1A] ${error ? "border-[#DC2626]" : "border-[#D9CDBA]"}`}
      />
      <div className="flex items-start justify-between gap-4">
        {error ? <FieldError id={`wr-${id}-err`}>{error}</FieldError> : <span />}
        <span id={`wr-${id}-count`} className={`eyebrow shrink-0 ${left < 100 ? "text-[#B4570F]" : "text-[#9CA3AF]"}`} aria-live={left < 100 ? "polite" : "off"}>
          {value.length.toLocaleString("en")} / {MAX_ANSWER.toLocaleString("en")}
        </span>
      </div>
    </div>
  );
}

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="text-[14px] text-[#B91C1C] font-medium">
      {children}
    </p>
  );
}

function PhotoPicker({
  photo,
  busy,
  error,
  onPick,
  onRemove,
}: {
  photo: { preview: string; name: string } | null;
  busy: boolean;
  error?: string;
  onPick: (f: File | undefined) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const open = () => input.current?.click();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display font-bold text-lg text-[#1A1A1A]">Add a photo <span className="font-normal text-[#6B7280] text-base">(optional)</span></p>
        <p className="eyebrow text-[#9CA3AF]">JPG · PNG · WEBP</p>
      </div>
      <input
        ref={input}
        id="wr-photo"
        type="file"
        accept={PHOTO_ACCEPT}
        className="sr-only"
        aria-describedby={error ? "wr-photo-err" : undefined}
        onChange={(e) => {
          onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {photo ? (
        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
          <figure className="wr-polaroid relative w-56 -rotate-2">
            <span className="wr-tape cream -top-3 left-1/2 -translate-x-1/2 rotate-2" aria-hidden="true" />
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={photo.preview} alt="Preview of the photo you picked" className="w-full aspect-square object-cover bg-[#EDE5D8]" />
            <figcaption className="font-hand text-xl text-center text-[#1A1A1A]">this one ♡</figcaption>
          </figure>
          <div className="flex gap-2">
            <button type="button" onClick={open} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#F5F0E8] text-sm font-semibold text-[#1A1A1A]">
              <RefreshCw size={16} aria-hidden="true" /> Replace
            </button>
            <button type="button" onClick={onRemove} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border-2 border-[#1A1A1A] bg-white hover:bg-[#FEF2F2] text-sm font-semibold text-[#B91C1C]">
              <Trash2 size={16} aria-hidden="true" /> Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={open}
          disabled={busy}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); onPick(e.dataTransfer.files?.[0]); }}
          className={`flex flex-col items-center justify-center gap-2 w-full py-9 px-4 rounded-md border-2 border-dashed text-center ${dragging ? "border-[#F47B20] bg-[#FFF3EB]" : error ? "border-[#DC2626] bg-[#FFFDF8]" : "border-[#C9BBA4] bg-[#FFFDF8] hover:border-[#F47B20] hover:bg-[#FFF3EB]"}`}
        >
          {busy ? <Loader2 size={28} className="animate-spin text-[#F47B20]" aria-hidden="true" /> : <ImagePlus size={28} className="text-[#F47B20]" aria-hidden="true" />}
          <span className="font-semibold text-[#1A1A1A]">{busy ? "Getting your photo ready..." : "Tap to add a photo of this moment"}</span>
          <span className="text-sm text-[#6B7280]">Up to 15 MB. We shrink it and remove location data before upload.</span>
        </button>
      )}
      {error && <FieldError id="wr-photo-err">{error}</FieldError>}
    </div>
  );
}

/* ───────────────────────── After ───────────────────────── */

const POP_STARS = [
  { dx: "-120px", dy: "-70px", c: "#F47B20" },
  { dx: "110px", dy: "-90px", c: "#3B7DD8" },
  { dx: "-80px", dy: "-130px", c: "#3B7DD8" },
  { dx: "70px", dy: "-140px", c: "#F47B20" },
  { dx: "140px", dy: "-20px", c: "#F47B20" },
  { dx: "-150px", dy: "-10px", c: "#3B7DD8" },
];

function SuccessNote() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="relative bg-white border-2 border-[#1A1A1A] rounded-md px-6 py-12 sm:p-14 shadow-[6px_6px_0_#1A1A1A] text-center flex flex-col items-center gap-5" role="status">
      <span className="wr-tape -top-3 left-1/2 -translate-x-1/2 -rotate-2" aria-hidden="true" />
      <svg viewBox="-170 -170 340 260" className="w-64 h-auto overflow-visible" aria-hidden="true">
        {POP_STARS.map((s, i) => (
          <g key={i} className="wr-pop" style={{ "--dx": s.dx, "--dy": s.dy, animationDelay: `${0.8 + i * 0.06}s` } as React.CSSProperties}>
            <path d="M0 -12 L3.5 -3.5 L12 0 L3.5 3.5 L0 12 L-3.5 3.5 L-12 0 L-3.5 -3.5 Z" fill={s.c} stroke="#1A1A1A" strokeWidth="2" strokeLinejoin="round" />
          </g>
        ))}
        {/* jar */}
        <rect x="-62" y="-40" width="124" height="120" rx="18" fill="#FFF3EB" stroke="#1A1A1A" strokeWidth="3" />
        <rect x="-44" y="-12" width="40" height="34" rx="2" fill="#fff" stroke="#1A1A1A" strokeWidth="2" transform="rotate(-8 -24 5)" />
        <rect x="2" y="2" width="42" height="36" rx="2" fill="#EBF3FD" stroke="#1A1A1A" strokeWidth="2" transform="rotate(7 23 20)" />
        <path d="M-30 52 q8 -10 16 0 q8 10 16 0" fill="none" stroke="#F47B20" strokeWidth="3" strokeLinecap="round" />
        {/* lid */}
        <g className="wr-lid">
          <rect x="-70" y="-62" width="140" height="24" rx="6" fill="#F47B20" stroke="#1A1A1A" strokeWidth="3" />
          <text x="0" y="-45" textAnchor="middle" fontFamily="var(--font-code), monospace" fontSize="11" fill="#1A1A1A">ECJ · 2026</text>
        </g>
      </svg>
      <p className="eyebrow text-[#B4570F]">Sealed · {formatWrappedDate(new Date().toISOString())}</p>
      <h2 ref={heading} tabIndex={-1} className="font-display font-extrabold text-[clamp(1.9rem,5vw,3rem)] leading-[0.95] text-[#1A1A1A] max-w-xl outline-none">
        Your memories are now part of our story!
      </h2>
      <p className="text-[17px] leading-relaxed text-[#374151] max-w-lg">
        Thank you for being a little piece of English Club Jogja&apos;s 2026. Here&apos;s to everything we&apos;ve shared and everything that&apos;s yet to come.
      </p>
      <Link href="/" className="mt-2 inline-flex items-center gap-2 px-6 py-3.5 border-2 border-[#1A1A1A] rounded-md font-semibold text-[#1A1A1A] hover:bg-[#F5F0E8]">
        <ArrowLeft size={18} aria-hidden="true" /> Back to English Club Jogja
      </Link>
    </div>
  );
}

function ClosedNote() {
  return (
    <div className="relative bg-white border-2 border-[#1A1A1A] rounded-md px-6 py-12 sm:p-14 shadow-[6px_6px_0_#1A1A1A] text-center flex flex-col items-center gap-4">
      <span className="wr-tape blue -top-3 left-1/2 -translate-x-1/2 rotate-2" aria-hidden="true" />
      <span className="wr-stamp text-[#B4570F] text-sm">Capsule sealed</span>
      <h2 className="font-display font-extrabold text-[clamp(1.8rem,4.6vw,2.8rem)] leading-[0.98] text-[#1A1A1A] max-w-xl">
        Thank you for being part of our 2026 story. The time capsule is now closed!
      </h2>
      <p className="font-hand text-2xl text-[#6B7280]">see you on Saturday ✦</p>
      <Link href="/" className="mt-2 inline-flex items-center gap-2 px-6 py-3.5 bg-[#F47B20] hover:bg-[#D96A15] text-white border-2 border-[#1A1A1A] rounded-md font-semibold">
        Back to English Club Jogja
      </Link>
    </div>
  );
}

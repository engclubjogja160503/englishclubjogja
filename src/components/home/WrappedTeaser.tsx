"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { Balloon, Confetti, FESTIVE_CSS, Garland } from "@/components/wrapped/Festive";
import { daysUntilNewYear, fetchCampaignStatus, formatWrappedDate, isCampaignOpen } from "@/lib/wrapped";
import groupHearts from "@/assets/photos/group-hearts.jpg";
import rooftopSession from "@/assets/photos/rooftop-session.jpg";

/**
 * Homepage invitation to 2026 Wrapped, New Year party style.
 * Shows only while the campaign is open (ecj_wrapped_campaigns), so closing it
 * from /admin/2026-wrapped removes this section too. Renders nothing until the
 * status is known, so a closed campaign never flashes an invitation.
 */
export default function WrappedTeaser() {
  const [state, setState] = useState<{ open: boolean; deadline: string | null } | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchCampaignStatus().then((c) => {
      if (!ignore) setState({ open: isCampaignOpen(c), deadline: c?.deadline ?? null });
    });
    return () => {
      ignore = true;
    };
  }, []);

  if (!state?.open) return null;

  const days = daysUntilNewYear(2027);
  const chip = state.deadline
    ? `Open until ${formatWrappedDate(state.deadline)}`
    : days > 0
      ? `${days} day${days === 1 ? "" : "s"} to 2027`
      : "Happy 2027!";

  return (
    <section aria-labelledby="wrapped-teaser-title" className="relative overflow-hidden bg-[#1E3A6B] text-[#F5F0E8] border-b-2 border-[#1A1A1A]">
      <style>{FESTIVE_CSS + TEASER_CSS}</style>
      <Garland className="absolute inset-x-0 top-0 h-12 sm:h-16" />
      <Confetti className="hidden sm:block" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-20 sm:pt-24 pb-16 lg:pb-20 grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
        <div className="lg:col-span-7 flex flex-col gap-5 fx-rise">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#F47B20] text-[#1A1A1A] eyebrow font-medium border-2 border-[#1A1A1A]">New</span>
            <span className="inline-flex items-center px-3 py-1 rounded-full border-2 border-[#F5F0E8]/40 eyebrow text-[#FFD166]">{chip}</span>
          </div>
          <p className="eyebrow text-[#F5F0E8]/70">English Club Jogja · 2026 Wrapped</p>
          <h2 id="wrapped-teaser-title" className="font-display font-extrabold text-[clamp(2.4rem,6vw,4.8rem)] leading-[0.9]">
            A little time capsule of <span className="text-[#F47B20]">us.</span>
          </h2>
          <p className="text-lg leading-relaxed text-[#F5F0E8]/85 max-w-[52ch]">
            Before we turn the page to 2027, leave a note for your future self, a wish for ECJ, and your favourite memory of the year.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
            <Link
              href="/2026-wrapped"
              className="group inline-flex items-center gap-2.5 px-7 py-4 bg-[#F47B20] hover:bg-[#FFD166] text-[#1A1A1A] text-lg font-semibold rounded-md border-2 border-[#1A1A1A] shadow-[4px_4px_0_#1A1A1A] hover:shadow-[2px_2px_0_#1A1A1A] hover:translate-x-[2px] hover:translate-y-[2px] transition-all"
            >
              Leave your memories
              <ArrowRight size={20} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
            <span className="inline-flex items-center gap-2 text-sm text-[#F5F0E8]/75">
              <Lock size={14} aria-hidden="true" /> About 5 minutes · first two answers are anonymous
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 relative h-[300px] sm:h-[360px] w-full max-w-[460px] mx-auto" aria-hidden="true">
          <span className="teaser-year absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display font-extrabold leading-none select-none">2026</span>

          <Balloon color="#F47B20" className="absolute left-[2%] -top-4 w-[64px] sm:w-[78px]" style={{ "--tilt": "-6deg", "--dur": "6.5s" } as React.CSSProperties} />
          <Balloon color="#FFD166" className="absolute right-[4%] -top-8 w-[58px] sm:w-[70px]" style={{ "--tilt": "7deg", "--dur": "5.6s", "--delay": "0.8s" } as React.CSSProperties} />
          <Balloon color="#F5F0E8" shine="rgba(59,125,216,0.35)" className="absolute left-0 top-[18%] z-30 w-[40px] sm:w-[48px]" style={{ "--tilt": "4deg", "--dur": "7s", "--delay": "1.4s" } as React.CSSProperties} />

          <figure className="teaser-polaroid absolute left-[12%] top-[22%] w-[46%] -rotate-6 z-10">
            <span className="teaser-tape -top-3 left-1/2 -translate-x-1/2 -rotate-3" />
            <div className="relative aspect-square overflow-hidden bg-[#EDE5D8]">
              <Image src={rooftopSession} alt="" fill sizes="220px" className="object-cover" placeholder="blur" />
            </div>
            <figcaption className="fx-hand text-xl text-[#1A1A1A] text-center py-1.5">rooftop nights</figcaption>
          </figure>
          <figure className="teaser-polaroid absolute right-[6%] top-[34%] w-[44%] rotate-[5deg] z-20">
            <span className="teaser-tape blue -top-3 right-5 rotate-6" />
            <div className="relative aspect-square overflow-hidden bg-[#EDE5D8]">
              <Image src={groupHearts} alt="" fill sizes="220px" className="object-cover" placeholder="blur" />
            </div>
            <figcaption className="fx-hand text-xl text-[#1A1A1A] text-center py-1.5">us, 2026 ♡</figcaption>
          </figure>

          <span className="fx-hand absolute left-0 bottom-0 z-30 text-2xl text-[#FFD166] -rotate-6">2026 → 2027 ✦</span>
        </div>
      </div>
    </section>
  );
}

const TEASER_CSS = `
.fx-hand { font-family: var(--font-hand), "Segoe Print", cursive; }
.teaser-year { font-size: clamp(7rem, 22vw, 12rem); color: transparent; -webkit-text-stroke: 2px rgba(245,240,232,0.16); letter-spacing: -0.04em; }
.teaser-polaroid { background: #fff; padding: 8px 8px 0; border: 1px solid #E2D8C8; box-shadow: 0 16px 30px -14px rgba(0,0,0,0.55); }
.teaser-tape { position: absolute; width: 78px; height: 22px; background: repeating-linear-gradient(45deg, rgba(244,123,32,0.75) 0 8px, rgba(244,123,32,0.55) 8px 16px); }
.teaser-tape.blue { background: repeating-linear-gradient(-45deg, rgba(255,209,102,0.85) 0 8px, rgba(255,209,102,0.65) 8px 16px); }
`;

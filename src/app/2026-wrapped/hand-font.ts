import { Caveat } from "next/font/google";

// Handwritten accent for 2026 Wrapped captions and stickers (public page + admin).
// Declared once here: next/font must not be called twice for the same font.
export const hand = Caveat({ variable: "--font-hand", subsets: ["latin"] });

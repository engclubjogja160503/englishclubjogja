import type { Metadata } from "next";
import { hand } from "./hand-font";
import "./wrapped.css";


export const metadata: Metadata = {
  title: "2026 Wrapped: A Little Time Capsule of Us",
  description:
    "Every conversation, every laugh, every little moment. Leave a note for your future self, a wish for ECJ, and your favourite memory of 2026.",
  openGraph: {
    title: "English Club Jogja 2026 Wrapped",
    description: "A little time capsule of us. Leave your 2026 memories.",
    images: [{ url: "/images/og-image.jpg", width: 1200, height: 630, alt: "English Club Jogja members" }],
  },
  // A seasonal page shared by link; keep it out of search results.
  robots: { index: false, follow: false },
};

export default function WrappedLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${hand.variable} contents`}>{children}</div>;
}

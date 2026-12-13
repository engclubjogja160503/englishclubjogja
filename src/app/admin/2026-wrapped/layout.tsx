import type { Metadata } from "next";
import { hand } from "../../2026-wrapped/hand-font";
import "../../2026-wrapped/wrapped.css";


export const metadata: Metadata = {
  title: "2026 Wrapped · Admin",
  robots: { index: false, follow: false },
};

export default function WrappedAdminLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${hand.variable} contents`}>{children}</div>;
}

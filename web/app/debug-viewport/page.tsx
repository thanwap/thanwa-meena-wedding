import type { Metadata } from "next"
import { ViewportProbe } from "./viewport-probe"

export const metadata: Metadata = {
  title: "Viewport debug",
  robots: { index: false, follow: false },
}

/** Temporary diagnostic page: open it inside LINE's in-app browser to see
    whether the viewport height (and the svh unit) changes while scrolling or
    when the keyboard opens. Safe to delete once the jank is fixed. */
export default function DebugViewportPage() {
  return <ViewportProbe />
}

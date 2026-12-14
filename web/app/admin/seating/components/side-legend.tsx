"use client"

import { SIDE_LABELS, tableTint } from "@/lib/side-colors"
import { useSideColors } from "../lib/side-colors-context"

/** Colour key for the table tints: one swatch per side. */
export function SideLegend() {
  const colors = useSideColors()
  return (
    <div className="text-muted-foreground flex items-center gap-3 text-xs" aria-label="Table colours">
      {(["groom", "bride"] as const).map((side) => (
        <span key={side} className="inline-flex items-center gap-1">
          <span
            className="inline-block size-3 rounded-full border border-black/15"
            style={{ background: tableTint(colors[side]) }}
            aria-hidden
          />
          {SIDE_LABELS[side]}
        </span>
      ))}
    </div>
  )
}

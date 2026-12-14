"use client"

import { useDraggable } from "@dnd-kit/react"
import type { GuestDto } from "../types"
import { guestDisplayName, guestSubtitle } from "../lib/guest-name"
import { SIDE_LABELS, tableTint } from "@/lib/side-colors"
import { useSideColors } from "../lib/side-colors-context"

interface DraggableGuestProps {
  guest: GuestDto
  isSelected: boolean
  onToggleSelect: (id: number) => void
  isSuperAdmin?: boolean
}

export function DraggableGuest({
  guest,
  isSelected,
  onToggleSelect,
  isSuperAdmin = false,
}: DraggableGuestProps) {
  const { ref, isDragging } = useDraggable({
    id: `guest-${guest.id}`,
    data: { type: "guest", guest },
    disabled: !isSuperAdmin,
  })
  const sideColors = useSideColors()

  return (
    <div
      ref={ref}
      className={`flex items-center gap-2 rounded-md border px-2 py-2 text-sm shadow-sm transition-all ${
        isSuperAdmin ? "cursor-grab active:cursor-grabbing" : ""
      } ${isDragging ? "opacity-0" : ""} ${
        isSelected ? "border-blue-400 bg-blue-50" : "border-gray-200 bg-white"
      }`}
    >
      {isSuperAdmin && (
        <button
          onClick={() => onToggleSelect(guest.id)}
          aria-label={isSelected ? "Deselect" : "Select"}
          className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border text-[10px] font-bold transition-colors ${
            isSelected
              ? "border-blue-500 bg-blue-500 text-white"
              : "border-gray-300 text-transparent hover:border-blue-400"
          }`}
        >
          ✓
        </button>
      )}
      {guest.rsvpSide && (
        <span
          className="inline-block size-2.5 flex-shrink-0 rounded-full border border-black/15"
          style={{ background: tableTint(sideColors[guest.rsvpSide]) }}
          title={SIDE_LABELS[guest.rsvpSide]}
          aria-label={SIDE_LABELS[guest.rsvpSide]}
        />
      )}
      <div className="min-w-0">
        <div className="truncate font-medium">{guestDisplayName(guest)}</div>
        {guestSubtitle(guest) && (
          <div className="text-muted-foreground truncate text-xs">
            {guestSubtitle(guest)}
          </div>
        )}
      </div>
    </div>
  )
}

"use client"

import { memo } from "react"
import { useDroppable } from "@dnd-kit/react"
import { RiCloseLine } from "@remixicon/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { GuestDto, WeddingTableDto } from "../types"
import { guestDisplayName, guestTableName } from "../lib/guest-name"
import { tableBackground } from "@/lib/side-colors"
import { zoneTitle } from "@/lib/zone"
import { useSideColors } from "../lib/side-colors-context"

interface DroppableTableProps {
  table: WeddingTableDto
  onUnassignGuest: (guestId: number) => void
  /** Click a guest's name to set their real name (super admin) */
  onEditGuest?: (guest: GuestDto) => void
  onEditTable: (table: WeddingTableDto) => void
  onDeleteTable: (tableId: number) => void
  onClearTable: (tableId: number) => void
  isSuperAdmin?: boolean
  /** Part of the multi-table selection (super admin) */
  selected?: boolean
  /** Matches the toolbar search (table name or a seated guest): shown in amber */
  searchMatch?: boolean
  /** Guests whose name matches the toolbar guest search: marked in the list */
  matchedGuestIds?: ReadonlySet<number>
}

const GUEST_MATCH_CLASS = "rounded-sm bg-amber-300 px-1 font-semibold text-amber-950"

export const DroppableTable = memo(function DroppableTable({
  table,
  onUnassignGuest,
  onEditGuest,
  onEditTable,
  onDeleteTable,
  onClearTable,
  isSuperAdmin = false,
  selected = false,
  searchMatch = false,
  matchedGuestIds,
}: DroppableTableProps) {
  const { ref, isDropTarget } = useDroppable({
    id: `table-${table.id}`,
    data: { type: "table", tableId: table.id },
    disabled: !isSuperAdmin,
  })

  const isFull = table.guests.length >= table.capacity
  const isCircle = table.shape === "circle"
  const sideColors = useSideColors()
  // Drop-target and search highlights take over the fill while they are active.
  const sideBackground =
    isDropTarget || searchMatch ? undefined : tableBackground(table.guests, sideColors)

  return (
    <div
      ref={ref}
      style={sideBackground ? { background: sideBackground } : undefined}
      className={`flex flex-col items-center justify-start border-2 bg-white shadow-md transition-all duration-150 ${
        isCircle
          ? "h-64 w-64 rounded-full p-6"
          : "h-40 w-80 rounded-lg p-4"
      } ${
        isDropTarget && !isFull
          ? "scale-[1.03] border-blue-500 bg-blue-50 shadow-lg"
          : isDropTarget && isFull
            ? "border-red-400 bg-red-50"
            : searchMatch
              ? "border-amber-500 bg-amber-50 shadow-lg"
              : "border-gray-300"
      } ${
        selected
          ? "ring-4 ring-blue-500 ring-offset-2"
          : searchMatch
            ? "ring-4 ring-amber-400/70"
            : ""
      }`}
    >
      <div className="mb-1 flex w-full items-center justify-center gap-1">
        <span className="min-w-0 text-center text-xs font-semibold leading-tight break-words">{table.name}</span>
        <Badge
          variant={isFull ? "destructive" : "secondary"}
          className="ml-1 text-[10px]"
        >
          {table.guests.length}/{table.capacity}
        </Badge>
      </div>
      {table.zoneName && (
        <div className="mb-1 w-full truncate text-center text-[10px] font-medium" title={zoneTitle(table.zoneName)}>
          {zoneTitle(table.zoneName)}
        </div>
      )}

      <div
        className={`w-full flex-1 space-y-0.5 overflow-y-auto ${
          isCircle ? "px-2 text-center" : ""
        }`}
      >
        {table.guests.map((guest) => {
          const guestMatch = matchedGuestIds?.has(guest.id) ?? false
          return isSuperAdmin ? (
            <div
              key={guest.id}
              className={`flex w-full items-center gap-1 ${
                isCircle ? "justify-center" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => onEditGuest?.(guest)}
                className={`min-w-0 cursor-pointer truncate text-[11px] hover:underline ${
                  guestMatch ? GUEST_MATCH_CLASS : "text-muted-foreground hover:text-foreground"
                }`}
                title={
                  guest.label
                    ? `${guest.name} — click to edit the real name`
                    : "Click to set the real name"
                }
              >
                {guestTableName(guest)}
              </button>
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => onUnassignGuest(guest.id)}
                className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 size-4 shrink-0 cursor-pointer"
                title={`Remove ${guestDisplayName(guest)} from this table`}
                aria-label={`Remove ${guestDisplayName(guest)} from this table`}
              >
                <RiCloseLine />
              </Button>
            </div>
          ) : (
            <div
              key={guest.id}
              className={`block w-full truncate text-[11px] ${
                guestMatch ? GUEST_MATCH_CLASS : "text-muted-foreground"
              }`}
              title={guest.label ? guest.name : undefined}
            >
              {guestTableName(guest)}
            </div>
          )
        })}
      </div>

      {isSuperAdmin && (
        <div className="mt-1 flex gap-1">
          <button
            onClick={() => onEditTable(table)}
            className="text-muted-foreground hover:text-foreground cursor-pointer text-[10px]"
          >
            Edit
          </button>
          <span className="text-muted-foreground text-[10px]">·</span>
          {table.guests.length > 0 && (
            <>
              <button
                onClick={() => onClearTable(table.id)}
                className="text-muted-foreground hover:text-orange-500 cursor-pointer text-[10px]"
              >
                Clear
              </button>
              <span className="text-muted-foreground text-[10px]">·</span>
            </>
          )}
          <button
            onClick={() => onDeleteTable(table.id)}
            className="text-muted-foreground hover:text-destructive cursor-pointer text-[10px]"
          >
            Delete
          </button>
        </div>
      )}
    </div>
  )
})

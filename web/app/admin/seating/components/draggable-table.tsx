"use client"

import { memo } from "react"
import { useDraggable } from "@dnd-kit/react"
import { DroppableTable } from "./droppable-table"
import type { GuestDto, WeddingTableDto } from "../types"

interface DraggableTableProps {
  table: WeddingTableDto
  onUnassignGuest: (guestId: number) => void
  onEditGuest?: (guest: GuestDto) => void
  onEditTable: (table: WeddingTableDto) => void
  onDeleteTable: (tableId: number) => void
  onClearTable: (tableId: number) => void
  isSuperAdmin?: boolean
  selected?: boolean
  /** Matches the toolbar search (table name or a seated guest) */
  searchMatch?: boolean
  /** Guests to highlight: their name matches the toolbar guest search */
  matchedGuestIds?: ReadonlySet<number>
  /** Live offset (canvas units) while another selected table is being dragged */
  followOffset?: { x: number; y: number } | null
  /** Shift/⌘ + click toggles this table in the selection */
  onToggleSelect?: (tableId: number) => void
}

export const DraggableTable = memo(function DraggableTable({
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
  followOffset = null,
  onToggleSelect,
}: DraggableTableProps) {
  const { ref, isDragging } = useDraggable({
    id: `move-table-${table.id}`,
    data: { type: "table-move", tableId: table.id },
    disabled: !isSuperAdmin,
  })

  return (
    <div
      ref={ref}
      data-seating-table
      // Keep the canvas "Add table here" menu to empty space only
      onContextMenu={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (!isSuperAdmin || !(e.shiftKey || e.metaKey || e.ctrlKey)) return
        // Ignore clicks on the table's own buttons (edit, delete, unassign…)
        if ((e.target as HTMLElement).closest("button")) return
        e.preventDefault()
        onToggleSelect?.(table.id)
      }}
      style={{
        position: "absolute",
        left: table.positionX,
        top: table.positionY,
        cursor: isSuperAdmin ? "grab" : "default",
        opacity: isDragging ? 0.5 : 1,
        transform: followOffset
          ? `translate(${followOffset.x}px, ${followOffset.y}px)`
          : undefined,
        zIndex: selected ? 1 : undefined,
      }}
    >
      <DroppableTable
        table={table}
        onUnassignGuest={onUnassignGuest}
        onEditGuest={onEditGuest}
        onEditTable={onEditTable}
        onDeleteTable={onDeleteTable}
        onClearTable={onClearTable}
        isSuperAdmin={isSuperAdmin}
        selected={selected}
        searchMatch={searchMatch}
        matchedGuestIds={matchedGuestIds}
      />
    </div>
  )
})

"use client"

import { RiAddLine, RiSubtractLine } from "@remixicon/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CreateTableDialog } from "./create-table-dialog"
import { MAX_ZOOM, MIN_ZOOM } from "./seating-canvas"

interface SeatingToolbarProps {
  totalGuests: number
  assignedGuests: number
  zoom: number
  onZoomIn: () => void
  onZoomOut: () => void
  onZoomReset: () => void
  onCreateTable: (data: {
    name: string
    capacity: number
    shape: string
  }) => void
  isSuperAdmin?: boolean
}

export function SeatingToolbar({
  totalGuests,
  assignedGuests,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onCreateTable,
  isSuperAdmin = false,
}: SeatingToolbarProps) {
  return (
    <div className="flex items-center justify-between border-b px-4 py-3">
      <div className="flex items-center gap-4">
        <h2 className="text-lg font-semibold">Seating Chart</h2>
        <Badge variant="outline">
          {assignedGuests}/{totalGuests} assigned
        </Badge>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={onZoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <RiSubtractLine />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onZoomReset}
            className="w-14 tabular-nums"
            aria-label="Reset zoom"
            title="Reset zoom to 100%"
          >
            {Math.round(zoom * 100)}%
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={onZoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <RiAddLine />
          </Button>
        </div>
        {isSuperAdmin && <CreateTableDialog onCreateTable={onCreateTable} />}
      </div>
    </div>
  )
}

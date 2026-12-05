"use client"

import {
  RiAddLine,
  RiAlignItemBottomLine,
  RiAlignItemHorizontalCenterLine,
  RiAlignItemLeftLine,
  RiAlignItemRightLine,
  RiAlignItemTopLine,
  RiAlignItemVerticalCenterLine,
  RiArrowDownSLine,
  RiLayoutColumnLine,
  RiLayoutGridLine,
  RiLayoutRowLine,
  RiSubtractLine,
} from "@remixicon/react"
import type { ComponentType } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CreateTableDialog } from "./create-table-dialog"
import { MAX_ZOOM, MIN_ZOOM } from "./seating-canvas"

export type ArrangeCommand =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | "distribute-x"
  | "distribute-y"
  | "grid"

type ArrangeItem = {
  command: ArrangeCommand
  label: string
  icon: ComponentType<{ className?: string }>
  min: number
}

const ALIGN_ITEMS: ArrangeItem[] = [
  { command: "left", label: "Align left", icon: RiAlignItemLeftLine, min: 2 },
  { command: "center", label: "Align center", icon: RiAlignItemHorizontalCenterLine, min: 2 },
  { command: "right", label: "Align right", icon: RiAlignItemRightLine, min: 2 },
  { command: "top", label: "Align top", icon: RiAlignItemTopLine, min: 2 },
  { command: "middle", label: "Align middle", icon: RiAlignItemVerticalCenterLine, min: 2 },
  { command: "bottom", label: "Align bottom", icon: RiAlignItemBottomLine, min: 2 },
]

const LAYOUT_ITEMS: ArrangeItem[] = [
  { command: "distribute-x", label: "Distribute horizontally", icon: RiLayoutColumnLine, min: 3 },
  { command: "distribute-y", label: "Distribute vertically", icon: RiLayoutRowLine, min: 3 },
  { command: "grid", label: "Tidy into grid", icon: RiLayoutGridLine, min: 2 },
]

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
  selectedTableCount?: number
  onArrange?: (command: ArrangeCommand) => void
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
  selectedTableCount = 0,
  onArrange,
}: SeatingToolbarProps) {
  const renderItem = (item: ArrangeItem) => {
    const Icon = item.icon
    return (
      <DropdownMenuItem
        key={item.command}
        disabled={selectedTableCount < item.min}
        onClick={() => onArrange?.(item.command)}
      >
        <Icon />
        {item.label}
      </DropdownMenuItem>
    )
  }

  return (
    <div className="flex items-center justify-between border-b px-4 py-3">
      <div className="flex items-center gap-4">
        <h2 className="text-lg font-semibold">Seating Chart</h2>
        <Badge variant="outline">
          {assignedGuests}/{totalGuests} assigned
        </Badge>
      </div>
      <div className="flex items-center gap-4">
        {isSuperAdmin && onArrange && selectedTableCount >= 2 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" />}
              aria-label={`Arrange ${selectedTableCount} selected tables`}
            >
              <RiLayoutGridLine />
              Arrange ({selectedTableCount})
              <RiArrowDownSLine />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Align</DropdownMenuLabel>
                {ALIGN_ITEMS.map(renderItem)}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Layout</DropdownMenuLabel>
                {LAYOUT_ITEMS.map(renderItem)}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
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

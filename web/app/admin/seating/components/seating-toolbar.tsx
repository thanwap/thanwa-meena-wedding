"use client"

import {
  RiAddLine,
  RiMapPin2Line,
  RiAlignItemBottomLine,
  RiCloseLine,
  RiSearchLine,
  RiShapesLine,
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
import { Input } from "@/components/ui/input"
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
import { NO_ZONE_LABEL } from "@/lib/zone"
import type { ZoneDto } from "../../zones/types"
import { SideLegend } from "./side-legend"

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
  totalTables: number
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
  /** Opens the "Add Element" dialog (stage, speaker…) */
  onAddElement?: () => void
  isSuperAdmin?: boolean
  selectedTableCount?: number
  onArrange?: (command: ArrangeCommand) => void
  zones?: ZoneDto[]
  /** Puts the selected tables in a zone; null takes them out */
  onSetZone?: (zone: ZoneDto | null) => void
  tableSearch?: string
  onTableSearchChange?: (value: string) => void
  /** Enter in the table search: go to the next matching table */
  onTableSearchNext?: () => void
  matchedTableCount?: number
  guestSearch?: string
  onGuestSearchChange?: (value: string) => void
  /** Enter in the guest search: go to the next table with a matching guest */
  onGuestSearchNext?: () => void
  /** Seated guests matching the guest search */
  matchedGuestCount?: number
}

export function SeatingToolbar({
  totalTables,
  totalGuests,
  assignedGuests,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onCreateTable,
  onAddElement,
  isSuperAdmin = false,
  selectedTableCount = 0,
  onArrange,
  zones = [],
  onSetZone,
  tableSearch = "",
  onTableSearchChange,
  onTableSearchNext,
  matchedTableCount = 0,
  guestSearch = "",
  onGuestSearchChange,
  onGuestSearchNext,
  matchedGuestCount = 0,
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
          {totalTables} {totalTables === 1 ? "table" : "tables"}
        </Badge>
        <Badge variant="outline">
          {assignedGuests}/{totalGuests} assigned
        </Badge>
        <SideLegend />
        {onTableSearchChange && (
          <SearchBox
            value={tableSearch}
            onChange={onTableSearchChange}
            onNext={onTableSearchNext}
            placeholder="Search tables…"
            label="Search tables by name"
            clearLabel="Clear table search"
            matchCount={matchedTableCount}
          />
        )}
        {onGuestSearchChange && (
          <SearchBox
            value={guestSearch}
            onChange={onGuestSearchChange}
            onNext={onGuestSearchNext}
            placeholder="Search guests…"
            label="Search seated guests by name"
            clearLabel="Clear guest search"
            matchCount={matchedGuestCount}
          />
        )}
      </div>
      <div className="flex items-center gap-4">
        {isSuperAdmin && onSetZone && selectedTableCount >= 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" />}
              aria-label={`Set zone of ${selectedTableCount} selected tables`}
            >
              <RiMapPin2Line />
              Zone ({selectedTableCount})
              <RiArrowDownSLine />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              {zones.length === 0 && (
                <DropdownMenuItem disabled>No zones yet. Add them on the Zones page.</DropdownMenuItem>
              )}
              {zones.map((z) => (
                <DropdownMenuItem key={z.id} onClick={() => onSetZone(z)}>
                  {z.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onSetZone(null)}>{NO_ZONE_LABEL}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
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
        {isSuperAdmin && onAddElement && (
          <Button variant="outline" size="sm" onClick={onAddElement}>
            <RiShapesLine />
            Add Element
          </Button>
        )}
        {isSuperAdmin && <CreateTableDialog onCreateTable={onCreateTable} />}
      </div>
    </div>
  )
}

function SearchBox({
  value,
  onChange,
  onNext,
  placeholder,
  label,
  clearLabel,
  matchCount,
}: {
  value: string
  onChange: (value: string) => void
  onNext?: () => void
  placeholder: string
  label: string
  clearLabel: string
  matchCount: number
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <RiSearchLine className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
        <Input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onChange("")
            if (e.key === "Enter") onNext?.()
          }}
          placeholder={placeholder}
          aria-label={label}
          className="w-44 pr-7 pl-7 [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onChange("")}
            className="absolute top-1/2 right-1 size-5 -translate-y-1/2"
            aria-label={clearLabel}
            title="Clear search"
          >
            <RiCloseLine />
          </Button>
        )}
      </div>
      {value.trim() && (
        <Badge variant={matchCount > 0 ? "secondary" : "destructive"}>
          {matchCount} found
        </Badge>
      )}
    </div>
  )
}

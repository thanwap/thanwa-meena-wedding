"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { RiAddLine } from "@remixicon/react"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { DraggableTable } from "./draggable-table"
import type { WeddingTableDto } from "../types"

export const CANVAS_WIDTH = 4800
export const CANVAS_HEIGHT = 3600
export const MIN_ZOOM = 0.2
export const MAX_ZOOM = 2

export function clampZoom(zoom: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100))
}

interface SeatingCanvasProps {
  tables: WeddingTableDto[]
  zoom: number
  onZoomChange: (updater: (zoom: number) => number) => void
  /** Right-click → "Add table here". Receives the clicked point in canvas units. */
  onAddTableAt: (position: { x: number; y: number }) => void
  onUnassignGuest: (guestId: number) => void
  onEditTable: (table: WeddingTableDto) => void
  onDeleteTable: (tableId: number) => void
  onClearTable: (tableId: number) => void
  isSuperAdmin?: boolean
}

export function SeatingCanvas({
  tables,
  zoom,
  onZoomChange,
  onAddTableAt,
  onUnassignGuest,
  onEditTable,
  onDeleteTable,
  onClearTable,
  isSuperAdmin = false,
}: SeatingCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const prevZoom = useRef(zoom)
  // Point (relative to the scroll container) that should stay fixed while
  // zooming. Set by wheel zoom (cursor position); null = viewport centre.
  const anchor = useRef<{ x: number; y: number } | null>(null)

  // Keep the anchor point over the same canvas spot after the zoom changes
  useLayoutEffect(() => {
    const el = scrollRef.current
    const ratio = zoom / prevZoom.current
    prevZoom.current = zoom
    if (!el || ratio === 1) return

    const ax = anchor.current?.x ?? el.clientWidth / 2
    const ay = anchor.current?.y ?? el.clientHeight / 2
    anchor.current = null
    el.scrollLeft = (el.scrollLeft + ax) * ratio - ax
    el.scrollTop = (el.scrollTop + ay) * ratio - ay
  }, [zoom])

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms around the cursor.
  // Needs a non-passive listener so the browser's page zoom can be prevented.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    function handleWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const rect = el!.getBoundingClientRect()
      anchor.current = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      // Trackpad pinch sends small deltas; a mouse wheel notch sends ~100.
      // Cap it so one notch is a ~28% step instead of a jump.
      const delta = Math.max(-25, Math.min(25, e.deltaY))
      const factor = Math.exp(-delta * 0.01)
      onZoomChange((z) => clampZoom(z * factor))
    }

    el.addEventListener("wheel", handleWheel, { passive: false })
    return () => el.removeEventListener("wheel", handleWheel)
  }, [onZoomChange])

  // Drag on the canvas background to pan (mouse only — touch scrolls natively)
  const [isPanning, setIsPanning] = useState(false)
  const panStart = useRef<{
    x: number
    y: number
    left: number
    top: number
  } | null>(null)

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = scrollRef.current
    if (!el || e.pointerType !== "mouse" || e.button !== 0) return
    // Super admins drag tables themselves — only pan from empty space
    if (isSuperAdmin && (e.target as HTMLElement).closest("[data-seating-table]"))
      return
    // Ignore clicks on the scrollbars
    const rect = el.getBoundingClientRect()
    if (
      e.clientX - rect.left >= el.clientWidth ||
      e.clientY - rect.top >= el.clientHeight
    )
      return

    panStart.current = {
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    }
    el.setPointerCapture(e.pointerId)
    setIsPanning(true)
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = scrollRef.current
    const start = panStart.current
    if (!el || !start) return
    el.scrollLeft = start.left - (e.clientX - start.x)
    el.scrollTop = start.top - (e.clientY - start.y)
  }

  function handlePointerEnd() {
    if (!panStart.current) return
    panStart.current = null
    setIsPanning(false)
  }

  // Canvas point under the cursor at the last right-click
  const contextPoint = useRef({ x: 0, y: 0 })

  function handleContextMenu(e: React.MouseEvent<HTMLDivElement>) {
    const el = scrollRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    contextPoint.current = {
      x: (e.clientX - rect.left + el.scrollLeft) / zoom,
      y: (e.clientY - rect.top + el.scrollTop) / zoom,
    }
  }

  const scroller = (
    <div
      ref={scrollRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`relative flex-1 overflow-auto ${
        isPanning ? "cursor-grabbing select-none" : "cursor-grab"
      }`}
      style={{
        backgroundImage:
          "radial-gradient(circle, #ddd 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      {/* Sizer — the scrollable area follows the zoomed canvas size */}
      <div
        style={{
          width: CANVAS_WIDTH * zoom,
          height: CANVAS_HEIGHT * zoom,
          position: "relative",
        }}
      >
        {/* Canvas in its own coordinate space, visually scaled by zoom */}
        <div
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            position: "absolute",
            left: 0,
            top: 0,
            transform: `scale(${zoom})`,
            transformOrigin: "0 0",
          }}
        >
          {tables.map((table) => (
            <DraggableTable
              key={table.id}
              table={table}
              onUnassignGuest={onUnassignGuest}
              onEditTable={onEditTable}
              onDeleteTable={onDeleteTable}
              onClearTable={onClearTable}
              isSuperAdmin={isSuperAdmin}
            />
          ))}
        </div>
        {tables.length === 0 && (
          <div className="text-muted-foreground flex h-full items-center justify-center">
            <p className="text-sm">Click &quot;Add Table&quot; to get started</p>
          </div>
        )}
      </div>
    </div>
  )

  if (!isSuperAdmin) return scroller

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={scroller}
        onContextMenu={handleContextMenu}
        className="select-auto"
      />
      <ContextMenuContent>
        <ContextMenuItem onClick={() => onAddTableAt(contextPoint.current)}>
          <RiAddLine />
          Add table here
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

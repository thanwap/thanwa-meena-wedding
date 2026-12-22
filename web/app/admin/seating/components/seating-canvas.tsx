"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { RiAddLine, RiShapesLine } from "@remixicon/react"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { DraggableTable } from "./draggable-table"
import { DraggableFloorElement } from "./floor-element"
import type { FloorElementDto, GuestDto, WeddingTableDto } from "../types"
import { rectFromPoints, tablesInRect, type Rect } from "../lib/table-geometry"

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
  /** Non-table shapes (stage, speaker…), drawn under the tables */
  elements?: FloorElementDto[]
  /** Right-click → "Add element here", in canvas units */
  onAddElementAt?: (position: { x: number; y: number }) => void
  onEditElement?: (element: FloorElementDto) => void
  onDeleteElement?: (element: FloorElementDto) => void
  onRotateElement?: (element: FloorElementDto, rotation: number) => void
  /** Filled with a getter for the visible area's centre, in canvas units */
  viewportCenterRef?: React.RefObject<(() => { x: number; y: number }) | null>
  /** Filled with a function that scrolls a canvas point to the middle of the view */
  scrollToPointRef?: React.RefObject<((point: { x: number; y: number }) => void) | null>
  onUnassignGuest: (guestId: number) => void
  onEditGuest?: (guest: GuestDto) => void
  onEditTable: (table: WeddingTableDto) => void
  onDeleteTable: (tableId: number) => void
  onClearTable: (tableId: number) => void
  isSuperAdmin?: boolean
  /** Multi-table selection (super admin) */
  selectedTableIds?: ReadonlySet<number>
  /** Tables matching the toolbar search (by table name or a seated guest) */
  matchedTableIds?: ReadonlySet<number>
  /** Seated guests whose name matches the toolbar guest search */
  matchedGuestIds?: ReadonlySet<number>
  /** Live offset for selected tables that follow the one being dragged */
  followOffset?: { x: number; y: number } | null
  /** The selected table being dragged — it is shown by the drag overlay instead */
  draggingTableId?: number | null
  onToggleSelectTable?: (tableId: number) => void
  /** Shift + drag box on empty space — adds these tables to the selection */
  onSelectTables?: (tableIds: number[]) => void
  /** Plain click on empty space */
  onClearSelection?: () => void
}

const EMPTY_SELECTION: ReadonlySet<number> = new Set()
const EMPTY_ELEMENTS: FloorElementDto[] = []
const noop = () => {}
// Pointer travel (px) below which a press on empty space counts as a click
const CLICK_SLOP = 4

export function SeatingCanvas({
  tables,
  zoom,
  onZoomChange,
  onAddTableAt,
  elements = EMPTY_ELEMENTS,
  onAddElementAt,
  onEditElement = noop,
  onDeleteElement = noop,
  onRotateElement,
  viewportCenterRef,
  scrollToPointRef,
  onUnassignGuest,
  onEditGuest,
  onEditTable,
  onDeleteTable,
  onClearTable,
  isSuperAdmin = false,
  selectedTableIds = EMPTY_SELECTION,
  matchedTableIds = EMPTY_SELECTION,
  matchedGuestIds = EMPTY_SELECTION,
  followOffset = null,
  draggingTableId = null,
  onToggleSelectTable,
  onSelectTables,
  onClearSelection,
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

  useEffect(() => {
    if (!viewportCenterRef) return
    viewportCenterRef.current = () => {
      const el = scrollRef.current
      if (!el) return { x: 0, y: 0 }
      return {
        x: (el.scrollLeft + el.clientWidth / 2) / zoom,
        y: (el.scrollTop + el.clientHeight / 2) / zoom,
      }
    }
  }, [viewportCenterRef, zoom])

  useEffect(() => {
    if (!scrollToPointRef) return
    scrollToPointRef.current = ({ x, y }) => {
      const el = scrollRef.current
      if (!el) return
      el.scrollTo({
        left: x * zoom - el.clientWidth / 2,
        top: y * zoom - el.clientHeight / 2,
        behavior: "smooth",
      })
    }
  }, [scrollToPointRef, zoom])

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

  // Drag on the canvas background to pan (mouse only — touch scrolls natively).
  // Shift + drag on the background draws a selection box instead (super admin).
  const [isPanning, setIsPanning] = useState(false)
  const panStart = useRef<{
    x: number
    y: number
    left: number
    top: number
    moved: boolean
  } | null>(null)
  const marqueeStart = useRef<{ x: number; y: number } | null>(null)
  const [marquee, setMarquee] = useState<Rect | null>(null)

  /** Pointer position in canvas units */
  function toCanvasPoint(el: HTMLDivElement, clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect()
    return {
      x: (clientX - rect.left + el.scrollLeft) / zoom,
      y: (clientY - rect.top + el.scrollTop) / zoom,
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = scrollRef.current
    if (!el || e.pointerType !== "mouse" || e.button !== 0) return
    // Super admins drag tables and elements themselves — only pan from empty space
    if (
      isSuperAdmin &&
      (e.target as HTMLElement).closest("[data-seating-table], [data-seating-element]")
    )
      return
    // Ignore clicks on the scrollbars
    const rect = el.getBoundingClientRect()
    if (
      e.clientX - rect.left >= el.clientWidth ||
      e.clientY - rect.top >= el.clientHeight
    )
      return

    el.setPointerCapture(e.pointerId)

    if (isSuperAdmin && e.shiftKey) {
      const p = toCanvasPoint(el, e.clientX, e.clientY)
      marqueeStart.current = p
      setMarquee({ x: p.x, y: p.y, width: 0, height: 0 })
      return
    }

    panStart.current = {
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
      moved: false,
    }
    setIsPanning(true)
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = scrollRef.current
    if (!el) return

    if (marqueeStart.current) {
      setMarquee(
        rectFromPoints(marqueeStart.current, toCanvasPoint(el, e.clientX, e.clientY)),
      )
      return
    }

    const start = panStart.current
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (Math.abs(dx) > CLICK_SLOP || Math.abs(dy) > CLICK_SLOP) start.moved = true
    el.scrollLeft = start.left - dx
    el.scrollTop = start.top - dy
  }

  function handlePointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (marqueeStart.current) {
      marqueeStart.current = null
      const box = marquee
      setMarquee(null)
      if (e.type === "pointerup" && box && (box.width > 0 || box.height > 0)) {
        const ids = tablesInRect(tables, box)
        if (ids.length > 0) onSelectTables?.(ids)
      }
      return
    }

    const start = panStart.current
    if (!start) return
    panStart.current = null
    setIsPanning(false)
    if (e.type === "pointerup" && !start.moved) onClearSelection?.()
  }

  // Canvas point under the cursor at the last right-click
  const contextPoint = useRef({ x: 0, y: 0 })

  function handleContextMenu(e: React.MouseEvent<HTMLDivElement>) {
    const el = scrollRef.current
    if (!el) return
    contextPoint.current = toCanvasPoint(el, e.clientX, e.clientY)
  }

  const scroller = (
    <div
      ref={scrollRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`relative flex-1 overflow-auto ${
        marquee
          ? "cursor-crosshair select-none"
          : isPanning
            ? "cursor-grabbing select-none"
            : "cursor-grab"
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
          {elements.map((element) => (
            <DraggableFloorElement
              key={element.id}
              element={element}
              isSuperAdmin={isSuperAdmin}
              onEdit={onEditElement}
              onDelete={onDeleteElement}
              onRotate={onRotateElement}
            />
          ))}
          {tables.map((table) => (
            <DraggableTable
              key={table.id}
              table={table}
              onUnassignGuest={onUnassignGuest}
              onEditGuest={onEditGuest}
              onEditTable={onEditTable}
              onDeleteTable={onDeleteTable}
              onClearTable={onClearTable}
              isSuperAdmin={isSuperAdmin}
              selected={selectedTableIds.has(table.id)}
              searchMatch={matchedTableIds.has(table.id)}
              // Only matched tables get the set, so the rest keep their memo
              matchedGuestIds={
                matchedTableIds.has(table.id) ? matchedGuestIds : EMPTY_SELECTION
              }
              followOffset={
                followOffset &&
                selectedTableIds.has(table.id) &&
                table.id !== draggingTableId
                  ? followOffset
                  : null
              }
              onToggleSelect={onToggleSelectTable}
            />
          ))}
          {marquee && (
            <div
              className="pointer-events-none absolute border-blue-500 bg-blue-500/10"
              style={{
                left: marquee.x,
                top: marquee.y,
                width: marquee.width,
                height: marquee.height,
                borderWidth: 1 / zoom,
                borderStyle: "dashed",
              }}
            />
          )}
        </div>
        {tables.length === 0 && elements.length === 0 && (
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
        {onAddElementAt && (
          <ContextMenuItem onClick={() => onAddElementAt(contextPoint.current)}>
            <RiShapesLine />
            Add element here
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

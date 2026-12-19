"use client"

import { memo, useEffect, useRef, useState } from "react"
import { useDraggable } from "@dnd-kit/react"
import type { FloorElementDto } from "../types"
import {
  elementRotation,
  rotatedDownReach,
  rotatedWidth,
  rotationFromPointer,
} from "../lib/floor-element"

// Hover controls (Edit/Delete, rotate knob) linger ~0.4s after the mouse leaves
// the element, so it can travel onto them across a gap or a slanted edge.
const HOVER_REVEAL =
  "invisible transition-[visibility] delay-400 group-hover:visible group-hover:delay-0"

/** How an element looks — shared by the canvas and the drag overlay. */
export function FloorElementShape({
  element,
  rotation = elementRotation(element),
  className = "",
}: {
  element: Pick<FloorElementDto, "label" | "shape" | "width" | "height" | "rotation">
  /** Overrides the element's own rotation (live value while turning it) */
  rotation?: number
  className?: string
}) {
  // The label scales down a little on small shapes (a speaker) so it still fits
  const fontSize = Math.max(10, Math.min(16, Math.min(element.width, element.height) / 4))
  return (
    <div
      style={{ width: element.width, height: element.height, fontSize }}
      className={`relative flex items-center justify-center font-medium leading-tight text-slate-700 ${className}`}
    >
      {/* The shape turns; the label stays upright so it reads like the rest of the chart */}
      <div
        style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined }}
        className={`absolute inset-0 border-2 border-dashed border-slate-400 bg-slate-200/80 ${
          element.shape === "circle" ? "rounded-full" : "rounded-md"
        }`}
      />
      <span
        // Fits the upright label inside what the turned shape covers
        style={{
          maxWidth: Math.max(element.width, rotatedWidth(element.width, element.height, rotation)) - 8,
        }}
        className="relative line-clamp-3 px-1 text-center break-words"
      >
        {element.label}
      </span>
    </div>
  )
}

interface DraggableFloorElementProps {
  element: FloorElementDto
  isSuperAdmin?: boolean
  onEdit: (element: FloorElementDto) => void
  onDelete: (element: FloorElementDto) => void
  /** Rotate handle released on a rectangle */
  onRotate?: (element: FloorElementDto, rotation: number) => void
}

/** Non-table shape on the canvas: super admins drag it, and edit/delete it on hover. */
export const DraggableFloorElement = memo(function DraggableFloorElement({
  element,
  isSuperAdmin = false,
  onEdit,
  onDelete,
  onRotate,
}: DraggableFloorElementProps) {
  const { ref, isDragging } = useDraggable({
    id: `move-element-${element.id}`,
    data: { type: "element-move", elementId: element.id },
    disabled: !isSuperAdmin,
  })
  // Live angle while the rotate handle is held; null = use the saved one
  const [liveRotation, setLiveRotation] = useState<number | null>(null)
  const rotation = liveRotation ?? elementRotation(element)
  const canRotate = isSuperAdmin && element.shape === "rectangle" && onRotate !== undefined
  // Edit/Delete hang right under the shape's centre, overlapping its edge a
  // little so moving the mouse onto them never leaves the hover area
  const barTop =
    element.height / 2 + rotatedDownReach(element.width, element.height, rotation) - 6

  return (
    <div
      ref={ref}
      data-seating-element
      // Keep the canvas "Add … here" menu to empty space only
      onContextMenu={(e) => e.stopPropagation()}
      onDoubleClick={isSuperAdmin ? () => onEdit(element) : undefined}
      className="group"
      style={{
        position: "absolute",
        left: element.positionX,
        top: element.positionY,
        width: element.width,
        height: element.height,
        cursor: isSuperAdmin ? "grab" : "default",
        opacity: isDragging ? 0.5 : 1,
      }}
      title={element.label}
    >
      <FloorElementShape element={element} rotation={rotation} />
      {canRotate && (
        <RotateHandle
          rotation={rotation}
          active={liveRotation !== null}
          onChange={setLiveRotation}
          onCommit={(value) => {
            setLiveRotation(null)
            if (value !== null && value !== elementRotation(element)) onRotate(element, value)
          }}
        />
      )}
      {isSuperAdmin && liveRotation === null && (
        // Under the shape, so it works on small elements too; shown on hover
        <div
          style={{ top: barTop }}
          className={`absolute left-1/2 z-10 -translate-x-1/2 pt-2 ${HOVER_REVEAL}`}
        >
          <div className="flex gap-1 rounded bg-white/90 px-1.5 py-0.5 whitespace-nowrap shadow-sm">
          <button
            type="button"
            onClick={() => onEdit(element)}
            className="text-muted-foreground hover:text-foreground cursor-pointer text-[10px]"
          >
            Edit
          </button>
          <span className="text-muted-foreground text-[10px]">·</span>
          <button
            type="button"
            onClick={() => onDelete(element)}
            className="text-muted-foreground hover:text-destructive cursor-pointer text-[10px]"
          >
            Delete
          </button>
          </div>
        </div>
      )}
    </div>
  )
})

/**
 * Knob above the top edge that turns with the shape. Drag it around the
 * centre to rotate; hold Shift to snap to 15°.
 */
function RotateHandle({
  rotation,
  active,
  onChange,
  onCommit,
}: {
  rotation: number
  active: boolean
  onChange: (rotation: number) => void
  /** Null when the turn was cancelled */
  onCommit: (rotation: number | null) => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const knobRef = useRef<HTMLButtonElement>(null)
  // Latest callbacks for the native listeners below
  const latest = useRef({ onChange, onCommit })
  useEffect(() => {
    latest.current = { onChange, onCommit }
  })

  // Native listeners: the element's drag sensor listens natively too, and a
  // React handler would run after it — too late to keep the press from
  // starting a move instead of a turn.
  useEffect(() => {
    const knob = knobRef.current
    const frame = frameRef.current
    if (!knob || !frame) return
    let value: number | null = null

    const angleAt = (e: PointerEvent) => {
      const box = frame.getBoundingClientRect()
      const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      return rotationFromPointer(center, { x: e.clientX, y: e.clientY }, e.shiftKey)
    }
    function down(e: PointerEvent) {
      if (e.button !== 0) return
      e.stopPropagation()
      e.preventDefault()
      knob!.setPointerCapture(e.pointerId)
      value = angleAt(e)
      latest.current.onChange(value)
    }
    function move(e: PointerEvent) {
      if (value === null) return
      value = angleAt(e)
      latest.current.onChange(value)
    }
    function up(e: PointerEvent) {
      if (value === null) return
      e.stopPropagation()
      const final = e.type === "pointercancel" ? null : angleAt(e)
      value = null
      latest.current.onCommit(final)
    }
    knob.addEventListener("pointerdown", down)
    knob.addEventListener("pointermove", move)
    knob.addEventListener("pointerup", up)
    knob.addEventListener("pointercancel", up)
    return () => {
      knob.removeEventListener("pointerdown", down)
      knob.removeEventListener("pointermove", move)
      knob.removeEventListener("pointerup", up)
      knob.removeEventListener("pointercancel", up)
    }
  }, [])

  const show = active ? "visible" : HOVER_REVEAL
  return (
    // Same box as the shape, turned with it, so the handle stays above its top edge
    <div
      ref={frameRef}
      className="pointer-events-none absolute inset-0"
      style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined }}
    >
      {/* Grab strip from the top edge up to the knob. Always there (invisible),
          so the mouse stays "over the element" on its way to the knob, and the
          whole strip turns the shape — easier to hit than the knob alone. */}
      <button
        ref={knobRef}
        type="button"
        aria-label={`Rotate (now ${rotation}°)`}
        title="Drag to rotate · Shift snaps to 15°"
        className="pointer-events-auto absolute bottom-full left-1/2 h-9 w-7 -translate-x-1/2 cursor-alias touch-none"
      >
        <span
          className={`absolute top-0 left-1/2 size-3.5 -translate-x-1/2 rounded-full border-2 border-slate-500 bg-white shadow-sm ${show}`}
        />
        <span
          className={`absolute top-3.5 bottom-0 left-1/2 w-px -translate-x-1/2 bg-slate-400 ${show}`}
        />
      </button>
      {active && (
        <div
          className="absolute left-1/2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-white tabular-nums"
          style={{ bottom: "calc(100% + 40px)", transform: `translateX(-50%) rotate(${-rotation}deg)` }}
        >
          {rotation}°
        </div>
      )}
    </div>
  )
}

"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { FloorElementDto, FloorElementInput, FloorElementShape } from "../types"
import {
  ELEMENT_LABEL_MAX,
  ELEMENT_SIZE_MAX,
  ELEMENT_SIZE_MIN,
  defaultElementSize,
  elementRotation,
  normalizeRotation,
  validateElementInput,
} from "../lib/floor-element"

interface ElementDialogProps {
  open: boolean
  /** The element being edited; null adds a new one */
  element: FloorElementDto | null
  /** Changes on every opening, so the fields start fresh */
  session: number
  onOpenChange: (open: boolean) => void
  onSubmit: (data: FloorElementInput) => void
}

/** Add / edit a floor element (stage, speaker…). */
export function ElementDialog({ open, element, session, onOpenChange, onSubmit }: ElementDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{element ? "Edit Element" : "Add Element"}</DialogTitle>
          <DialogDescription>
            A shape on the chart that is not a table, e.g. a stage or a speaker.
          </DialogDescription>
        </DialogHeader>
        <ElementForm
          key={session}
          element={element}
          onSubmit={(data) => {
            onSubmit(data)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function ElementForm({
  element,
  onSubmit,
}: {
  element: FloorElementDto | null
  onSubmit: (data: FloorElementInput) => void
}) {
  const initialShape = element?.shape ?? "rectangle"
  const initialSize = element ?? defaultElementSize(initialShape)
  const [label, setLabel] = useState(element?.label ?? "")
  const [shape, setShape] = useState<FloorElementShape>(initialShape)
  const [width, setWidth] = useState(String(initialSize.width))
  const [height, setHeight] = useState(String(initialSize.height))
  const [rotation, setRotation] = useState(String(element ? elementRotation(element) : 0))
  // Size fields follow the shape's default until the user types a size
  const [sizeTouched, setSizeTouched] = useState(element !== null)
  const [error, setError] = useState<string | null>(null)

  function handleShapeChange(value: FloorElementShape) {
    setShape(value)
    if (!sizeTouched) {
      const size = defaultElementSize(value)
      setWidth(String(size.width))
      setHeight(String(size.height))
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const w = Number(width)
    const h = Number(height)
    const problem = validateElementInput(label, w, h)
    if (problem) {
      setError(problem)
      return
    }
    const turn = Number(rotation)
    onSubmit({
      label: label.trim(),
      shape,
      width: Math.round(w),
      height: Math.round(h),
      // Only rectangles turn; an empty field means straight
      rotation: shape === "rectangle" && Number.isFinite(turn) ? normalizeRotation(turn) : 0,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="element-label">Label</Label>
        <Input
          id="element-label"
          placeholder="เช่น เวทีนักร้อง, ลำโพง"
          value={label}
          maxLength={ELEMENT_LABEL_MAX}
          onChange={(e) => setLabel(e.target.value)}
          autoFocus
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="element-shape">Shape</Label>
        <Select
          value={shape}
          onValueChange={(v) => v && handleShapeChange(v as FloorElementShape)}
        >
          <SelectTrigger id="element-shape">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rectangle">Rectangle</SelectItem>
            <SelectItem value="circle">Circle</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="element-width">Width</Label>
          <Input
            id="element-width"
            type="number"
            min={ELEMENT_SIZE_MIN}
            max={ELEMENT_SIZE_MAX}
            value={width}
            onChange={(e) => {
              setSizeTouched(true)
              setWidth(e.target.value)
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="element-height">Height</Label>
          <Input
            id="element-height"
            type="number"
            min={ELEMENT_SIZE_MIN}
            max={ELEMENT_SIZE_MAX}
            value={height}
            onChange={(e) => {
              setSizeTouched(true)
              setHeight(e.target.value)
            }}
          />
        </div>
      </div>
      {shape === "rectangle" && (
        <div className="space-y-2">
          <Label htmlFor="element-rotation">Rotation (°)</Label>
          <Input
            id="element-rotation"
            type="number"
            step={15}
            value={rotation}
            onChange={(e) => setRotation(e.target.value)}
          />
          <p className="text-muted-foreground text-xs">
            Clockwise. You can also drag the round handle above the shape on the chart.
          </p>
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        For scale: a round table is 256 × 256, a head table 320 × 160.
      </p>
      {error && <p className="text-destructive text-sm">{error}</p>}
      <Button type="submit" className="w-full">
        {element ? "Save" : "Add"}
      </Button>
    </form>
  )
}

interface ConfirmDeleteElementDialogProps {
  open: boolean
  element: FloorElementDto | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDeleteElementDialog({
  open,
  element,
  onCancel,
  onConfirm,
}: ConfirmDeleteElementDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete element</DialogTitle>
          <DialogDescription>
            Delete &quot;{element?.label}&quot;? This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

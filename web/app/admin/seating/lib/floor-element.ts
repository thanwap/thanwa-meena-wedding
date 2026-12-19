import type { FloorElementShape } from "../types"

// Keep in step with SeatingController (MaxElementLabelLength, Min/MaxElementSize)
export const ELEMENT_LABEL_MAX = 100
export const ELEMENT_SIZE_MIN = 40
export const ELEMENT_SIZE_MAX = 2000

/** Default footprint in canvas units: a speaker-sized circle, a stage-sized rectangle */
export function defaultElementSize(shape: FloorElementShape) {
  return shape === "circle" ? { width: 120, height: 120 } : { width: 400, height: 160 }
}

/** Error message for the element form, or null when it can be saved. */
export function validateElementInput(label: string, width: number, height: number): string | null {
  const trimmed = label.trim()
  if (!trimmed) return "Label is required"
  if (trimmed.length > ELEMENT_LABEL_MAX) return `Label must be at most ${ELEMENT_LABEL_MAX} characters`
  for (const size of [width, height]) {
    if (!Number.isFinite(size) || size < ELEMENT_SIZE_MIN || size > ELEMENT_SIZE_MAX)
      return `Width and height must be between ${ELEMENT_SIZE_MIN} and ${ELEMENT_SIZE_MAX}`
  }
  return null
}

/** Top-left corner that centres a width×height box on `center`, kept on the canvas. */
export function centeredPosition(
  center: { x: number; y: number },
  width: number,
  height: number,
) {
  return {
    positionX: Math.max(0, Math.round(center.x - width / 2)),
    positionY: Math.max(0, Math.round(center.y - height / 2)),
  }
}

/** Whole degrees in 0–359 (-90 → 270, 450 → 90). Matches SeatingService.NormalizeRotation. */
export function normalizeRotation(degrees: number) {
  return ((Math.round(degrees) % 360) + 360) % 360
}

/** Rotation an element is drawn with: rectangles only. */
export function elementRotation(element: { shape: FloorElementShape; rotation?: number }) {
  return element.shape === "rectangle" ? normalizeRotation(element.rotation ?? 0) : 0
}

/**
 * Angle (degrees clockwise from "up") of a pointer around a centre — what the
 * rotate handle above the element turns it to. Shift snaps to 15°; otherwise it
 * clicks onto a right angle within 4° so straight is easy to hit.
 */
export function rotationFromPointer(
  center: { x: number; y: number },
  pointer: { x: number; y: number },
  snap15 = false,
) {
  const raw = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI + 90
  if (snap15) return normalizeRotation(Math.round(raw / 15) * 15)
  const nearestRight = Math.round(raw / 90) * 90
  return normalizeRotation(Math.abs(raw - nearestRight) <= 4 ? nearestRight : raw)
}

/** Width of the box a width×height rectangle covers once rotated. */
export function rotatedWidth(width: number, height: number, degrees: number) {
  const r = (degrees * Math.PI) / 180
  return Math.abs(width * Math.cos(r)) + Math.abs(height * Math.sin(r))
}

/**
 * How far straight down from its centre a rotated width×height rectangle
 * reaches — where something placed under it touches its edge.
 */
export function rotatedDownReach(width: number, height: number, degrees: number) {
  const r = (degrees * Math.PI) / 180
  const sin = Math.abs(Math.sin(r))
  const cos = Math.abs(Math.cos(r))
  return Math.min(
    sin > 1e-9 ? width / 2 / sin : Infinity,
    cos > 1e-9 ? height / 2 / cos : Infinity,
  )
}

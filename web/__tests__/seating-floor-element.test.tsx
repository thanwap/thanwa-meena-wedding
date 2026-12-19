import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import {
  centeredPosition,
  defaultElementSize,
  elementRotation,
  normalizeRotation,
  rotatedDownReach,
  rotationFromPointer,
  validateElementInput,
} from "../app/admin/seating/lib/floor-element"
import { ElementDialog } from "../app/admin/seating/components/element-dialog"
import { FloorElementShape } from "../app/admin/seating/components/floor-element"
import type { FloorElementDto } from "../app/admin/seating/types"

describe("validateElementInput", () => {
  it("accepts a label and a size in range", () => {
    expect(validateElementInput(" เวทีนักร้อง ", 400, 160)).toBeNull()
  })

  it("needs a label", () => {
    expect(validateElementInput("   ", 100, 100)).toMatch(/required/)
  })

  it("rejects sizes outside 40–2000 and non-numbers", () => {
    expect(validateElementInput("ลำโพง", 39, 100)).toMatch(/between/)
    expect(validateElementInput("ลำโพง", 100, 2001)).toMatch(/between/)
    expect(validateElementInput("ลำโพง", Number(""), 100)).toMatch(/between/) // empty field
    expect(validateElementInput("ลำโพง", NaN, 100)).toMatch(/between/)
  })
})

describe("centeredPosition", () => {
  it("centres the box on the point and keeps it on the canvas", () => {
    expect(centeredPosition({ x: 500, y: 400 }, 200, 100)).toEqual({ positionX: 400, positionY: 350 })
    expect(centeredPosition({ x: 10, y: 10 }, 200, 100)).toEqual({ positionX: 0, positionY: 0 })
  })
})

describe("FloorElementShape", () => {
  it("draws the label at the element's size, round for circles", () => {
    render(
      <FloorElementShape element={{ label: "ลำโพง", shape: "circle", width: 120, height: 90 }} />,
    )
    const box = screen.getByText("ลำโพง").parentElement!
    expect(box.style.width).toBe("120px")
    expect(box.style.height).toBe("90px")
    expect((box.firstElementChild as HTMLElement).className).toContain("rounded-full")
  })

  it("turns a rectangle's outline but keeps the label upright", () => {
    render(
      <FloorElementShape
        element={{ label: "บาร์", shape: "rectangle", width: 300, height: 80, rotation: 90 }}
      />,
    )
    const label = screen.getByText("บาร์")
    const outline = label.parentElement!.firstElementChild as HTMLElement
    expect(outline.style.transform).toBe("rotate(90deg)")
    expect(label.style.transform).toBe("")
  })
})

describe("ElementDialog", () => {
  it("adds an element with the shape's default size", () => {
    const onSubmit = vi.fn()
    render(
      <ElementDialog open session={1} element={null} onOpenChange={() => {}} onSubmit={onSubmit} />,
    )
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "  เวทีนักร้อง " } })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(onSubmit).toHaveBeenCalledWith({
      label: "เวทีนักร้อง",
      shape: "rectangle",
      ...defaultElementSize("rectangle"),
      rotation: 0,
    })
  })

  it("shows an error and does not submit without a label", () => {
    const onSubmit = vi.fn()
    render(
      <ElementDialog open session={1} element={null} onOpenChange={() => {}} onSubmit={onSubmit} />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/Label is required/)).toBeTruthy()
  })

  it("edits an existing element, starting from its values", () => {
    const element: FloorElementDto = {
      id: 7, label: "ลำโพง", shape: "circle", positionX: 0, positionY: 0, width: 90, height: 90,
    }
    const onSubmit = vi.fn()
    render(
      <ElementDialog open session={1} element={element} onOpenChange={() => {}} onSubmit={onSubmit} />,
    )
    expect((screen.getByLabelText("Label") as HTMLInputElement).value).toBe("ลำโพง")
    fireEvent.change(screen.getByLabelText("Width"), { target: { value: "150" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(onSubmit).toHaveBeenCalledWith({ label: "ลำโพง", shape: "circle", width: 150, height: 90, rotation: 0 })
    // Circles do not turn, so there is no rotation field
    expect(screen.queryByLabelText("Rotation (°)")).toBeNull()
  })

  it("rotates a rectangle from the dialog, wrapping the angle", () => {
    const element: FloorElementDto = {
      id: 8, label: "บาร์", shape: "rectangle", positionX: 0, positionY: 0, width: 300, height: 80, rotation: 90,
    }
    const onSubmit = vi.fn()
    render(
      <ElementDialog open session={1} element={element} onOpenChange={() => {}} onSubmit={onSubmit} />,
    )
    const field = screen.getByLabelText("Rotation (°)") as HTMLInputElement
    expect(field.value).toBe("90")
    fireEvent.change(field, { target: { value: "-45" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ rotation: 315 }))
  })
})

describe("rotation helpers", () => {
  it("normalizes to whole degrees in 0–359", () => {
    expect([0, 45.4, -90, 450, 360].map(normalizeRotation)).toEqual([0, 45, 270, 90, 0])
  })

  it("only rectangles keep a rotation", () => {
    expect(elementRotation({ shape: "rectangle", rotation: 30 })).toBe(30)
    expect(elementRotation({ shape: "circle", rotation: 30 })).toBe(0)
    expect(elementRotation({ shape: "rectangle" })).toBe(0)
  })

  it("reads the handle angle clockwise from up, snapping near right angles", () => {
    const c = { x: 100, y: 100 }
    expect(rotationFromPointer(c, { x: 100, y: 0 })).toBe(0) // straight up
    expect(rotationFromPointer(c, { x: 200, y: 100 })).toBe(90) // right
    expect(rotationFromPointer(c, { x: 0, y: 100 })).toBe(270) // left
    expect(rotationFromPointer(c, { x: 200, y: 97 })).toBe(90) // within 4° → clicks to 90
    expect(rotationFromPointer(c, { x: 200, y: 0 })).toBe(45)
    // Shift: 15° steps
    expect(rotationFromPointer(c, { x: 200, y: 50 }, true)).toBe(60) // raw ≈ 63.4°
  })

  it("measures how far down from the centre a rotated rectangle reaches", () => {
    expect(rotatedDownReach(400, 100, 0)).toBeCloseTo(50)
    expect(rotatedDownReach(400, 100, 90)).toBeCloseTo(200)
    expect(rotatedDownReach(400, 100, 30)).toBeCloseTo(50 / Math.cos(Math.PI / 6))
  })
})

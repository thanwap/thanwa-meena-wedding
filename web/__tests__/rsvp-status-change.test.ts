import { describe, expect, it } from "vitest"
import { planStatusChange } from "@/app/admin/rsvps/lib/status-change"
import type { RsvpDto } from "@/app/admin/rsvps/actions"

const rsvp = (id: number, status: RsvpDto["status"], guestCount: number, attending = true): RsvpDto => ({
  id,
  name: `R${id}`,
  status,
  guestCount,
  attending,
  dietary: null,
  message: null,
  createdAt: "",
  updatedAt: "",
})

describe("planStatusChange", () => {
  const picked = [rsvp(1, "pending", 2), rsvp(2, "cancelled", 3), rsvp(3, "confirmed", 1), rsvp(4, "pending", 4, false)]

  it("cancel skips RSVPs that are already cancelled and counts only attending guests", () => {
    expect(planStatusChange(picked, "cancel")).toEqual({
      change: "cancel",
      ids: [1, 3, 4],
      names: ["R1", "R3", "R4"],
      guests: 3,
    })
  })

  it("restore takes only cancelled RSVPs", () => {
    expect(planStatusChange(picked, "restore")).toEqual({ change: "restore", ids: [2], names: ["R2"], guests: 3 })
  })

  it("is empty when nothing matches", () => {
    expect(planStatusChange([rsvp(1, "pending", 2)], "restore").ids).toEqual([])
  })
})

import type { RsvpDto } from "../actions"

/** Cancel frees the party's seats; restore brings an RSVP back as pending with unassigned guests. */
export type StatusChange = "cancel" | "restore"

export interface StatusChangePlan {
  change: StatusChange
  ids: number[]
  names: string[]
  /** Guests removed from the seating chart (cancel) or recreated unassigned (restore). */
  guests: number
}

/** Which of the picked RSVPs the change applies to: cancel skips cancelled ones, restore only takes them. */
export function planStatusChange(rsvps: RsvpDto[], change: StatusChange): StatusChangePlan {
  const targets = rsvps.filter((r) => (r.status === "cancelled") === (change === "restore"))
  return {
    change,
    ids: targets.map((r) => r.id),
    names: targets.map((r) => r.name),
    guests: targets.filter((r) => r.attending).reduce((sum, r) => sum + r.guestCount, 0),
  }
}

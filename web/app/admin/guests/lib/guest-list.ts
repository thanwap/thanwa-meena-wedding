import { matchesGuestSearch } from "../../seating/lib/guest-name"

export interface GuestListItem {
  id: number
  rsvpId: number
  tableId: number | null
  name: string
  label: string | null
  sortOrder: number
  rsvpName: string
  rsvpStatus: string
  dietary: string | null
  tableName: string | null
}

export type TableFilter = "all" | "unassigned" | number

export function filterGuests(
  guests: GuestListItem[],
  { search, table }: { search: string; table: TableFilter },
): GuestListItem[] {
  return guests.filter(
    (g) =>
      (table === "all" ||
        (table === "unassigned" ? g.tableId === null : g.tableId === table)) &&
      matchesGuestSearch(g, search),
  )
}

export function guestStats(guests: GuestListItem[]) {
  const seated = guests.filter((g) => g.tableId !== null).length
  return { total: guests.length, seated, unassigned: guests.length - seated }
}

export interface Party {
  rsvpId: number
  rsvpName: string
  size: number
}

export function partiesOf(guests: GuestListItem[]): Party[] {
  const byId = new Map<number, Party>()
  for (const g of guests) {
    const p = byId.get(g.rsvpId)
    if (p) p.size++
    else byId.set(g.rsvpId, { rsvpId: g.rsvpId, rsvpName: g.rsvpName, size: 1 })
  }
  return [...byId.values()].sort((a, b) => a.rsvpName.localeCompare(b.rsvpName, "th"))
}

/** Seats free at a table if the guests in `moving` were taken off it first. */
export function tableSeatsLeft(
  table: { id: number; capacity: number },
  guests: GuestListItem[],
  moving: number[],
): number {
  const movingSet = new Set(moving)
  const seated = guests.filter((g) => g.tableId === table.id && !movingSet.has(g.id)).length
  return table.capacity - seated
}

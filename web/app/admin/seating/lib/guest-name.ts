// A guest row keeps its generated name ("จอย (ผู้ติดตามคนที่ 1)") so it is clear whose
// companion it is; an admin can add a label with the person's real name.

interface NamedGuest {
  name: string
  label: string | null
  rsvpName: string
}

interface OrderedGuest extends NamedGuest {
  /** 1 = the RSVP's own guest, higher = a companion */
  sortOrder: number
}

export function guestDisplayName(g: NamedGuest): string {
  return g.label?.trim() || g.name
}

/**
 * One-line name for the guest lists inside a table: a labelled companion keeps
 * whose companion it is, e.g. "test123 (ผู้ติดตามของ aaaa)".
 */
export function guestTableName(g: OrderedGuest): string {
  const label = g.label?.trim()
  if (!label) return g.name
  return g.sortOrder > 1 ? `${label} (ผู้ติดตามของ ${g.rsvpName})` : label
}

/** Second line under the display name: the generated name when labelled, else the party. */
export function guestSubtitle(g: NamedGuest): string | null {
  if (g.label?.trim()) return g.name
  return g.name !== g.rsvpName ? g.rsvpName : null
}

export function matchesGuestSearch(g: NamedGuest, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [g.name, g.label ?? "", g.rsvpName].some((s) => s.toLowerCase().includes(q))
}

/** Same order as the API: grouped by party (RSVP), owner first then companions. Returns a new array. */
export function sortByParty<T extends { rsvpId: number; sortOrder: number }>(guests: T[]): T[] {
  return [...guests].sort((a, b) => a.rsvpId - b.rsvpId || a.sortOrder - b.sortOrder)
}

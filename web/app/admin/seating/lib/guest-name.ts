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
 * One-line name for the guest lists inside a table. A labelled guest keeps the RSVP
 * name visible, since companions refer to the party by it:
 * owner "จอยลดา ใจดี (จอย)", companion "test123 (ผู้ติดตามของ จอย)".
 */
export function guestTableName(g: OrderedGuest): string {
  const label = g.label?.trim()
  if (!label) return g.name
  if (g.sortOrder > 1) return `${label} (ผู้ติดตามของ ${g.rsvpName})`
  return containsWords(label, g.rsvpName) ? label : `${label} (${g.rsvpName})`
}

/**
 * Whether `text` holds `words` as whole space-separated words, ignoring case.
 * Thai has no spaces inside a name, so a plain substring check would wrongly
 * treat "จอยลดา" as containing "จอย".
 */
function containsWords(text: string, words: string): boolean {
  const norm = (s: string) => ` ${s.trim().toLowerCase().split(/\s+/).join(" ")} `
  return norm(words).trim() !== "" && norm(text).includes(norm(words))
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

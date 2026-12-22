/** Lower-cased, trimmed text used to compare table names with a search query. */
function normalize(text: string) {
  return text.trim().toLocaleLowerCase()
}

/**
 * True when the table name contains the query, ignoring case and surrounding
 * spaces. An empty query matches nothing, so no table is highlighted.
 */
export function tableMatchesSearch(name: string, query: string) {
  const q = normalize(query)
  if (!q) return false
  return normalize(name).includes(q)
}

/**
 * True when the guest's name or the real name an admin gave them (label)
 * contains the query, ignoring case and surrounding spaces. An empty query
 * matches nobody, so no guest is highlighted.
 */
export function guestMatchesSearch(
  guest: { name: string; label: string | null },
  query: string,
) {
  const q = normalize(query)
  if (!q) return false
  return [guest.name, guest.label ?? ""].some((s) => normalize(s).includes(q))
}

/**
 * The match after `currentId` in natural name order ("2" before "10"), going
 * back to the first after the last. Starts at the first when nothing is
 * current; null when there are no matches.
 */
export function nextTableMatch<T extends { id: number; name: string }>(
  matches: T[],
  currentId: number | null,
): T | null {
  const sorted = [...matches].sort(
    (a, b) => a.name.localeCompare(b.name, "th", { numeric: true }) || a.id - b.id,
  )
  const index = sorted.findIndex((t) => t.id === currentId)
  return sorted[(index + 1) % sorted.length] ?? null
}

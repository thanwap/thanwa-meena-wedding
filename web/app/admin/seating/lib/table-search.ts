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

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

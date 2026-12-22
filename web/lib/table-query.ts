/** Two letters, or a single digit: that is a whole table number. */
export function canSearchTable(query: string): boolean {
  const q = query.trim()
  return q.length >= 2 || /^[0-9]$/.test(q)
}

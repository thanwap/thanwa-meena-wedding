"use client"

import { useState, useEffect, useRef, useTransition } from "react"
import { canSearchTable } from "@/lib/table-query"
import { zoneTitle } from "@/lib/zone"
import { searchTable } from "./actions"

interface TableSearchResult {
  tableName: string
  guests: string[]
  zoneName?: string | null
  zoneDirections?: string | null
}

interface GuestSearchResult {
  /** null when the search matched the table itself */
  guestName: string | null
  table: TableSearchResult | null
}

interface ResultCard {
  names: string[]
  table: TableSearchResult | null
}

/** One card per table: a party sitting together would otherwise repeat the same guest list. */
function groupByTable(results: GuestSearchResult[]): ResultCard[] {
  const cards = new Map<string, ResultCard>()
  for (const { guestName, table } of results) {
    const key = JSON.stringify(table)
    const card = cards.get(key) ?? { names: [], table }
    if (guestName) card.names.push(guestName)
    cards.set(key, card)
  }
  return [...cards.values()]
}

/** Admins may already have typed "โต๊ะ" in the table's name. */
function tableTitle(name: string): string {
  return name.startsWith("โต๊ะ") ? name : `โต๊ะ ${name}`
}

export function TableSearch() {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<GuestSearchResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [hasSearched, setHasSearched] = useState(false)
  // Results already fetched this visit, by trimmed query: typing back to an earlier
  // query doesn't spend another request against the rate limit
  const cache = useRef(new Map<string, GuestSearchResult[]>())

  useEffect(() => {
    const q = query.trim()
    if (!canSearchTable(q)) return
    // Set once the query changes, so a slow answer never replaces newer content
    let stale = false
    const timer = setTimeout(() => {
      const cached = cache.current.get(q)
      if (cached) {
        setResults(cached)
        setError(null)
        setHasSearched(true)
        return
      }
      startTransition(async () => {
        setError(null)
        // The action call itself rejects when the guest's connection drops
        const res = await searchTable(q).catch(() => ({
          error: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่",
        }))
        if ("results" in res) cache.current.set(q, res.results)
        if (stale) return
        setHasSearched(true)
        if ("error" in res) {
          setError(res.error)
          setResults(null)
        } else {
          setResults(res.results)
          setError(null)
        }
      })
    }, 600)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])

  return (
    <div>
      {/* Search Input */}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            const val = e.target.value
            setQuery(val)
            if (!canSearchTable(val)) {
              setResults(null)
              setHasSearched(false)
              setError(null)
            }
          }}
          placeholder="พิมพ์ชื่อแขก หรือชื่อ/เลขโต๊ะ..."
          className="rsvp-input w-full"
          autoComplete="off"
          autoFocus
        />
        {isPending && canSearchTable(query) && (
          <span
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-[family-name:var(--font-thai)] text-[13px] tracking-[0.02em]"
            style={{ color: "var(--c-muted)" }}
          >
            กำลังค้นหา...
          </span>
        )}
      </div>

      {/* Error */}
      {error && (
        <p
          className="mt-4 text-center font-[family-name:var(--font-thai)] text-base"
          style={{ color: "var(--c-blush-deep)" }}
        >
          {error}
        </p>
      )}

      {/* No results */}
      {hasSearched && results && results.length === 0 && (
        <div
          className="mt-6 space-y-1 text-center font-[family-name:var(--font-thai)] text-base"
          style={{ color: "var(--c-muted)" }}
        >
          <p style={{ color: "var(--c-ink)" }}>ไม่พบชื่อหรือโต๊ะนี้</p>
          <p>ลองค้นด้วยชื่อเล่น หรือชื่อคนที่ลงทะเบียนให้</p>
          <p>ถ้ายังไม่พบ กรุณาติดต่อผู้ดูแลโต๊ะ</p>
        </div>
      )}

      {/* Results */}
      {results && results.length > 0 && (
        <div className="mt-6 space-y-4">
          {groupByTable(results).map((result, i) => (
            <div
              key={i}
              className="rounded-sm border p-5"
              style={{
                borderColor: "var(--c-sage-light)",
                background: "rgba(255,255,255,0.6)",
              }}
            >
              {/* Matching guests */}
              {result.names.length > 0 && (
                <p
                  className="mb-3 font-[family-name:var(--font-thai)] text-base font-normal"
                  style={{ color: "var(--c-ink)" }}
                >
                  {result.names.join(", ")}
                </p>
              )}

              {result.table ? (
                <>
                  {/* Table name */}
                  <p
                    className="font-[family-name:var(--font-display)] text-2xl font-bold"
                    style={{ color: "var(--c-blush-deep)" }}
                  >
                    {tableTitle(result.table.tableName)}
                    {result.table.zoneName && ` · ${zoneTitle(result.table.zoneName)}`}
                  </p>
                  {result.table.zoneDirections && (
                    <p
                      className="mt-1 font-[family-name:var(--font-thai)] text-base"
                      style={{ color: "var(--c-ink)" }}
                    >
                      {result.table.zoneDirections}
                    </p>
                  )}

                  {/* Divider line */}
                  <div
                    className="my-3"
                    style={{
                      height: 1,
                      background: "var(--c-blush-deep)",
                      opacity: 0.6,
                    }}
                  />

                  {/* Tablemates */}
                  <p
                    className="mb-2 font-[family-name:var(--font-thai)] text-[13px] tracking-[0.02em]"
                    style={{ color: "var(--c-muted)" }}
                  >
                    {result.table.guests.length > 0 ? "ผู้ร่วมโต๊ะ" : "ยังไม่มีแขกโต๊ะนี้"}
                  </p>
                  <ul className="space-y-1">
                    {result.table.guests.map((name, j) => (
                      <li
                        key={j}
                        className="font-[family-name:var(--font-thai)] text-base"
                        style={{
                          color:
                            result.names.includes(name)
                              ? "var(--c-sage)"
                              : "var(--c-ink-2)",
                        }}
                      >
                        {result.names.includes(name) ? `● ${name}` : name}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p
                  className="-mt-1 font-[family-name:var(--font-thai)] text-base"
                  style={{ color: "var(--c-muted)" }}
                >
                  ยังไม่ได้จัดโต๊ะ กรุณาติดต่อผู้ดูแลโต๊ะ
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

import { zoneTitle } from "@/lib/zone"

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
  /** Zone of the guest's table */
  zoneName?: string | null
  /** Guests in this guest's party; 1 means it cannot be removed (delete the RSVP instead). */
  partySize: number
}

export interface GuestStats {
  total: number
  seated: number
  unassigned: number
}

export interface TableSeats {
  id: number
  name: string
  capacity: number
  seated: number
  zoneName?: string | null
}

/** "5 · โซน A", or just the table's name when it has no zone. */
export function tableLabel(table: Pick<TableSeats, "name" | "zoneName">): string {
  return table.zoneName ? `${table.name} · ${zoneTitle(table.zoneName)}` : table.name
}

/** One page from `GET /api/seating/guests`; stats and tables cover every guest, not the filter. */
export interface GuestPage {
  items: GuestListItem[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  stats: GuestStats
  tables: TableSeats[]
}

export interface Party {
  rsvpId: number
  rsvpName: string
  size: number
}

export type TableFilter = "all" | "unassigned" | number

export function parseTableFilter(value: string | undefined): TableFilter {
  if (value === "unassigned") return "unassigned"
  const id = Number(value)
  return value && Number.isInteger(id) && id > 0 ? id : "all"
}

export interface GuestsParams {
  page: number
  pageSize: number
  search: string
  table: TableFilter
}

/** Query string for the API (and the page URL), defaults left out. */
export function guestsQuery({ page, pageSize, search, table }: GuestsParams): string {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (search.trim()) params.set("search", search.trim())
  if (table !== "all") params.set("table", String(table))
  return params.toString()
}

/** Seats free at a table once the guests being moved have left their current tables. */
export function seatsLeft(table: TableSeats, moving: { tableId: number | null }[]): number {
  const leaving = moving.filter((m) => m.tableId === table.id).length
  return table.capacity - table.seated + leaving
}

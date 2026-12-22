"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Pagination } from "@/components/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { NO_ZONE_LABEL, zoneTitle } from "@/lib/zone"
import { guestDisplayName, guestSubtitle } from "../seating/lib/guest-name"
import {
  GuestLabelDialog,
  MAX_LABEL_LENGTH,
} from "../seating/components/guest-label-dialog"
import {
  guestsQuery,
  seatsLeft,
  tableLabel,
  type GuestListItem,
  type GuestPage,
  type Party,
  type TableFilter,
  type TableSeats,
} from "./lib/guest-list"
import {
  addGuest,
  assignGuests,
  deleteGuest,
  getParties,
  setGuestLabel,
  type ActionResult,
} from "./actions"

/** A ticked guest. Kept with its table and name so selection survives paging. */
interface Picked {
  id: number
  tableId: number | null
  name: string
}

interface GuestsClientProps {
  data: GuestPage
  search: string
  table: TableFilter
  isSuperAdmin: boolean
}

export function GuestsClient({
  data,
  search,
  table: tableFilter,
  isSuperAdmin,
}: GuestsClientProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { items: rows, stats } = data
  const [searchInput, setSearchInput] = useState(search)
  const [selected, setSelected] = useState<Map<number, Picked>>(new Map())
  const [isPending, startTransition] = useTransition()

  const [labelGuest, setLabelGuest] = useState<GuestListItem | null>(null)
  const [moving, setMoving] = useState<Picked[] | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<GuestListItem | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const sortedTables = useMemo(
    () =>
      [...data.tables].sort((a, b) =>
        a.name.localeCompare(b.name, "th", { numeric: true })
      ),
    [data.tables]
  )

  function navigate(next: { search?: string; table?: TableFilter; page?: number }) {
    const query = guestsQuery({
      page: next.page ?? 1,
      pageSize: data.pageSize,
      search: next.search ?? search,
      table: next.table ?? tableFilter,
    })
    router.push(`${pathname}?${query}`)
  }

  // Back/forward or a link changes the URL search: show it in the box.
  useEffect(() => setSearchInput(search), [search])

  // Debounced search → URL, back to page 1.
  useEffect(() => {
    if (searchInput.trim() === search.trim()) return
    const timeout = setTimeout(() => navigate({ search: searchInput }), 400)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput])

  // Select-all works on the page shown; selection is kept across pages.
  const selectedOnPage = rows.filter((g) => selected.has(g.id))
  const allSelected = rows.length > 0 && selectedOnPage.length === rows.length
  const someSelected = selectedOnPage.length > 0 && !allSelected

  /** Runs an action, toasts the outcome, reloads the page's data on success. */
  function run(
    action: () => Promise<ActionResult>,
    success: string,
    after?: () => void
  ) {
    startTransition(async () => {
      try {
        const result = await action()
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(success)
        after?.()
        router.refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  const pick = (g: GuestListItem): Picked => ({
    id: g.id,
    tableId: g.tableId,
    name: guestDisplayName(g),
  })

  function toggle(g: GuestListItem) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(g.id)) next.delete(g.id)
      else next.set(g.id, pick(g))
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Map(prev)
      if (allSelected) rows.forEach((g) => next.delete(g.id))
      else rows.forEach((g) => next.set(g.id, pick(g)))
      return next
    })
  }

  async function handleExportCsv() {
    try {
      const res = await fetch("/api/admin/guests/export.csv")
      if (!res.ok) {
        toast.error(`Export failed (${res.status})`)
        return
      }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement("a")
      a.href = url
      a.download = "guests.csv"
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  // An array, not an object: JS puts integer-like keys ("12") before "all" in an object.
  const tableFilterOptions: [string, string][] = [
    ["all", "All tables"],
    ["unassigned", "Unassigned"],
    ...sortedTables.map((t): [string, string] => [
      String(t.id),
      `${tableLabel(t)} (${t.seated}/${t.capacity})`,
    ]),
  ]
  const tableFilterItems = Object.fromEntries(tableFilterOptions)

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Guests"
        subtitle="Every guest, one row per person."
      >
        {isSuperAdmin && (
          <Button onClick={() => setAddOpen(true)}>Add guest</Button>
        )}
        <Button variant="outline" onClick={handleExportCsv}>
          Export CSV
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total guests", value: stats.total },
          { label: "Seated", value: stats.seated },
          { label: "Unassigned", value: stats.unassigned },
        ].map((c) => (
          <Card key={c.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {c.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Search guest, real name or party…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <Select
          items={tableFilterItems}
          value={String(tableFilter)}
          onValueChange={(v) => {
            if (!v) return
            navigate({ table: v === "all" || v === "unassigned" ? v : Number(v) })
          }}
        >
          <SelectTrigger className="w-64" aria-label="Filter by table">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {tableFilterOptions.map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">
          {data.totalCount} of {stats.total}
        </span>
      </div>

      {/* Always rendered so the table does not jump when the first row is ticked. */}
      {isSuperAdmin && (
        <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
          <span className="text-sm font-medium">
            {selected.size > 0
              ? `${selected.size} selected`
              : "Tick guests to move or unassign several at once"}
          </span>
          {selected.size > 0 && (
            <>
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => setMoving([...selected.values()])}
              >
                Move to table…
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  run(
                    () => assignGuests([...selected.keys()], null),
                    `Unassigned ${selected.size} guest(s)`,
                    () => setSelected(new Map())
                  )
                }
              >
                Unassign
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelected(new Map())}
              >
                Clear
              </Button>
            </>
          )}
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {isSuperAdmin && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={toggleAll}
                    aria-label="Select all"
                  />
                </TableHead>
              )}
              <TableHead>Guest</TableHead>
              <TableHead>Party (RSVP)</TableHead>
              <TableHead>Table</TableHead>
              <TableHead>Dietary</TableHead>
              {isSuperAdmin && <TableHead className="w-12" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-muted-foreground"
                >
                  No guests match.
                </TableCell>
              </TableRow>
            )}
            {rows.map((g) => (
              <TableRow
                key={g.id}
                data-state={selected.has(g.id) ? "selected" : undefined}
              >
                {isSuperAdmin && (
                  <TableCell>
                    <Checkbox
                      checked={selected.has(g.id)}
                      onCheckedChange={() => toggle(g)}
                      aria-label={`Select ${guestDisplayName(g)}`}
                    />
                  </TableCell>
                )}
                <TableCell>
                  <div className="font-medium">{guestDisplayName(g)}</div>
                  {g.label && (
                    <div className="text-xs text-muted-foreground">
                      {guestSubtitle(g)}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <span>{g.rsvpName}</span>
                  {g.rsvpStatus === "confirmed" && (
                    <Badge variant="outline" className="ml-2">
                      fully seated
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  {g.tableName ? (
                    <>
                      <div>{g.tableName}</div>
                      <div className="text-xs text-muted-foreground">
                        {g.zoneName ? zoneTitle(g.zoneName) : NO_ZONE_LABEL}
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </TableCell>
                <TableCell
                  className="max-w-48 truncate text-muted-foreground"
                  title={g.dietary ?? ""}
                >
                  {g.dietary ?? "—"}
                </TableCell>
                {isSuperAdmin && (
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        disabled={isPending}
                        aria-label={`Actions for ${guestDisplayName(g)}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                      >
                        ⋯
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setLabelGuest(g)}>
                          {g.label ? "Edit real name…" : "Set real name…"}
                        </DropdownMenuItem>
                        {g.label && (
                          <DropdownMenuItem
                            onClick={() =>
                              run(
                                () => setGuestLabel(g.id, ""),
                                "Real name cleared"
                              )
                            }
                          >
                            Clear real name
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => setMoving([pick(g)])}>
                          {g.tableId ? "Move to table…" : "Assign to table…"}
                        </DropdownMenuItem>
                        {g.tableId && (
                          <DropdownMenuItem
                            onClick={() =>
                              run(
                                () => assignGuests([g.id], null),
                                `${guestDisplayName(g)} unassigned`
                              )
                            }
                          >
                            Unassign
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={g.partySize === 1}
                          onClick={() => setDeleteTarget(g)}
                        >
                          {g.partySize === 1
                            ? "Remove guest (only guest — delete the RSVP)"
                            : "Remove guest…"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination
        page={data.page}
        pageSize={data.pageSize}
        totalPages={data.totalPages}
        totalCount={data.totalCount}
      />

      <GuestLabelDialog
        guest={labelGuest}
        pending={isPending}
        onClose={() => setLabelGuest(null)}
        onSave={(g, label) =>
          run(
            () => setGuestLabel(g.id, label),
            label.trim() ? "Real name saved" : "Real name cleared",
            () => setLabelGuest(null)
          )
        }
      />

      <MoveDialog
        guests={moving}
        tables={sortedTables}
        pending={isPending}
        onClose={() => setMoving(null)}
        onMove={(ids, table) =>
          run(
            () => assignGuests(ids, table.id),
            `Moved ${ids.length} guest(s) to ${table.name}`,
            () => {
              setMoving(null)
              setSelected(new Map())
            }
          )
        }
      />

      <AddGuestDialog
        open={addOpen}
        pending={isPending}
        onClose={() => setAddOpen(false)}
        onAdd={(rsvpId, label) =>
          run(
            () => addGuest(rsvpId, label),
            "Guest added",
            () => setAddOpen(false)
          )
        }
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Remove {deleteTarget && guestDisplayName(deleteTarget)}?
            </DialogTitle>
            <DialogDescription>
              {deleteTarget &&
                `The party of ${deleteTarget.rsvpName} goes down by one guest. To remove the whole party, delete the RSVP instead.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => {
                const g = deleteTarget!
                run(
                  () => deleteGuest(g.id),
                  `${guestDisplayName(g)} removed`,
                  () => {
                    setDeleteTarget(null)
                    setSelected((prev) => {
                      const next = new Map(prev)
                      next.delete(g.id)
                      return next
                    })
                  }
                )
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MoveDialog({
  guests,
  tables,
  pending,
  onClose,
  onMove,
}: {
  guests: Picked[] | null
  tables: TableSeats[]
  pending: boolean
  onClose: () => void
  onMove: (ids: number[], table: TableSeats) => void
}) {
  const [tableId, setTableId] = useState<string | null>(null)
  const moving = guests ?? []
  const ids = moving.map((g) => g.id)
  const names = moving.map((g) => g.name)
  const items = Object.fromEntries(
    tables.map((t) => {
      const left = seatsLeft(t, moving)
      return [
        String(t.id),
        `${tableLabel(t)} — ${left} seat${left === 1 ? "" : "s"} left`,
      ]
    })
  )
  const chosen = tables.find((t) => String(t.id) === tableId)

  return (
    <Dialog
      open={guests !== null}
      onOpenChange={(o) => {
        if (!o) {
          setTableId(null)
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Move {ids.length === 1 ? names[0] : `${ids.length} guests`} to a
            table
          </DialogTitle>
          {ids.length > 1 && (
            <DialogDescription className="line-clamp-3">
              {names.join(", ")}
            </DialogDescription>
          )}
        </DialogHeader>
        <Select
          items={items}
          value={tableId}
          onValueChange={(v) => setTableId(v)}
        >
          <SelectTrigger className="w-full" aria-label="Table">
            <SelectValue placeholder="Choose a table" />
          </SelectTrigger>
          <SelectContent>
            {tables.map((t) => (
              <SelectItem
                key={t.id}
                value={String(t.id)}
                disabled={seatsLeft(t, moving) < ids.length}
              >
                {items[String(t.id)]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!chosen || pending}
            onClick={() => {
              if (!chosen) return
              onMove(ids, chosen)
              setTableId(null)
            }}
          >
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddGuestDialog({
  open,
  pending,
  onClose,
  onAdd,
}: {
  open: boolean
  pending: boolean
  onClose: () => void
  onAdd: (rsvpId: number, label: string) => void
}) {
  const [rsvpId, setRsvpId] = useState<string | null>(null)
  const [label, setLabel] = useState("")
  const [parties, setParties] = useState<Party[] | null>(null)

  // Loaded each time the dialog opens, so sizes are current; the list page does not need them.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    getParties()
      .then((p) => !cancelled && setParties(p))
      .catch((e: Error) => toast.error(e.message))
    return () => {
      cancelled = true
    }
  }, [open])

  const items = Object.fromEntries(
    (parties ?? []).map((p) => [
      String(p.rsvpId),
      `${p.rsvpName} (${p.size} guest${p.size === 1 ? "" : "s"})`,
    ])
  )

  function close() {
    setRsvpId(null)
    setLabel("")
    setParties(null)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a guest to a party</DialogTitle>
          <DialogDescription>
            Adds a companion to the RSVP (its guest count goes up by one). The
            guest starts unassigned.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Party (RSVP)</Label>
            <Select
              items={items}
              value={rsvpId}
              onValueChange={(v) => setRsvpId(v)}
            >
              <SelectTrigger className="w-full" aria-label="Party">
                <SelectValue
                  placeholder={parties ? "Choose a party" : "Loading parties…"}
                />
              </SelectTrigger>
              <SelectContent>
                {(parties ?? []).map((p) => (
                  <SelectItem
                    key={p.rsvpId}
                    value={String(p.rsvpId)}
                    disabled={p.size >= 10}
                  >
                    {items[String(p.rsvpId)]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="add-guest-label">Real name (optional)</Label>
            <Input
              id="add-guest-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={MAX_LABEL_LENGTH}
              placeholder="e.g. พี่ต่าย"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={!rsvpId || pending}
            onClick={() => {
              onAdd(Number(rsvpId), label)
              setRsvpId(null)
              setLabel("")
            }}
          >
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

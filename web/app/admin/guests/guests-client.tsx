"use client"

import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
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
import { guestDisplayName, guestSubtitle } from "../seating/lib/guest-name"
import {
  GuestLabelDialog,
  MAX_LABEL_LENGTH,
} from "../seating/components/guest-label-dialog"
import {
  filterGuests,
  guestStats,
  partiesOf,
  tableSeatsLeft,
  type GuestListItem,
  type TableFilter,
} from "./lib/guest-list"
import {
  addGuest,
  assignGuests,
  deleteGuest,
  getGuests,
  setGuestLabel,
  type ActionResult,
} from "./actions"

export interface TableOption {
  id: number
  name: string
  capacity: number
}

interface GuestsClientProps {
  initialGuests: GuestListItem[]
  tables: TableOption[]
  isSuperAdmin: boolean
}

export function GuestsClient({
  initialGuests,
  tables,
  isSuperAdmin,
}: GuestsClientProps) {
  const [guests, setGuests] = useState(initialGuests)
  const [search, setSearch] = useState("")
  const [tableFilter, setTableFilter] = useState<TableFilter>("all")
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [isPending, startTransition] = useTransition()

  const [labelGuest, setLabelGuest] = useState<GuestListItem | null>(null)
  const [moveIds, setMoveIds] = useState<number[] | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<GuestListItem | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const sortedTables = useMemo(
    () =>
      [...tables].sort((a, b) =>
        a.name.localeCompare(b.name, "th", { numeric: true })
      ),
    [tables]
  )
  // API order: grouped by party (RSVP), owner first then companions.
  const visible = useMemo(
    () => filterGuests(guests, { search, table: tableFilter }),
    [guests, search, tableFilter]
  )
  const stats = useMemo(() => guestStats(guests), [guests])
  const parties = useMemo(() => partiesOf(guests), [guests])
  const partySize = useMemo(
    () => new Map(parties.map((p) => [p.rsvpId, p.size])),
    [parties]
  )

  const visibleIds = visible.map((g) => g.id)
  const selectedVisible = visibleIds.filter((id) => selected.has(id))
  const allSelected =
    visible.length > 0 && selectedVisible.length === visible.length
  const someSelected = selectedVisible.length > 0 && !allSelected

  /** Runs an action, toasts the outcome, reloads the list on success. */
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
        setGuests(await getGuests())
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) visibleIds.forEach((id) => next.delete(id))
      else visibleIds.forEach((id) => next.add(id))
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

  const tableFilterItems: Record<string, string> = {
    all: "All tables",
    unassigned: "Unassigned",
    ...Object.fromEntries(
      sortedTables.map((t) => [
        String(t.id),
        `${t.name} (${t.capacity - tableSeatsLeft(t, guests, [])}/${t.capacity})`,
      ])
    ),
  }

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
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Select
          items={tableFilterItems}
          value={String(tableFilter)}
          onValueChange={(v) => {
            if (!v) return
            setTableFilter(v === "all" || v === "unassigned" ? v : Number(v))
          }}
        >
          <SelectTrigger className="w-64" aria-label="Filter by table">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(tableFilterItems).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">
          {visible.length} of {guests.length}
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
                onClick={() => setMoveIds([...selected])}
              >
                Move to table…
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  run(
                    () => assignGuests([...selected], null),
                    `Unassigned ${selected.size} guest(s)`,
                    () => setSelected(new Set())
                  )
                }
              >
                Unassign
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelected(new Set())}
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
            {visible.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-muted-foreground"
                >
                  No guests match.
                </TableCell>
              </TableRow>
            )}
            {visible.map((g) => (
              <TableRow
                key={g.id}
                data-state={selected.has(g.id) ? "selected" : undefined}
              >
                {isSuperAdmin && (
                  <TableCell>
                    <Checkbox
                      checked={selected.has(g.id)}
                      onCheckedChange={() => toggle(g.id)}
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
                  {g.tableName ?? (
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
                        <DropdownMenuItem onClick={() => setMoveIds([g.id])}>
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
                          disabled={partySize.get(g.rsvpId) === 1}
                          onClick={() => setDeleteTarget(g)}
                        >
                          {partySize.get(g.rsvpId) === 1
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
        guestIds={moveIds}
        guests={guests}
        tables={sortedTables}
        pending={isPending}
        onClose={() => setMoveIds(null)}
        onMove={(ids, table) =>
          run(
            () => assignGuests(ids, table.id),
            `Moved ${ids.length} guest(s) to ${table.name}`,
            () => {
              setMoveIds(null)
              setSelected(new Set())
            }
          )
        }
      />

      <AddGuestDialog
        open={addOpen}
        parties={parties}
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
                      const next = new Set(prev)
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
  guestIds,
  guests,
  tables,
  pending,
  onClose,
  onMove,
}: {
  guestIds: number[] | null
  guests: GuestListItem[]
  tables: TableOption[]
  pending: boolean
  onClose: () => void
  onMove: (ids: number[], table: TableOption) => void
}) {
  const [tableId, setTableId] = useState<string | null>(null)
  const ids = guestIds ?? []
  const items = Object.fromEntries(
    tables.map((t) => {
      const left = tableSeatsLeft(t, guests, ids)
      return [
        String(t.id),
        `${t.name} — ${left} seat${left === 1 ? "" : "s"} left`,
      ]
    })
  )
  const chosen = tables.find((t) => String(t.id) === tableId)
  const names = guests.filter((g) => ids.includes(g.id)).map(guestDisplayName)

  return (
    <Dialog
      open={guestIds !== null}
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
                disabled={tableSeatsLeft(t, guests, ids) < ids.length}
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
  parties,
  pending,
  onClose,
  onAdd,
}: {
  open: boolean
  parties: { rsvpId: number; rsvpName: string; size: number }[]
  pending: boolean
  onClose: () => void
  onAdd: (rsvpId: number, label: string) => void
}) {
  const [rsvpId, setRsvpId] = useState<string | null>(null)
  const [label, setLabel] = useState("")
  const items = Object.fromEntries(
    parties.map((p) => [
      String(p.rsvpId),
      `${p.rsvpName} (${p.size} guest${p.size === 1 ? "" : "s"})`,
    ])
  )

  function close() {
    setRsvpId(null)
    setLabel("")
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
                <SelectValue placeholder="Choose a party" />
              </SelectTrigger>
              <SelectContent>
                {parties.map((p) => (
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

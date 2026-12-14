"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Pagination } from "@/components/pagination"
import { Checkbox } from "@/components/ui/checkbox"
import {
  deleteRsvp,
  createRsvp,
  batchDelete,
  batchUpdateStatus,
  regenerateGuests,
  updateGuestCount,
  updateRsvpStatus,
  updateRsvpSide,
  batchUpdateSide,
} from "./actions"
import { planStatusChange, type StatusChange, type StatusChangePlan } from "./lib/status-change"
import type { RsvpDto, RsvpStatsDto, RsvpStatus } from "./actions"
import { PageHeader } from "@/components/admin/page-header"
import { SIDE_LABELS, tableTint, type RsvpSide, type SideColors } from "@/lib/side-colors"

// ── Status helpers ──────────────────────────────────────────────────────────

const STATUS_VARIANT: Record<
  RsvpStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "secondary",
  confirmed: "default",
  cancelled: "destructive",
}

const STATUS_LABELS: Record<RsvpStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
}

// ── Side helpers ────────────────────────────────────────────────────────────

/** "none" stands in for "not set": Select values cannot be null. */
type SideValue = RsvpSide | "none"

const SIDE_OPTIONS: { value: SideValue; label: string }[] = [
  { value: "groom", label: SIDE_LABELS.groom },
  { value: "bride", label: SIDE_LABELS.bride },
  { value: "none", label: "ไม่ระบุ" },
]

const toSide = (v: SideValue): RsvpSide | null => (v === "none" ? null : v)

function SideBadge({ side, colors }: { side: RsvpSide | null | undefined; colors: SideColors }) {
  if (!side) return <span className="text-muted-foreground">—</span>
  return (
    <Badge
      variant="outline"
      className="text-foreground border-black/10"
      style={{ background: tableTint(colors[side]) }}
    >
      {SIDE_LABELS[side]}
    </Badge>
  )
}

function SideSelect({
  rsvp,
  colors,
  disabled,
  onChange,
}: {
  rsvp: RsvpDto
  colors: SideColors
  disabled: boolean
  onChange: (side: RsvpSide | null) => void
}) {
  const value: SideValue = rsvp.side ?? "none"
  return (
    <Select
      items={SIDE_OPTIONS}
      value={value}
      onValueChange={(v) => v && v !== value && onChange(toSide(v as SideValue))}
    >
      <SelectTrigger
        size="sm"
        className="w-28"
        disabled={disabled}
        aria-label={`Side: ${rsvp.name}`}
        style={rsvp.side ? { background: tableTint(colors[rsvp.side]) } : undefined}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SIDE_OPTIONS.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

// ── Stats bar ───────────────────────────────────────────────────────────────

function StatsBar({ stats }: { stats: RsvpStatsDto }) {
  const cards: { label: string; value: string; hint?: string }[] = [
    { label: "Total RSVPs", value: String(stats.total) },
    { label: "Cancelled", value: String(stats.cancelled) },
    {
      label: "Total Guests",
      value: String(stats.totalGuests),
      // An RSVP turns "confirmed" only once every one of its guests has a table
      hint: `${stats.confirmedGuests} fully seated (all of their party has a table)`,
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {cards.map(({ label, value, hint }) => (
        <Card key={label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-muted-foreground text-sm font-medium">
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{value}</p>
            {hint && <p className="text-muted-foreground mt-1 text-xs">{hint}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ── Detail dialog ───────────────────────────────────────────────────────────

function DetailDialog({
  rsvp,
  open,
  onOpenChange,
  sideColors,
}: {
  rsvp: RsvpDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
  sideColors: SideColors
}) {
  if (!rsvp) return null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{rsvp.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <Row label="Real name" value={rsvp.realName ?? "—"} />
          <Row label="Side">
            <SideBadge side={rsvp.side} colors={sideColors} />
          </Row>
          <Row label="Attending" value={rsvp.attending ? "Yes" : "No"} />
          <Row label="Guests" value={String(rsvp.guestCount)} />
          <Row label="Dietary" value={rsvp.dietary ?? "—"} />
          <Row label="Status">
            <Badge variant={STATUS_VARIANT[rsvp.status]}>
              {STATUS_LABELS[rsvp.status]}
            </Badge>
          </Row>
          <Row label="Message" value={rsvp.message ?? "—"} />
          <Row
            label="Submitted"
            value={new Date(rsvp.createdAt).toLocaleString()}
          />
          <Row
            label="Updated"
            value={new Date(rsvp.updatedAt).toLocaleString()}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Row({
  label,
  value,
  children,
}: {
  label: string
  value?: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground w-24 shrink-0">{label}</span>
      <span className="font-medium">{children ?? value}</span>
    </div>
  )
}

// ── Add Guest dialog ────────────────────────────────────────────────────────

const EMPTY_FORM = {
  name: "",
  attending: "true",
  guestCount: "1",
  dietary: "",
  message: "",
  status: "confirmed",
  side: "none",
}

function AddGuestDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (rsvp: RsvpDto) => void
}) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [isPending, startTransition] = useTransition()

  function set(field: keyof typeof EMPTY_FORM, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function handleSubmit() {
    if (!form.name.trim()) {
      toast.error("Name is required.")
      return
    }
    const guestCount = parseInt(form.guestCount, 10)
    if (isNaN(guestCount) || guestCount < 1 || guestCount > 10) {
      toast.error("Guest count must be between 1 and 10.")
      return
    }
    startTransition(async () => {
      try {
        const created = await createRsvp({
          name: form.name.trim(),
          attending: form.attending === "true",
          guestCount,
          dietary: form.dietary.trim() || undefined,
          message: form.message.trim() || undefined,
          status: form.status as RsvpStatus,
          side: toSide(form.side as SideValue),
        })
        onCreated(created)
        setForm(EMPTY_FORM)
        onOpenChange(false)
        toast.success(`RSVP for "${created.name}" added.`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Guest</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="ag-name">Name *</Label>
            <Input
              id="ag-name"
              placeholder="Full name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ag-attending">Attending</Label>
              <Select value={form.attending} onValueChange={(v) => v && set("attending", v)}>
                <SelectTrigger id="ag-attending">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Yes</SelectItem>
                  <SelectItem value="false">No</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ag-guests">Guests</Label>
              <Input
                id="ag-guests"
                type="number"
                min={1}
                max={10}
                value={form.guestCount}
                onChange={(e) => set("guestCount", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ag-status">Status</Label>
              <Select value={form.status} onValueChange={(v) => v && set("status", v)}>
                <SelectTrigger id="ag-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ag-side">Side</Label>
              <Select items={SIDE_OPTIONS} value={form.side} onValueChange={(v) => v && set("side", v)}>
                <SelectTrigger id="ag-side" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIDE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ag-dietary">Dietary restrictions</Label>
            <Input
              id="ag-dietary"
              placeholder="Optional"
              value={form.dietary}
              onChange={(e) => set("dietary", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ag-message">Message</Label>
            <Input
              id="ag-message"
              placeholder="Optional"
              value={form.message}
              onChange={(e) => set("message", e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isPending}>
            {isPending ? "Adding…" : "Add Guest"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Main client component ───────────────────────────────────────────────────

type FilterStatus = "all" | RsvpStatus

export function RsvpsClient({
  initialStats,
  initialRsvps,
  page,
  pageSize,
  totalPages,
  totalCount,
  search,
  statusFilter,
  sideFilter = "all",
  sideColors,
  isSuperAdmin = false,
}: {
  initialStats: RsvpStatsDto
  initialRsvps: RsvpDto[]
  page: number
  pageSize: number
  totalPages: number
  totalCount: number
  search: string
  statusFilter: string
  sideFilter?: string
  sideColors: SideColors
  isSuperAdmin?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [rsvps, setRsvps] = useState<RsvpDto[]>(initialRsvps)
  const [stats, setStats] = useState<RsvpStatsDto>(initialStats)
  const [searchInput, setSearchInput] = useState(search)
  const [detailRsvp, setDetailRsvp] = useState<RsvpDto | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [deletingRsvp, setDeletingRsvp] = useState<{ id: number; name: string } | null>(null)
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)
  const [editingRsvp, setEditingRsvp] = useState<RsvpDto | null>(null)
  const [editGuestCount, setEditGuestCount] = useState("")
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [statusPlan, setStatusPlan] = useState<StatusChangePlan | null>(null)
  const [isPending, startTransition] = useTransition()

  // Sync when server re-renders with new data
  useEffect(() => { setRsvps(initialRsvps); setSelectedIds(new Set()) }, [initialRsvps])
  useEffect(() => { setStats(initialStats) }, [initialStats])
  useEffect(() => { setSearchInput(search) }, [search])

  // Debounce search → URL navigation
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (searchInput === search) return
      navigate({ search: searchInput, page: 1 })
    }, 400)
    return () => clearTimeout(timeout)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput])

  function navigate({
    search: s = searchInput,
    status: st = statusFilter,
    side: sd = sideFilter,
    page: p = page,
  }: { search?: string; status?: string; side?: string; page?: number }) {
    const params = new URLSearchParams(searchParams.toString())
    params.set("page", String(p))
    if (s) params.set("search", s)
    else params.delete("search")
    if (st && st !== "all") params.set("status", st)
    else params.delete("status")
    if (sd && sd !== "all") params.set("side", sd)
    else params.delete("side")
    router.push(`${pathname}?${params}`)
  }

  function handleStatusFilterChange(value: FilterStatus) {
    navigate({ status: value, page: 1 })
  }

  // ── Actions ───────────────────────────────────────────────────────────────
  function handleDelete(id: number, name: string) {
    setDeletingRsvp({ id, name })
  }

  function confirmDelete() {
    if (!deletingRsvp) return
    const { id } = deletingRsvp
    setDeletingRsvp(null)
    startTransition(async () => {
      try {
        await deleteRsvp(id)
        setRsvps((prev) => prev.filter((r) => r.id !== id))
        setStats((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }))
        toast.success("RSVP deleted")
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleEditGuestCount(rsvp: RsvpDto) {
    setEditingRsvp(rsvp)
    setEditGuestCount(String(rsvp.guestCount))
  }

  function confirmEditGuestCount() {
    if (!editingRsvp) return
    const count = parseInt(editGuestCount, 10)
    if (isNaN(count) || count < 1 || count > 10) {
      toast.error("Guest count must be between 1 and 10.")
      return
    }
    if (count === editingRsvp.guestCount) {
      setEditingRsvp(null)
      return
    }
    const rsvpId = editingRsvp.id
    setEditingRsvp(null)
    startTransition(async () => {
      try {
        const updated = await updateGuestCount(rsvpId, count)
        setRsvps((prev) => prev.map((r) => (r.id === rsvpId ? updated : r)))
        toast.success(`Guest count updated to ${count}`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleRegenerateGuests(rsvp: RsvpDto) {
    startTransition(async () => {
      try {
        await regenerateGuests(rsvp.id)
        toast.success(`Guests regenerated for "${rsvp.name}"`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function openStatusChange(picked: RsvpDto[], change: StatusChange) {
    const plan = planStatusChange(picked, change)
    if (plan.ids.length === 0) {
      toast.info(change === "cancel" ? "Selected RSVPs are already cancelled." : "No cancelled RSVPs selected.")
      return
    }
    setStatusPlan(plan)
  }

  function confirmStatusChange() {
    if (!statusPlan) return
    const { change, ids } = statusPlan
    const status: RsvpStatus = change === "cancel" ? "cancelled" : "pending"
    setStatusPlan(null)
    startTransition(async () => {
      try {
        if (ids.length === 1) await updateRsvpStatus(ids[0], status)
        else await batchUpdateStatus(ids, status)
        const noun = `${ids.length} RSVP${ids.length > 1 ? "s" : ""}`
        toast.success(change === "cancel" ? `Cancelled ${noun}` : `Restored ${noun}`)
        // Re-read rows, stats and the status filter from the server.
        router.refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleSideChange(rsvp: RsvpDto, side: RsvpSide | null) {
    startTransition(async () => {
      try {
        const updated = await updateRsvpSide(rsvp.id, side)
        setRsvps((prev) => prev.map((r) => (r.id === rsvp.id ? { ...r, side: updated.side } : r)))
        toast.success(side ? `"${rsvp.name}" → ${SIDE_LABELS[side]}` : `Cleared side for "${rsvp.name}"`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleBatchSide(side: RsvpSide | null) {
    const ids = [...selectedIds]
    startTransition(async () => {
      try {
        await batchUpdateSide(ids, side)
        setRsvps((prev) => prev.map((r) => (selectedIds.has(r.id) ? { ...r, side } : r)))
        setSelectedIds(new Set())
        const noun = `${ids.length} RSVP${ids.length > 1 ? "s" : ""}`
        toast.success(side ? `${noun} → ${SIDE_LABELS[side]}` : `Cleared side for ${noun}`)
        // The side filter may no longer match the changed rows.
        if (sideFilter !== "all") router.refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleGuestCreated(rsvp: RsvpDto) {
    setRsvps((prev) => [rsvp, ...prev])
    setStats((prev) => ({
      ...prev,
      total: prev.total + 1,
      attending: rsvp.attending ? prev.attending + 1 : prev.attending,
      declining: rsvp.attending ? prev.declining : prev.declining + 1,
      totalGuests: rsvp.attending ? prev.totalGuests + rsvp.guestCount : prev.totalGuests,
      pending: rsvp.status === "pending" ? prev.pending + 1 : prev.pending,
      confirmed: rsvp.status === "confirmed" ? prev.confirmed + 1 : prev.confirmed,
      cancelled: rsvp.status === "cancelled" ? prev.cancelled + 1 : prev.cancelled,
    }))
  }

  function handleViewDetail(rsvp: RsvpDto) {
    setDetailRsvp(rsvp)
    setDetailOpen(true)
  }

  // ── Selection ─────────────────────────────────────────────────────────────
  const allPageIds = rsvps.map((r) => r.id)
  const allSelected = allPageIds.length > 0 && allPageIds.every((id) => selectedIds.has(id))
  const someSelected = allPageIds.some((id) => selectedIds.has(id)) && !allSelected

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        allPageIds.forEach((id) => next.delete(id))
        return next
      })
    } else {
      setSelectedIds((prev) => new Set([...prev, ...allPageIds]))
    }
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  // ── Batch actions ─────────────────────────────────────────────────────────
  function confirmBatchDelete() {
    const ids = [...selectedIds]
    setBatchDeleteOpen(false)
    startTransition(async () => {
      try {
        await batchDelete(ids)
        setRsvps((prev) => prev.filter((r) => !selectedIds.has(r.id)))
        setStats((prev) => ({ ...prev, total: Math.max(0, prev.total - ids.length) }))
        setSelectedIds(new Set())
        toast.success(`Deleted ${ids.length} RSVP${ids.length > 1 ? "s" : ""}`)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  // ── CSV export ────────────────────────────────────────────────────────────
  async function handleExportCsv() {
    try {
      const res = await fetch("/api/admin/rsvps/export.csv")
      if (!res.ok) {
        toast.error(`Export failed (${res.status})`)
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "rsvps.csv"
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  // ── Status filter chips ────────────────────────────────────────────────────
  const filterOptions: { value: FilterStatus; label: string; count: number }[] = [
    { value: "all", label: "All", count: stats.total },
    { value: "pending", label: "Pending", count: stats.pending },
    { value: "confirmed", label: "Confirmed", count: stats.confirmed },
    { value: "cancelled", label: "Cancelled", count: stats.cancelled },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader title="RSVPs" subtitle="Manage guest responses and attendance.">
        {isSuperAdmin && <Button onClick={() => setAddOpen(true)}>Add Guest</Button>}
        <Button variant="outline" onClick={handleExportCsv}>Export CSV</Button>
      </PageHeader>

      {/* Stats */}
      <StatsBar stats={stats} />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Search by name or real name…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex gap-2 flex-wrap">
          {filterOptions.map(({ value, label, count }) => (
            <button
              key={value}
              onClick={() => handleStatusFilterChange(value)}
              className="inline-flex cursor-pointer items-center gap-1"
            >
              <Badge
                variant={statusFilter === value || (value === "all" && !statusFilter) ? "default" : "outline"}
                className="cursor-pointer"
              >
                {label}
                <span className="ml-1 opacity-70">({count})</span>
              </Badge>
            </button>
          ))}
        </div>
        <Select
          items={[{ value: "all", label: "All sides" }, ...SIDE_OPTIONS]}
          value={sideFilter}
          onValueChange={(v) => v && navigate({ side: v, page: 1 })}
        >
          <SelectTrigger size="sm" className="w-32 sm:ml-auto" aria-label="Filter by side">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sides</SelectItem>
            {SIDE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Batch toolbar */}
      {isSuperAdmin && selectedIds.size > 0 && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/50 px-4 py-2">
          <span className="text-sm font-medium">
            {selectedIds.size} selected
          </span>
          <div className="flex gap-2 ml-auto">
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => openStatusChange(rsvps.filter((r) => selectedIds.has(r.id)), "cancel")}
            >
              Cancel RSVPs
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => openStatusChange(rsvps.filter((r) => selectedIds.has(r.id)), "restore")}
            >
              Restore
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={isPending}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Set side ▾
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {SIDE_OPTIONS.map((o) => (
                  <DropdownMenuItem key={o.value} onClick={() => handleBatchSide(toSide(o.value))}>
                    {o.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="destructive"
              size="sm"
              disabled={isPending}
              onClick={() => setBatchDeleteOpen(true)}
            >
              Delete
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {isSuperAdmin && (
                <TableHead className="w-[40px]">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Select all"
                  />
                </TableHead>
              )}
              <TableHead>Name</TableHead>
              <TableHead>Side</TableHead>
              <TableHead>Guests</TableHead>
              <TableHead>Dietary</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Submitted</TableHead>
              {isSuperAdmin && (
                <TableHead className="w-[60px] text-right">Actions</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rsvps.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={isSuperAdmin ? 8 : 6}
                  className="text-muted-foreground text-center"
                >
                  No RSVPs found.
                </TableCell>
              </TableRow>
            ) : (
              rsvps.map((rsvp) => (
                <TableRow key={rsvp.id} data-state={selectedIds.has(rsvp.id) ? "selected" : undefined}>
                  {isSuperAdmin && (
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.has(rsvp.id)}
                        onCheckedChange={() => toggleSelect(rsvp.id)}
                        aria-label={`Select ${rsvp.name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    {rsvp.name}
                    {rsvp.realName && rsvp.realName !== rsvp.name && (
                      <span className="text-muted-foreground font-normal">
                        {" "}({rsvp.realName})
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {isSuperAdmin ? (
                      <SideSelect
                        rsvp={rsvp}
                        colors={sideColors}
                        disabled={isPending}
                        onChange={(side) => handleSideChange(rsvp, side)}
                      />
                    ) : (
                      <SideBadge side={rsvp.side} colors={sideColors} />
                    )}
                  </TableCell>
                  <TableCell>{rsvp.guestCount}</TableCell>
                  <TableCell className="max-w-[160px] truncate">
                    {rsvp.dietary ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[rsvp.status]}>
                      {STATUS_LABELS[rsvp.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(rsvp.createdAt).toLocaleDateString()}
                  </TableCell>
                  {isSuperAdmin && (
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          disabled={isPending}
                          aria-label="Row actions"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                        >
                          ⋯
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => handleViewDetail(rsvp)}
                          >
                            View details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleEditGuestCount(rsvp)}
                          >
                            Edit guest count
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleRegenerateGuests(rsvp)}
                            disabled={!rsvp.attending || rsvp.status === "cancelled"}
                          >
                            Regenerate guests (resets tables &amp; names)
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {rsvp.status === "cancelled" ? (
                            <DropdownMenuItem onClick={() => openStatusChange([rsvp], "restore")}>
                              Restore RSVP
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => openStatusChange([rsvp], "cancel")}>
                              Cancel RSVP
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => handleDelete(rsvp.id, rsvp.name)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination page={page} pageSize={pageSize} totalPages={totalPages} totalCount={totalCount} />

      {/* Detail dialog */}
      <DetailDialog
        rsvp={detailRsvp}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        sideColors={sideColors}
      />

      {/* Add Guest dialog */}
      <AddGuestDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={handleGuestCreated}
      />

      {/* Batch delete confirm dialog */}
      <Dialog open={batchDeleteOpen} onOpenChange={setBatchDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {selectedIds.size} RSVP{selectedIds.size > 1 ? "s" : ""}?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            This will permanently remove the selected RSVPs.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmBatchDelete} disabled={isPending}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel / restore confirm dialog */}
      <Dialog open={!!statusPlan} onOpenChange={(o) => !o && setStatusPlan(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {statusPlan?.change === "cancel" ? "Cancel" : "Restore"}{" "}
              {statusPlan && statusPlan.ids.length === 1
                ? <>&ldquo;{statusPlan.names[0]}&rdquo;?</>
                : `${statusPlan?.ids.length} RSVPs?`}
            </DialogTitle>
          </DialogHeader>
          {statusPlan?.change === "cancel" ? (
            <p className="text-muted-foreground text-sm">
              {statusPlan.guests > 0
                ? `${statusPlan.guests} guest${statusPlan.guests > 1 ? "s are" : " is"} removed from the seating chart. Their tables and real names are lost, even if you restore later.`
                : "No guests are seated for this, so the seating chart does not change."}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              {statusPlan && statusPlan.guests > 0
                ? `${statusPlan.guests} guest${statusPlan.guests > 1 ? "s are" : " is"} recreated without a table. Status goes back to Pending until everyone is seated.`
                : "Status goes back to Pending. Declined RSVPs get no guests."}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusPlan(null)}>
              Keep as is
            </Button>
            <Button
              variant={statusPlan?.change === "cancel" ? "destructive" : "default"}
              onClick={confirmStatusChange}
              disabled={isPending}
            >
              {statusPlan?.change === "restore"
                ? "Restore"
                : statusPlan && statusPlan.ids.length > 1 ? "Cancel RSVPs" : "Cancel RSVP"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={!!deletingRsvp} onOpenChange={(o) => !o && setDeletingRsvp(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete RSVP?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            RSVP from{" "}
            <span className="text-foreground font-medium">&ldquo;{deletingRsvp?.name}&rdquo;</span>{" "}
            will be permanently removed.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingRsvp(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={isPending}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit guest count dialog */}
      <Dialog open={!!editingRsvp} onOpenChange={(o) => !o && setEditingRsvp(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Guest Count</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            {editingRsvp?.name} — currently {editingRsvp?.guestCount} guest{editingRsvp && editingRsvp.guestCount !== 1 ? "s" : ""}
          </p>
          <div className="space-y-1.5 pt-2">
            <Label htmlFor="edit-guest-count">New guest count</Label>
            <Input
              id="edit-guest-count"
              type="number"
              min={1}
              max={10}
              value={editGuestCount}
              onChange={(e) => setEditGuestCount(e.target.value)}
              autoFocus
            />
          </div>
          {editingRsvp?.status === "cancelled" && (
            <p className="text-muted-foreground text-sm">
              This RSVP is cancelled: only the number changes. Guests are created when you restore it.
            </p>
          )}
          {editingRsvp && editingRsvp.status !== "cancelled" && parseInt(editGuestCount, 10) < editingRsvp.guestCount && (
            <p className="text-sm text-amber-600">
              {editingRsvp.guestCount - parseInt(editGuestCount, 10)} guest(s) will be removed (last added first).
            </p>
          )}
          {editingRsvp && editingRsvp.status !== "cancelled" && parseInt(editGuestCount, 10) > editingRsvp.guestCount && (
            <p className="text-muted-foreground text-sm">
              {parseInt(editGuestCount, 10) - editingRsvp.guestCount} guest(s) will be added as unassigned.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRsvp(null)}>
              Cancel
            </Button>
            <Button onClick={confirmEditGuestCount} disabled={isPending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

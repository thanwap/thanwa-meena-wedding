"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { RiAddLine, RiDeleteBinLine, RiDownload2Line, RiFileCopyLine, RiImageLine, RiMapPinLine } from "@remixicon/react"
import { Button, buttonVariants } from "@/components/ui/button"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PageHeader } from "@/components/admin/page-header"
import { Pagination } from "@/components/pagination"
import { fromBangkokInput, GIVER_MAX, parseAmount, toBangkokInput } from "@/lib/gift-notice"
import {
  createManualGift,
  deleteAllSlips,
  deleteGiftNotice,
  updateGiftNotice,
  type GiftNoticeDto,
  type GiftNoticePage,
  type GiftType,
} from "./actions"

const GIFT_TYPES: { value: GiftType; label: string }[] = [
  { value: "transfer", label: "เงินโอน" },
  { value: "cash", label: "เงินสด" },
]

/** Signed slip URLs live 5 minutes; refetch a little before that. */
const SLIP_URL_TTL_MS = 4 * 60 * 1000

const bangkokTime = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
})
const baht = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 })

export function GiftsTable({ data }: { data: GiftNoticePage }) {
  const initialNotices = data.items
  const { summary } = data
  const router = useRouter()
  const [notices, setNotices] = useState(initialNotices)
  const [viewing, setViewing] = useState<GiftNoticeDto | null>(null)
  const [addressOf, setAddressOf] = useState<GiftNoticeDto | null>(null)
  const [deleting, setDeleting] = useState<GiftNoticeDto | null>(null)
  const [wipeOpen, setWipeOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const loadedAt = useRef(0)

  // A refresh brings new rows and fresh slip URLs
  const [source, setSource] = useState(initialNotices)
  if (source !== initialNotices) {
    setSource(initialNotices)
    setNotices(initialNotices)
  }
  useEffect(() => {
    loadedAt.current = Date.now()
  }, [initialNotices])

  const slipCount = summary.slipCount

  function replace(updated: GiftNoticeDto) {
    // PATCH responses carry no slip URL — keep the one we have
    setNotices((list) => list.map((n) => (n.id === updated.id ? { ...updated, slipUrl: n.slipUrl } : n)))
  }

  async function save(notice: GiftNoticeDto, fields: { amount: number | null; verified: boolean; type?: GiftType }) {
    const result = await updateGiftNotice(notice.id, fields)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    replace(result.data)
    router.refresh() // summary cards cover every notice, so they come from the API
  }

  function openSlip(notice: GiftNoticeDto) {
    if (Date.now() - loadedAt.current > SLIP_URL_TTL_MS) router.refresh()
    setViewing(notice)
  }

  async function copyAddress(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      toast.success("Address copied.")
    } catch {
      toast.error("Couldn't copy. Select the address and copy it by hand.")
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setBusy(true)
    const result = await deleteGiftNotice(deleting.id)
    setBusy(false)
    if (!result.success) return toast.error(result.error)
    setNotices((list) => list.filter((n) => n.id !== deleting.id))
    router.refresh()
    toast.success(`Deleted notice from "${deleting.giver}".`)
    setDeleting(null)
  }

  async function confirmWipe() {
    setBusy(true)
    const result = await deleteAllSlips()
    setBusy(false)
    if (!result.success) return toast.error(result.error)
    setNotices((list) => list.map((n) => ({ ...n, hasSlip: false, slipUrl: null })))
    router.refresh()
    toast.success(`Deleted ${result.data} slip image${result.data === 1 ? "" : "s"}. Notices are kept.`)
    setWipeOpen(false)
  }

  // Keep the dialog's slip URL current after a refresh
  const viewingNow = viewing ? (notices.find((n) => n.id === viewing.id) ?? viewing) : null

  return (
    <div className="space-y-6">
      <PageHeader title="Gifts" subtitle="Transfer notices from guests — match each one to your bank app, then tick Verified. Add cash gifts yourself.">
        <Button onClick={() => setAddOpen(true)}>
          <RiAddLine />
          Add gift
        </Button>
        <a href="/api/admin/gift-notices/export.csv" download className={buttonVariants({ variant: "outline" })}>
          <RiDownload2Line />
          Export CSV
        </a>
        <Button variant="outline" onClick={() => setWipeOpen(true)} disabled={slipCount === 0}>
          <RiDeleteBinLine />
          Delete all slips
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Notices" value={String(data.totalCount)} />
        <Stat label="Verified" value={`${summary.verifiedCount} / ${data.totalCount}`} />
        <Stat
          label="Verified total (฿)"
          value={baht.format(summary.verifiedTotal)}
          className="tabular-nums"
          note={`เงินโอน ${baht.format(summary.verifiedTransferTotal)} · เงินสด ${baht.format(summary.verifiedCashTotal)}`}
        />
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Giver</TableHead>
                <TableHead className="w-32">Type</TableHead>
                <TableHead>Transferred (Bangkok)</TableHead>
                <TableHead className="w-36">Amount (฿)</TableHead>
                <TableHead>Slip</TableHead>
                <TableHead>Souvenir address</TableHead>
                <TableHead className="text-center">Verified</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {notices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground py-12 text-center">
                    No gifts yet. Guests send transfer notices from the gift section under the PromptPay QR, or use Add gift.
                  </TableCell>
                </TableRow>
              ) : (
                notices.map((n) => (
                  <TableRow key={n.id} data-state={n.verified ? "selected" : undefined}>
                    <TableCell className="max-w-64 font-medium break-words whitespace-normal">{n.giver}</TableCell>
                    <TableCell>
                      <Select
                        items={GIFT_TYPES}
                        value={n.type}
                        onValueChange={(v) => v && v !== n.type && save(n, { amount: n.amount, verified: n.verified, type: v as GiftType })}
                      >
                        <SelectTrigger size="sm" className="w-28" aria-label={`Type: ${n.giver}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GIFT_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="tabular-nums whitespace-nowrap">
                      {bangkokTime.format(new Date(n.transferredAt))}
                    </TableCell>
                    <TableCell>
                      <AmountInput key={`${n.id}:${n.amount}`} notice={n} onSave={(amount) => save(n, { amount, verified: n.verified })} />
                    </TableCell>
                    <TableCell>
                      {n.hasSlip ? (
                        <Button variant="ghost" size="sm" onClick={() => openSlip(n)}>
                          <RiImageLine />
                          View
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {n.souvenirAddress ? (
                        <Button variant="ghost" size="sm" onClick={() => setAddressOf(n)} aria-label={`Souvenir address: ${n.giver}`}>
                          <RiMapPinLine />
                          View
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Checkbox
                        checked={n.verified}
                        onCheckedChange={(checked) => save(n, { amount: n.amount, verified: checked === true })}
                        aria-label={`Verified: ${n.giver}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setDeleting(n)} aria-label={`Delete notice from ${n.giver}`}>
                        <RiDeleteBinLine />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {data.totalCount > 0 && (
        <Pagination
          page={data.page}
          pageSize={data.pageSize}
          totalPages={data.totalPages}
          totalCount={data.totalCount}
        />
      )}

      <Dialog open={viewingNow !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{viewingNow?.giver}</DialogTitle>
            <DialogDescription>
              {viewingNow && bangkokTime.format(new Date(viewingNow.transferredAt))}
            </DialogDescription>
          </DialogHeader>
          {viewingNow?.slipUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
            <img
              src={viewingNow.slipUrl}
              alt={`Slip from ${viewingNow.giver}`}
              className="max-h-[70vh] w-full rounded-md object-contain"
              onError={() => router.refresh()}
            />
          ) : (
            <p className="text-muted-foreground text-sm">Loading slip…</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={addressOf !== null} onOpenChange={(open) => !open && setAddressOf(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Souvenir address</DialogTitle>
            <DialogDescription>From {addressOf?.giver}</DialogDescription>
          </DialogHeader>
          <p className="max-h-[60vh] overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap select-text">
            {addressOf?.souvenirAddress}
          </p>
          <DialogFooter>
            <Button onClick={() => addressOf?.souvenirAddress && copyAddress(addressOf.souvenirAddress)}>
              <RiFileCopyLine />
              Copy address
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this notice?</DialogTitle>
            <DialogDescription>
              The notice from &ldquo;{deleting?.giver}&rdquo; and its slip are removed for good.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={busy}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddGiftDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdded={(giver) => {
          router.refresh()
          toast.success(`Added gift from "${giver}".`)
        }}
      />

      <Dialog open={wipeOpen} onOpenChange={setWipeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all slip images?</DialogTitle>
            <DialogDescription>
              Every slip is deleted, including ones from notices that were never sent. Givers, times,
              amounts and Verified stay. This can&apos;t be undone — export the CSV first if you need it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWipeOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="destructive" onClick={confirmWipe} disabled={busy}>Delete all slips</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({ label, value, className, note }: { label: string; value: string; className?: string; note?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className={`text-3xl font-bold ${className ?? ""}`}>{value}</p>
        {note && <p className="text-muted-foreground mt-1 text-xs tabular-nums">{note}</p>}
      </CardContent>
    </Card>
  )
}

/** Hand-entered gift: defaults to a verified transfer, now. */
function AddGiftDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: (giver: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so every opening starts from the defaults */}
        {open && (
          <AddGiftForm
            onCancel={() => onOpenChange(false)}
            onAdded={(giver) => {
              onOpenChange(false)
              onAdded(giver)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AddGiftForm({ onCancel, onAdded }: { onCancel: () => void; onAdded: (giver: string) => void }) {
  const [giver, setGiver] = useState("")
  const [type, setType] = useState<GiftType>("transfer")
  const [amount, setAmount] = useState("")
  const [at, setAt] = useState(() => toBangkokInput(new Date()))
  const [verified, setVerified] = useState(true)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const name = giver.trim()
    if (!name) return toast.error("Giver is required.")
    const value = parseAmount(amount)
    if (value === null || Number.isNaN(value)) return toast.error("Amount must be a number above 0 with at most 2 decimals.")
    const when = fromBangkokInput(at)
    if (!when) return toast.error("Pick a date and time.")

    setBusy(true)
    const result = await createManualGift({ giver: name, amount: value, type, transferredAt: when.toISOString(), verified })
    setBusy(false)
    if (!result.success) return toast.error(result.error)
    onAdded(name)
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>Add gift</DialogTitle>
        <DialogDescription>For cash, or a transfer that came without a notice.</DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="ag-giver">Giver</Label>
        <Input id="ag-giver" value={giver} onChange={(e) => setGiver(e.target.value)} maxLength={GIVER_MAX} autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ag-type">Type</Label>
          <Select items={GIFT_TYPES} value={type} onValueChange={(v) => v && setType(v as GiftType)}>
            <SelectTrigger id="ag-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GIFT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ag-amount">Amount (฿)</Label>
          <Input id="ag-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="tabular-nums" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ag-at">Received (Bangkok)</Label>
        <Input id="ag-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id="ag-verified" checked={verified} onCheckedChange={(c) => setVerified(c === true)} />
        <Label htmlFor="ag-verified">Verified</Label>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={busy}>Add</Button>
      </DialogFooter>
    </form>
  )
}

/** Saves on blur or Enter, and only when the value actually changed. Keyed by amount, so a saved value resets it. */
function AmountInput({ notice, onSave }: { notice: GiftNoticeDto; onSave: (amount: number | null) => Promise<void> }) {
  const shown = notice.amount === null ? "" : String(notice.amount)
  const [value, setValue] = useState(shown)

  async function commit() {
    const amount = parseAmount(value)
    if (Number.isNaN(amount)) {
      toast.error("Amount must be a number above 0 with at most 2 decimals.")
      setValue(shown)
      return
    }
    if (amount === notice.amount) return
    await onSave(amount)
  }

  return (
    <Input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      inputMode="decimal"
      placeholder="—"
      className="h-8 tabular-nums"
      aria-label={`Amount from ${notice.giver}`}
    />
  )
}

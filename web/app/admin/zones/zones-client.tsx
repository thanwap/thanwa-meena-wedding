"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PageHeader } from "@/components/admin/page-header"
import { Button } from "@/components/ui/button"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { deleteZone, saveZone, type ZoneActionResult } from "./actions"
import { ZONE_DIRECTIONS_MAX, ZONE_NAME_MAX, type ZoneDto } from "./types"

interface ZonesClientProps {
  zones: ZoneDto[]
  isSuperAdmin: boolean
}

export function ZonesClient({ zones, isSuperAdmin }: ZonesClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  // `open` is separate so a dialog keeps its content while it animates closed.
  // `zone: null` adds a new one; `session` changes on every opening so the form starts fresh.
  const [editing, setEditing] = useState<{ open: boolean; session: number; zone: ZoneDto | null }>({
    open: false,
    session: 0,
    zone: null,
  })
  const [deleting, setDeleting] = useState<{ open: boolean; zone: ZoneDto | null }>({
    open: false,
    zone: null,
  })
  const openForm = (zone: ZoneDto | null) =>
    setEditing((prev) => ({ open: true, session: prev.session + 1, zone }))
  const closeForm = () => setEditing((prev) => ({ ...prev, open: false }))
  const closeDelete = () => setDeleting((prev) => ({ ...prev, open: false }))

  const sorted = [...zones].sort((a, b) =>
    a.name.localeCompare(b.name, "th", { numeric: true }),
  )

  function run(action: () => Promise<ZoneActionResult>, success: string, after: () => void) {
    startTransition(async () => {
      try {
        const result = await action()
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(success)
        after()
        router.refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Zones"
        subtitle="Areas of the venue. Guests see a table's zone and directions when they search on /table."
      >
        {isSuperAdmin && <Button onClick={() => openForm(null)}>Add zone</Button>}
      </PageHeader>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Zone</TableHead>
              <TableHead>Directions</TableHead>
              <TableHead className="text-right">Tables</TableHead>
              {isSuperAdmin && <TableHead className="w-36" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground py-10 text-center">
                  No zones yet.
                </TableCell>
              </TableRow>
            )}
            {sorted.map((z) => (
              <TableRow key={z.id}>
                <TableCell className="font-medium">{z.name}</TableCell>
                <TableCell className="text-muted-foreground whitespace-normal">
                  {z.directions ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">{z.tableCount}</TableCell>
                {isSuperAdmin && (
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openForm(z)}
                      aria-label={`Edit ${z.name}`}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setDeleting({ open: true, zone: z })}
                      aria-label={`Delete ${z.name}`}
                    >
                      Delete
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {isSuperAdmin && (
        <p className="text-muted-foreground text-sm">
          To put tables in a zone, hold Shift and click them (or drag a box around them) on the{" "}
          <Link href="/admin/seating" className="underline">
            Seating Chart
          </Link>{" "}
          and use the Zone menu. For one table, or on a tablet, use the table&apos;s Edit button.
        </p>
      )}

      <Dialog open={editing.open} onOpenChange={(o) => !o && closeForm()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing.zone ? "Edit zone" : "Add zone"}</DialogTitle>
            <DialogDescription>
              Name the place, not the guests: everyone can see it on /table.
            </DialogDescription>
          </DialogHeader>
          <ZoneForm
            key={editing.session}
            zone={editing.zone}
            pending={isPending}
            onSubmit={(data) =>
              run(() => saveZone(editing.zone?.id ?? null, data), "Zone saved", closeForm)
            }
          />
        </DialogContent>
      </Dialog>

      <Dialog open={deleting.open} onOpenChange={(o) => !o && closeDelete()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete zone</DialogTitle>
            <DialogDescription>
              {deleting.zone &&
                `Delete "${deleting.zone.name}"? ${
                  deleting.zone.tableCount > 0
                    ? `${deleting.zone.tableCount} table${deleting.zone.tableCount === 1 ? "" : "s"} will have no zone. Tables and seated guests stay.`
                    : "No table is in it."
                }`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDelete}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => {
                const zone = deleting.zone
                if (!zone || !deleting.open) return
                run(() => deleteZone(zone.id), "Zone deleted", closeDelete)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ZoneForm({
  zone,
  pending,
  onSubmit,
}: {
  zone: ZoneDto | null
  pending: boolean
  onSubmit: (data: { name: string; directions: string }) => void
}) {
  const [name, setName] = useState(zone?.name ?? "")
  const [directions, setDirections] = useState(zone?.directions ?? "")

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onSubmit({ name: name.trim(), directions: directions.trim() })
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="zone-name">Name</Label>
        <Input
          id="zone-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={ZONE_NAME_MAX}
          placeholder="e.g. A"
          autoFocus
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="zone-directions">Directions (optional)</Label>
        <Input
          id="zone-directions"
          value={directions}
          onChange={(e) => setDirections(e.target.value)}
          maxLength={ZONE_DIRECTIONS_MAX}
          placeholder="e.g. ซ้ายมือของเวที ติดทางเข้า"
        />
      </div>
      <Button type="submit" className="w-full" disabled={pending || !name.trim()}>
        Save
      </Button>
    </form>
  )
}

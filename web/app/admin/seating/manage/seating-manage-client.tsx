"use client"

import { useState, useTransition, useMemo } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { CreateTableDialog } from "../components/create-table-dialog"
import {
  createTable,
  deleteTable,
  unassignGuest,
  updateGuest,
  getSeatingOverview,
} from "../actions"
import type { SeatingOverviewDto, WeddingTableDto, GuestDto } from "../types"
import { NO_ZONE_LABEL, zoneTitle } from "@/lib/zone"
import { guestDisplayName, matchesGuestSearch, sortByParty } from "../lib/guest-name"

interface SeatingManageClientProps {
  initialData: SeatingOverviewDto
  isSuperAdmin?: boolean
}

export function SeatingManageClient({ initialData, isSuperAdmin = false }: SeatingManageClientProps) {
  const [data, setData] = useState(initialData)
  const [tableSearch, setTableSearch] = useState("")
  const [guestSearch, setGuestSearch] = useState("")
  const [isPending, startTransition] = useTransition()
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null)
  const [addGuestTableId, setAddGuestTableId] = useState<number | null>(null)
  const [addGuestSearch, setAddGuestSearch] = useState("")

  function refresh() {
    startTransition(async () => {
      try {
        const updated = await getSeatingOverview()
        setData(updated)
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleCreateTable(tableData: {
    name: string
    capacity: number
    shape: string
  }) {
    startTransition(async () => {
      try {
        await createTable(tableData)
        toast.success(`Table "${tableData.name}" created.`)
        refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleDeleteTable(table: WeddingTableDto) {
    startTransition(async () => {
      try {
        await deleteTable(table.id)
        toast.success(`Table "${table.name}" deleted.`)
        setDeleteConfirmId(null)
        refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleUnassignGuest(guestId: number, guestName: string) {
    startTransition(async () => {
      try {
        await unassignGuest(guestId)
        toast.success(`"${guestName}" removed from table.`)
        refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  function handleAssignGuest(guest: GuestDto, tableId: number) {
    startTransition(async () => {
      try {
        const result = await updateGuest(guest.id, { tableId })
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(`"${guestDisplayName(guest)}" added to table.`)
        refresh()
      } catch (e) {
        toast.error((e as Error).message)
      }
    })
  }

  const filteredUnassignedGuests = useMemo(() => {
    const search = addGuestSearch.toLowerCase().trim()
    const guests = [...data.unassignedGuests].sort((a, b) =>
      guestDisplayName(a).localeCompare(guestDisplayName(b), "th"),
    )
    return guests.filter((g) => matchesGuestSearch(g, search))
  }, [data.unassignedGuests, addGuestSearch])

  const filteredTables = useMemo(() => {
    const tSearch = tableSearch.toLowerCase().trim()
    const gSearch = guestSearch.toLowerCase().trim()

    let tables = [...data.tables].sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    )

    if (tSearch) {
      tables = tables.filter((t) => t.name.toLowerCase().includes(tSearch))
    }

    if (gSearch) {
      tables = tables.filter((t) =>
        t.guests.some((g) => matchesGuestSearch(g, gSearch)),
      )
    }

    return tables.map((t) => ({
      ...t,
      guests: sortByParty(t.guests),
    }))
  }, [data.tables, tableSearch, guestSearch])

  const gSearchLower = guestSearch.toLowerCase().trim()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Seating Management</h1>
          <Badge variant="outline">
            {data.tables.length} {data.tables.length === 1 ? "table" : "tables"}
          </Badge>
          {(tableSearch.trim() || guestSearch.trim()) && (
            <Badge variant="secondary">
              {filteredTables.length} shown
            </Badge>
          )}
        </div>
        {isSuperAdmin && <CreateTableDialog onCreateTable={handleCreateTable} />}
      </div>

      <div className="flex gap-4">
        <Input
          placeholder="Search tables..."
          value={tableSearch}
          onChange={(e) => setTableSearch(e.target.value)}
          className="max-w-xs"
        />
        <Input
          placeholder="Search guests..."
          value={guestSearch}
          onChange={(e) => setGuestSearch(e.target.value)}
          className="max-w-xs"
        />
      </div>

      {filteredTables.length === 0 && (
        <p className="text-muted-foreground py-8 text-center">
          {data.tables.length === 0
            ? "No tables yet. Click \"Add Table\" to create one."
            : "No tables match your search."}
        </p>
      )}

      {filteredTables.map((table) => (
        <Card key={table.id}>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <CardTitle className="text-lg">{table.name}</CardTitle>
                <div className="text-muted-foreground flex items-center gap-3 text-sm">
                  <Badge variant={table.zoneName ? "secondary" : "outline"}>
                    {table.zoneName ? zoneTitle(table.zoneName) : NO_ZONE_LABEL}
                  </Badge>
                  <span>Capacity: {table.capacity}</span>
                  <Badge variant="outline">{table.shape}</Badge>
                  <span>
                    Position: ({Math.round(table.positionX)},{" "}
                    {Math.round(table.positionY)})
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={table.guests.length >= table.capacity ? "destructive" : "secondary"}>
                  {table.guests.length}/{table.capacity} guests
                </Badge>
                {isSuperAdmin && (
                  <>
                    <Dialog
                      open={addGuestTableId === table.id}
                      onOpenChange={(open) => {
                        setAddGuestTableId(open ? table.id : null)
                        if (!open) setAddGuestSearch("")
                      }}
                    >
                      <DialogTrigger render={
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={table.guests.length >= table.capacity}
                        />
                      }>
                        Add Guest
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Add Guest to {table.name}</DialogTitle>
                        </DialogHeader>
                        <Input
                          placeholder="Search unassigned guests..."
                          value={addGuestSearch}
                          onChange={(e) => setAddGuestSearch(e.target.value)}
                          autoFocus
                        />
                        {filteredUnassignedGuests.length === 0 ? (
                          <p className="text-muted-foreground py-4 text-center text-sm">
                            {data.unassignedGuests.length === 0
                              ? "No unassigned guests available."
                              : "No guests match your search."}
                          </p>
                        ) : (
                          <div className="max-h-64 overflow-y-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Guest Name</TableHead>
                                  <TableHead>RSVP Name</TableHead>
                                  <TableHead className="w-20 text-right">Action</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredUnassignedGuests.map((guest) => (
                                  <TableRow key={guest.id}>
                                    <TableCell>{guestDisplayName(guest)}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                      {guest.rsvpName}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isPending}
                                        onClick={() =>
                                          handleAssignGuest(guest, table.id)
                                        }
                                      >
                                        Add
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </DialogContent>
                    </Dialog>
                    <Dialog
                      open={deleteConfirmId === table.id}
                      onOpenChange={(open) =>
                        setDeleteConfirmId(open ? table.id : null)
                      }
                    >
                      <DialogTrigger render={
                        <Button variant="destructive" size="sm" />
                      }>
                        Delete
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Delete Table</DialogTitle>
                        </DialogHeader>
                        <p className="text-muted-foreground text-sm">
                          Are you sure you want to delete &quot;{table.name}&quot;?
                          {table.guests.length > 0 &&
                            ` ${table.guests.length} guest(s) will be unassigned.`}
                        </p>
                        <div className="flex justify-end gap-2 pt-4">
                          <Button
                            variant="outline"
                            onClick={() => setDeleteConfirmId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="destructive"
                            disabled={isPending}
                            onClick={() => handleDeleteTable(table)}
                          >
                            Delete
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {table.guests.length === 0 ? (
              <p className="text-muted-foreground text-sm italic">
                No guests assigned
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Guest Name</TableHead>
                    <TableHead>RSVP Name</TableHead>
                    {isSuperAdmin && (
                      <TableHead className="w-24 text-right">Action</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.guests.map((guest) => {
                    const isHighlighted =
                      gSearchLower && matchesGuestSearch(guest, gSearchLower)
                    return (
                      <TableRow
                        key={guest.id}
                        className={isHighlighted ? "bg-yellow-50 dark:bg-yellow-950" : ""}
                      >
                        <TableCell>{guestDisplayName(guest)}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {guest.rsvpName}
                        </TableCell>
                        {isSuperAdmin && (
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isPending}
                              onClick={() =>
                                handleUnassignGuest(guest.id, guest.name)
                              }
                            >
                              Remove
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

"use client"

import { useEffect, useMemo, useState, useTransition, useRef } from "react"
import { DragDropProvider, DragOverlay } from "@dnd-kit/react"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { DEFAULT_SIDE_COLORS, tableBackground, type SideColors } from "@/lib/side-colors"
import { SideColorsContext } from "../lib/side-colors-context"
import { SeatingToolbar, type ArrangeCommand } from "./seating-toolbar"
import { GuestSidebar } from "./guest-sidebar"
import { SeatingCanvas, clampZoom } from "./seating-canvas"
import { EditTableDialog } from "./edit-table-dialog"
import { CreateTableDialog } from "./create-table-dialog"
import {
  ConfirmTableActionDialog,
  type TableAction,
} from "./confirm-table-action-dialog"
import type { SeatingOverviewDto, WeddingTableDto, GuestDto } from "../types"
import { guestDisplayName, guestSubtitle, guestTableName, sortByParty } from "../lib/guest-name"
import { GuestLabelDialog } from "./guest-label-dialog"
import { guestMatchesSearch, tableMatchesSearch } from "../lib/table-search"
import { setGuestLabel } from "../../guests/actions"
import {
  alignTables,
  clampGroupDelta,
  distributeTables,
  gridTables,
  moveTables,
} from "../lib/table-geometry"
import {
  createTable,
  updateTable,
  updateTablePosition,
  deleteTable,
  updateGuest,
  unassignGuest,
} from "../actions"

interface SeatingClientProps {
  initialData: SeatingOverviewDto
  sideColors?: SideColors
  isSuperAdmin?: boolean
}

export function SeatingClient({
  initialData,
  sideColors = DEFAULT_SIDE_COLORS,
  isSuperAdmin = false,
}: SeatingClientProps) {
  const [tables, setTables] = useState<WeddingTableDto[]>(initialData.tables)
  const [unassigned, setUnassigned] = useState<GuestDto[]>(
    initialData.unassignedGuests,
  )
  const [selectedGuestIds, setSelectedGuestIds] = useState<Set<number>>(new Set())
  const [editingTable, setEditingTable] = useState<WeddingTableDto | null>(null)
  // Guest whose real name is being set from a table on the chart
  const [labelGuest, setLabelGuest] = useState<GuestDto | null>(null)
  const [savingLabel, setSavingLabel] = useState(false)
  const [zoom, setZoom] = useState(1)
  // Table-name search: matching tables are highlighted on the canvas
  const [tableSearch, setTableSearch] = useState("")
  // Guest-name search: matching seated guests and their tables are highlighted
  const [guestSearch, setGuestSearch] = useState("")
  const matchedGuestIds = useMemo(
    () =>
      new Set(
        tables.flatMap((t) =>
          t.guests.filter((g) => guestMatchesSearch(g, guestSearch)).map((g) => g.id),
        ),
      ),
    [tables, guestSearch],
  )
  const tableNameMatchCount = useMemo(
    () => tables.filter((t) => tableMatchesSearch(t.name, tableSearch)).length,
    [tables, tableSearch],
  )
  const matchedTableIds = useMemo(
    () =>
      new Set(
        tables
          .filter(
            (t) =>
              tableMatchesSearch(t.name, tableSearch) ||
              t.guests.some((g) => matchedGuestIds.has(g.id)),
          )
          .map((t) => t.id),
      ),
    [tables, tableSearch, matchedGuestIds],
  )
  // Canvas point picked via right-click → "Add table here"
  const [addTableAt, setAddTableAt] = useState<{ x: number; y: number } | null>(
    null,
  )
  // Multi-table move (super admin): selection, the selected table being
  // dragged, and the live offset the rest of the selection follows
  const [selectedTableIds, setSelectedTableIds] = useState<Set<number>>(new Set())
  const [groupDragTableId, setGroupDragTableId] = useState<number | null>(null)
  const [followOffset, setFollowOffset] = useState<{ x: number; y: number } | null>(
    null,
  )
  // Clear / Delete wait for confirmation in a dialog. The table is kept as a
  // snapshot (and `open` toggled separately) so the text stays put while the
  // dialog animates closed.
  const [confirmAction, setConfirmAction] = useState<{
    action: TableAction
    table: WeddingTableDto
    open: boolean
  } | null>(null)

  function requestTableAction(action: TableAction, tableId: number) {
    const table = tables.find((t) => t.id === tableId)
    if (table) setConfirmAction({ action, table, open: true })
  }

  function closeTableAction() {
    setConfirmAction((prev) => (prev ? { ...prev, open: false } : prev))
  }
  const [, startTransition] = useTransition()
  const positionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingPositions = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  )

  const totalGuests =
    unassigned.length + tables.reduce((s, t) => s + t.guests.length, 0)
  const assignedGuests = tables.reduce((s, t) => s + t.guests.length, 0)

  // Esc clears the table selection
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedTableIds(new Set())
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  function handleToggleTableSelect(tableId: number) {
    setSelectedTableIds((prev) => {
      const next = new Set(prev)
      if (next.has(tableId)) next.delete(tableId)
      else next.add(tableId)
      return next
    })
  }

  function handleSelectTables(ids: number[]) {
    setSelectedTableIds((prev) => new Set([...prev, ...ids]))
  }

  function handleClearTableSelection() {
    setSelectedTableIds((prev) => (prev.size === 0 ? prev : new Set()))
  }

  /** Debounced fire-and-forget: collect moves, flush after 400ms of inactivity */
  function queuePositionSave(moves: Map<number, { x: number; y: number }>) {
    for (const [id, pos] of moves) pendingPositions.current.set(id, pos)
    if (positionSaveTimer.current) clearTimeout(positionSaveTimer.current)
    positionSaveTimer.current = setTimeout(() => {
      const entries = Array.from(pendingPositions.current.entries())
      pendingPositions.current.clear()
      for (const [id, pos] of entries) {
        updateTablePosition(id, pos.x, pos.y).catch(() => {
          toast.error("Failed to save table position")
        })
      }
    }, 400)
  }

  // Align / distribute / grid the selected tables; selection stays so another
  // command can follow
  function handleArrange(command: ArrangeCommand) {
    const ids = selectedTableIds
    const moves =
      command === "grid"
        ? gridTables(tables, ids)
        : command === "distribute-x"
          ? distributeTables(tables, ids, "x")
          : command === "distribute-y"
            ? distributeTables(tables, ids, "y")
            : alignTables(tables, ids, command)
    if (moves.size === 0) return
    setTables((prev) =>
      prev.map((t) => {
        const pos = moves.get(t.id)
        return pos ? { ...t, positionX: pos.x, positionY: pos.y } : t
      }),
    )
    queuePositionSave(moves)
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handleDragStart(event: any) {
    const data = event.operation?.source?.data as
      | { type: string; tableId?: number }
      | undefined
    if (data?.type !== "table-move" || !data.tableId) return

    if (selectedTableIds.has(data.tableId) && selectedTableIds.size > 1) {
      setGroupDragTableId(data.tableId)
    } else {
      // Dragging a table outside the selection moves just that table
      handleClearTableSelection()
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handleDragMove(event: any) {
    if (groupDragTableId === null) return
    const t = event.operation?.transform as { x: number; y: number } | undefined
    if (!t) return
    // Drag delta is in screen pixels — convert to canvas units
    const d = clampGroupDelta(tables, selectedTableIds, t.x / zoom, t.y / zoom)
    setFollowOffset({ x: d.dx, y: d.dy })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handleDragEnd(event: any) {
    const groupTableId = groupDragTableId
    setGroupDragTableId(null)
    setFollowOffset(null)
    if (event.canceled) return

    const { source, target, transform } = event.operation
    if (!source) return

    const sourceData = source.data as
      | { type: string; guest?: GuestDto; tableId?: number }
      | undefined

    if (sourceData?.type === "guest" && sourceData.guest) {
      if (!target) return
      const guest = sourceData.guest
      const targetId = String(target.id)

      if (targetId.startsWith("table-")) {
        const tableId = Number(targetId.replace("table-", ""))
        const table = tables.find((t) => t.id === tableId)
        if (!table) return

        // Multi-select: if dragged guest is selected, move all selected guests
        const guestsToAssign =
          selectedGuestIds.has(guest.id) && selectedGuestIds.size > 1
            ? unassigned.filter((g) => selectedGuestIds.has(g.id))
            : [guest]

        const seatsLeft = table.capacity - table.guests.length
        if (guestsToAssign.length > seatsLeft) {
          toast.error(
            guestsToAssign.length === 1
              ? `${table.name} is at full capacity`
              : `${table.name} only has ${seatsLeft} seat${seatsLeft === 1 ? "" : "s"} left`,
          )
          return
        }

        const assignedIds = new Set(guestsToAssign.map((g) => g.id))
        const updatedGuests = guestsToAssign.map((g) => ({ ...g, tableId }))
        setUnassigned((prev) => prev.filter((g) => !assignedIds.has(g.id)))
        setTables((prev) =>
          prev.map((t) =>
            t.id === tableId
              ? { ...t, guests: sortByParty([...t.guests, ...updatedGuests]) }
              : t,
          ),
        )
        setSelectedGuestIds(new Set())

        // Put a guest back in the unassigned list if the API refuses the seat
        const revert = (g: GuestDto, message: string) => {
          toast.error(`${guestDisplayName(g)}: ${message}`)
          setTables((prev) =>
            prev.map((t) =>
              t.id === tableId
                ? { ...t, guests: t.guests.filter((tg) => tg.id !== g.id) }
                : t,
            ),
          )
          setUnassigned((prev) =>
            prev.some((u) => u.id === g.id) ? prev : sortByParty([...prev, g]),
          )
        }

        for (const g of guestsToAssign) {
          updateGuest(g.id, { tableId })
            .then((result) => {
              if (!result.ok) revert(g, result.error)
            })
            .catch(() => revert(g, "Failed to save — please reload"))
        }
      }
    }

    if (sourceData?.type === "table-move" && sourceData.tableId) {
      const tableId = sourceData.tableId
      const table = tables.find((t) => t.id === tableId)
      if (!table) return

      const delta = transform as { x: number; y: number }
      // Group drag moves the whole selection; otherwise just this table.
      // Drag delta is in screen pixels — convert to canvas units.
      const ids = groupTableId === tableId ? selectedTableIds : new Set([tableId])
      const moves = moveTables(tables, ids, delta.x / zoom, delta.y / zoom)

      setTables((prev) =>
        prev.map((t) => {
          const pos = moves.get(t.id)
          return pos ? { ...t, positionX: pos.x, positionY: pos.y } : t
        }),
      )
      queuePositionSave(moves)
    }
  }

  function handleCreateTable(
    data: { name: string; capacity: number; shape: string },
    // Canvas point the table should be centred on (default: API's position)
    center?: { x: number; y: number } | null,
  ) {
    startTransition(async () => {
      try {
        let newTable = await createTable(data)
        if (center) {
          // Table sizes match droppable-table.tsx: circle 256×256, rectangle 320×160
          const [w, h] = newTable.shape === "circle" ? [256, 256] : [320, 160]
          const positionX = Math.max(0, Math.round(center.x - w / 2))
          const positionY = Math.max(0, Math.round(center.y - h / 2))
          newTable = { ...newTable, positionX, positionY }
          updateTablePosition(newTable.id, positionX, positionY).catch(() => {
            toast.error("Failed to save table position")
          })
        }
        const created = newTable
        setTables((prev) => [...prev, created])
        toast.success(`Created ${data.name}`)
      } catch {
        toast.error("Failed to create table")
      }
    })
  }

  function handleUpdateTable(
    id: number,
    data: { name?: string; capacity?: number; shape?: string },
  ) {
    startTransition(async () => {
      try {
        const updated = await updateTable(id, data)
        setTables((prev) => prev.map((t) => (t.id === id ? updated : t)))
        toast.success("Table updated")
      } catch {
        toast.error("Failed to update table")
      }
    })
  }

  function handleDeleteTable(tableId: number) {
    const table = tables.find((t) => t.id === tableId)
    if (!table) return

    // Move seated guests back to unassigned
    setUnassigned((prev) => sortByParty([...prev, ...table.guests]))
    setTables((prev) => prev.filter((t) => t.id !== tableId))

    startTransition(async () => {
      try {
        await deleteTable(tableId)
        toast.success(`Deleted ${table.name}`)
      } catch {
        // Revert
        setTables((prev) => [...prev, table])
        setUnassigned((prev) =>
          prev.filter((g) => !table.guests.some((tg) => tg.id === g.id)),
        )
        toast.error("Failed to delete table")
      }
    })
  }

  async function handleSaveLabel(guest: GuestDto, label: string) {
    setSavingLabel(true)
    try {
      const result = await setGuestLabel(guest.id, label)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      const newLabel = label.trim() || null
      const relabel = (g: GuestDto) => (g.id === guest.id ? { ...g, label: newLabel } : g)
      setTables((prev) => prev.map((t) => ({ ...t, guests: t.guests.map(relabel) })))
      setUnassigned((prev) => prev.map(relabel))
      setLabelGuest(null)
      toast.success(newLabel ? "Real name saved" : "Real name cleared")
    } catch {
      toast.error("Failed to save — please reload")
    } finally {
      setSavingLabel(false)
    }
  }

  function handleUnassignGuest(guestId: number) {
    let guest: GuestDto | undefined
    let fromTableId: number | undefined

    for (const table of tables) {
      const found = table.guests.find((g) => g.id === guestId)
      if (found) {
        guest = found
        fromTableId = table.id
        break
      }
    }
    if (!guest || fromTableId === undefined) return

    // Optimistic update
    const unassignedGuest = { ...guest, tableId: null }
    setTables((prev) =>
      prev.map((t) =>
        t.id === fromTableId
          ? { ...t, guests: t.guests.filter((g) => g.id !== guestId) }
          : t,
      ),
    )
    setUnassigned((prev) => sortByParty([...prev, unassignedGuest]))

    startTransition(async () => {
      try {
        await unassignGuest(guestId)
      } catch {
        // Revert
        setTables((prev) =>
          prev.map((t) =>
            t.id === fromTableId
              ? { ...t, guests: sortByParty([...t.guests, guest!]) }
              : t,
          ),
        )
        setUnassigned((prev) => prev.filter((g) => g.id !== guestId))
        toast.error("Failed to unassign guest")
      }
    })
  }

  function handleClearTable(tableId: number) {
    const table = tables.find((t) => t.id === tableId)
    if (!table || table.guests.length === 0) return

    const cleared = table.guests.map((g) => ({ ...g, tableId: null }))
    setTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, guests: [] } : t)),
    )
    setUnassigned((prev) => sortByParty([...prev, ...cleared]))

    startTransition(async () => {
      try {
        await Promise.all(table.guests.map((g) => unassignGuest(g.id)))
      } catch {
        // Revert
        setTables((prev) =>
          prev.map((t) => (t.id === tableId ? table : t)),
        )
        setUnassigned((prev) =>
          prev.filter((g) => !cleared.some((c) => c.id === g.id)),
        )
        toast.error("Failed to clear table")
      }
    })
  }

  function handleSelectAllGuests(ids: number[], select: boolean) {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (select ? next.add(id) : next.delete(id)))
      return next
    })
  }

  function handleToggleGuestSelect(guestId: number) {
    setSelectedGuestIds((prev) => {
      const next = new Set(prev)
      if (next.has(guestId)) next.delete(guestId)
      else next.add(guestId)
      return next
    })
  }

  return (
    <SideColorsContext.Provider value={sideColors}>
      <div className="-mx-6 -my-8 flex h-[calc(100svh-3rem)] flex-col">
        <SeatingToolbar
          totalTables={tables.length}
          totalGuests={totalGuests}
          assignedGuests={assignedGuests}
          zoom={zoom}
          onZoomIn={() => setZoom((z) => clampZoom(z + 0.1))}
          onZoomOut={() => setZoom((z) => clampZoom(z - 0.1))}
          onZoomReset={() => setZoom(1)}
          onCreateTable={handleCreateTable}
          isSuperAdmin={isSuperAdmin}
          selectedTableCount={selectedTableIds.size}
          onArrange={handleArrange}
          tableSearch={tableSearch}
          onTableSearchChange={setTableSearch}
          matchedTableCount={tableNameMatchCount}
          guestSearch={guestSearch}
          onGuestSearchChange={setGuestSearch}
          matchedGuestCount={matchedGuestIds.size}
        />
        <div className="flex flex-1 overflow-hidden">
          <DragDropProvider
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
          >
            <GuestSidebar
              guests={unassigned}
              selectedGuestIds={selectedGuestIds}
              onToggleSelect={handleToggleGuestSelect}
              onSelectAll={handleSelectAllGuests}
              isSuperAdmin={isSuperAdmin}
            />
            <SeatingCanvas
              tables={tables}
              zoom={zoom}
              onZoomChange={setZoom}
              onAddTableAt={setAddTableAt}
              onUnassignGuest={handleUnassignGuest}
              onEditGuest={setLabelGuest}
              onEditTable={setEditingTable}
              onDeleteTable={(tableId) => requestTableAction("delete", tableId)}
              onClearTable={(tableId) => requestTableAction("clear", tableId)}
              isSuperAdmin={isSuperAdmin}
              selectedTableIds={selectedTableIds}
              matchedTableIds={matchedTableIds}
              matchedGuestIds={matchedGuestIds}
              followOffset={followOffset}
              draggingTableId={groupDragTableId}
              onToggleSelectTable={handleToggleTableSelect}
              onSelectTables={handleSelectTables}
              onClearSelection={handleClearTableSelection}
            />
            <DragOverlay dropAnimation={null}>
              {(source) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const data = source.data as any

                if (data?.type === "guest" && data.guest) {
                  const guest = data.guest as GuestDto
                  const isMulti = selectedGuestIds.has(guest.id) && selectedGuestIds.size > 1

                  if (isMulti) {
                    return (
                      <div className="pointer-events-none cursor-grabbing rounded-md border border-blue-400 bg-blue-50 px-3 py-2 text-sm shadow-xl ring-1 ring-blue-300 rotate-2">
                        <div className="font-semibold text-blue-700">
                          {selectedGuestIds.size} guests
                        </div>
                        <div className="text-blue-500 text-xs truncate max-w-[160px]">
                          {guestDisplayName(guest)}{selectedGuestIds.size > 1 ? ` +${selectedGuestIds.size - 1} more` : ""}
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div className="cursor-grabbing rounded-md border bg-white px-3 py-2 text-sm shadow-xl ring-1 ring-blue-300 rotate-2 pointer-events-none">
                      <div className="font-medium">{guestDisplayName(guest)}</div>
                      {guestSubtitle(guest) && (
                        <div className="text-muted-foreground text-xs">{guestSubtitle(guest)}</div>
                      )}
                    </div>
                  )
                }

                if (data?.type === "table-move" && data.tableId) {
                  const table = tables.find((t) => t.id === data.tableId)
                  if (!table) return null
                  const isFull = table.guests.length >= table.capacity
                  const isCircle = table.shape === "circle"
                  const background = tableBackground(table.guests, sideColors)
                  const othersMoving =
                    groupDragTableId === table.id ? selectedTableIds.size - 1 : 0
                  return (
                    <div
                      style={{ zoom, ...(background ? { background } : {}) }}
                      className={`pointer-events-none relative flex cursor-grabbing flex-col items-center justify-start border-2 border-gray-400 bg-white shadow-2xl rotate-1 ${
                        isCircle
                          ? "h-64 w-64 rounded-full p-6"
                          : "h-40 w-80 rounded-lg p-4"
                      }`}
                    >
                      {othersMoving > 0 && (
                        <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-[10px] text-white">
                          +{othersMoving} table{othersMoving === 1 ? "" : "s"}
                        </Badge>
                      )}
                      <div className="mb-1 flex w-full items-center justify-center gap-1">
                        <span className="min-w-0 text-center text-xs font-semibold leading-tight break-words">{table.name}</span>
                        <Badge
                          variant={isFull ? "destructive" : "secondary"}
                          className="ml-1 text-[10px]"
                        >
                          {table.guests.length}/{table.capacity}
                        </Badge>
                      </div>
                      <div className={`w-full flex-1 space-y-0.5 overflow-y-auto ${isCircle ? "px-2 text-center" : ""}`}>
                        {table.guests.map((guest) => (
                          <div
                            key={guest.id}
                            className="text-muted-foreground block w-full truncate text-[11px]"
                          >
                            {guestTableName(guest)}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                }

                return null
              }}
            </DragOverlay>
          </DragDropProvider>
        </div>
        <CreateTableDialog
          open={addTableAt !== null}
          onOpenChange={(open) => {
            if (!open) setAddTableAt(null)
          }}
          onCreateTable={(data) => handleCreateTable(data, addTableAt)}
        />
        <ConfirmTableActionDialog
          open={confirmAction?.open ?? false}
          action={confirmAction?.action ?? "delete"}
          table={confirmAction?.table ?? null}
          onCancel={closeTableAction}
          onConfirm={() => {
            if (!confirmAction?.open) return
            const id = confirmAction.table.id
            if (confirmAction.action === "delete") handleDeleteTable(id)
            else handleClearTable(id)
            closeTableAction()
          }}
        />
        <GuestLabelDialog
          guest={labelGuest}
          pending={savingLabel}
          onClose={() => setLabelGuest(null)}
          onSave={handleSaveLabel}
        />
        <EditTableDialog
          table={editingTable}
          onClose={() => setEditingTable(null)}
          onUpdateTable={handleUpdateTable}
        />
      </div>
    </SideColorsContext.Provider>
  )
}

"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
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
import { ConfirmDeleteElementDialog, ElementDialog } from "./element-dialog"
import { FloorElementShape } from "./floor-element"
import {
  ConfirmTableActionDialog,
  type TableAction,
} from "./confirm-table-action-dialog"
import type {
  FloorElementDto,
  FloorElementInput,
  GuestDto,
  SeatingOverviewDto,
  WeddingTableDto,
} from "../types"
import { centeredPosition } from "../lib/floor-element"
import { usePositionSave } from "../lib/use-position-save"
import { guestDisplayName, guestSubtitle, guestTableName, sortByParty } from "../lib/guest-name"
import { GuestLabelDialog } from "./guest-label-dialog"
import { guestMatchesSearch, nextTableMatch, tableMatchesSearch } from "../lib/table-search"
import { setGuestLabel } from "../../guests/actions"
import { setTablesZone } from "../../zones/actions"
import type { ZoneDto } from "../../zones/types"
import { zoneTitle } from "@/lib/zone"
import {
  alignTables,
  clampGroupDelta,
  distributeTables,
  gridTables,
  moveTables,
  tableSize,
} from "../lib/table-geometry"
import {
  createTable,
  updateTable,
  updateTablePosition,
  deleteTable,
  updateGuest,
  unassignGuest,
  createElement,
  updateElement,
  updateElementPosition,
  deleteElement,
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
  // Non-table shapes on the chart (stage, speaker…)
  const [elements, setElements] = useState<FloorElementDto[]>(initialData.elements ?? [])
  const zones = useMemo(
    () =>
      [...(initialData.zones ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name, "th", { numeric: true }),
      ),
    [initialData.zones],
  )
  // Add / edit element dialog. `session` changes on every opening so the form
  // starts fresh; the rest stays while the dialog animates closed.
  const [elementDialog, setElementDialog] = useState<{
    open: boolean
    session: number
    element: FloorElementDto | null
    at: { x: number; y: number } | null
  }>({ open: false, session: 0, element: null, at: null })
  const viewportCenterRef = useRef<(() => { x: number; y: number }) | null>(null)
  const [deletingElement, setDeletingElement] = useState<{
    element: FloorElementDto
    open: boolean
  } | null>(null)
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
  const scrollToPointRef = useRef<((point: { x: number; y: number }) => void) | null>(null)
  // Table the last Enter in a search box went to; a new search starts over
  const searchPosition = useRef<{ key: string; tableId: number } | null>(null)

  // Enter in a search box: scroll to that box's next matching table
  function handleSearchNext(box: "table" | "guest") {
    const key = `${box}:${box === "table" ? tableSearch : guestSearch}`
    const matches = tables.filter((t) =>
      box === "table"
        ? tableMatchesSearch(t.name, tableSearch)
        : t.guests.some((g) => matchedGuestIds.has(g.id)),
    )
    const current = searchPosition.current
    const next = nextTableMatch(matches, current?.key === key ? current.tableId : null)
    if (!next) return
    searchPosition.current = { key, tableId: next.id }
    const { width, height } = tableSize(next.shape)
    scrollToPointRef.current?.({
      x: next.positionX + width / 2,
      y: next.positionY + height / 2,
    })
  }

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
  // Debounced fire-and-forget saves: collect moves, flush after 400ms of inactivity
  const queuePositionSave = usePositionSave(updateTablePosition, "Failed to save table position")
  const queueElementPositionSave = usePositionSave(
    updateElementPosition,
    "Failed to save element position",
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

  // Selection stays, as with Arrange. Shown once saved, so there is nothing to revert.
  function handleSetZone(zone: ZoneDto | null) {
    const ids = [...selectedTableIds]
    startTransition(async () => {
      try {
        const result = await setTablesZone(ids, zone?.id ?? null)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        const changed = new Set(ids)
        setTables((prev) =>
          prev.map((t) =>
            changed.has(t.id)
              ? { ...t, zoneId: zone?.id ?? null, zoneName: zone?.name ?? null }
              : t,
          ),
        )
        const count = `${ids.length} table${ids.length === 1 ? "" : "s"}`
        toast.success(zone ? `${count} set to ${zoneTitle(zone.name)}` : `${count} taken out of their zone`)
      } catch {
        toast.error("Failed to set the zone")
      }
    })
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
      | { type: string; guest?: GuestDto; tableId?: number; elementId?: number }
      | undefined

    if (sourceData?.type === "element-move" && sourceData.elementId) {
      const elementId = sourceData.elementId
      const element = elements.find((el) => el.id === elementId)
      if (!element) return
      const delta = transform as { x: number; y: number }
      // Drag delta is in screen pixels — convert to canvas units
      const x = Math.max(0, Math.round(element.positionX + delta.x / zoom))
      const y = Math.max(0, Math.round(element.positionY + delta.y / zoom))
      setElements((prev) =>
        prev.map((el) => (el.id === elementId ? { ...el, positionX: x, positionY: y } : el)),
      )
      queueElementPositionSave(new Map([[elementId, { x, y }]]))
      return
    }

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
    data: { name?: string; capacity?: number; shape?: string; zoneId?: number },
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

  function openElementDialog(
    element: FloorElementDto | null,
    at: { x: number; y: number } | null = null,
  ) {
    setElementDialog((prev) => ({ open: true, session: prev.session + 1, element, at }))
  }

  function handleSubmitElement(data: FloorElementInput) {
    const { element, at } = elementDialog
    startTransition(async () => {
      try {
        if (element) {
          const updated = await updateElement(element.id, data)
          setElements((prev) => prev.map((el) => (el.id === element.id ? updated : el)))
          toast.success("Element updated")
        } else {
          // Centred on the right-clicked point, or (toolbar button) on the
          // middle of what is on screen
          const center = at ?? viewportCenterRef.current?.()
          const position = center ? centeredPosition(center, data.width, data.height) : {}
          const created = await createElement({ ...data, ...position })
          setElements((prev) => [...prev, created])
          toast.success(`Added ${created.label}`)
        }
      } catch {
        toast.error(element ? "Failed to update element" : "Failed to add element")
      }
    })
  }

  function handleRotateElement(element: FloorElementDto, rotation: number) {
    const previous = element.rotation ?? 0
    const setRotation = (value: number) =>
      setElements((prev) =>
        prev.map((el) => (el.id === element.id ? { ...el, rotation: value } : el)),
      )
    setRotation(rotation)
    updateElement(element.id, { rotation }).catch(() => {
      setRotation(previous)
      toast.error("Failed to save rotation")
    })
  }

  function handleDeleteElement(element: FloorElementDto) {
    setElements((prev) => prev.filter((el) => el.id !== element.id))
    startTransition(async () => {
      try {
        await deleteElement(element.id)
        toast.success(`Deleted ${element.label}`)
      } catch {
        setElements((prev) => [...prev, element].sort((a, b) => a.id - b.id))
        toast.error("Failed to delete element")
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
          onAddElement={() => openElementDialog(null)}
          isSuperAdmin={isSuperAdmin}
          selectedTableCount={selectedTableIds.size}
          onArrange={handleArrange}
          zones={zones}
          onSetZone={handleSetZone}
          tableSearch={tableSearch}
          onTableSearchChange={setTableSearch}
          onTableSearchNext={() => handleSearchNext("table")}
          matchedTableCount={tableNameMatchCount}
          guestSearch={guestSearch}
          onGuestSearchChange={setGuestSearch}
          onGuestSearchNext={() => handleSearchNext("guest")}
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
              scrollToPointRef={scrollToPointRef}
              onAddTableAt={setAddTableAt}
              elements={elements}
              viewportCenterRef={viewportCenterRef}
              onAddElementAt={(at) => openElementDialog(null, at)}
              onEditElement={openElementDialog}
              onDeleteElement={(element) => setDeletingElement({ element, open: true })}
              onRotateElement={handleRotateElement}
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

                if (data?.type === "element-move" && data.elementId) {
                  const element = elements.find((el) => el.id === data.elementId)
                  if (!element) return null
                  return (
                    <div style={{ zoom }} className="pointer-events-none cursor-grabbing">
                      <FloorElementShape element={element} className="shadow-xl" />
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
                      {table.zoneName && (
                        <div className="mb-1 w-full truncate text-center text-[10px] font-medium">
                          {zoneTitle(table.zoneName)}
                        </div>
                      )}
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
        <ElementDialog
          open={elementDialog.open}
          session={elementDialog.session}
          element={elementDialog.element}
          onOpenChange={(open) => setElementDialog((prev) => ({ ...prev, open }))}
          onSubmit={handleSubmitElement}
        />
        <ConfirmDeleteElementDialog
          open={deletingElement?.open ?? false}
          element={deletingElement?.element ?? null}
          onCancel={() => setDeletingElement((prev) => (prev ? { ...prev, open: false } : prev))}
          onConfirm={() => {
            if (!deletingElement?.open) return
            handleDeleteElement(deletingElement.element)
            setDeletingElement((prev) => (prev ? { ...prev, open: false } : prev))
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
          zones={zones}
          onClose={() => setEditingTable(null)}
          onUpdateTable={handleUpdateTable}
        />
      </div>
    </SideColorsContext.Provider>
  )
}

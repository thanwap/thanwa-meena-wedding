"use client"

import { useState } from "react"
import { RiContractLeftLine, RiContractRightLine } from "@remixicon/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DraggableGuest } from "./draggable-guest"
import type { GuestDto } from "../types"
import { matchesGuestSearch } from "../lib/guest-name"

interface GuestSidebarProps {
  guests: GuestDto[]
  selectedGuestIds: Set<number>
  onToggleSelect: (id: number) => void
  onSelectAll: (ids: number[], select: boolean) => void
  isSuperAdmin?: boolean
}

export function GuestSidebar({ guests, selectedGuestIds, onToggleSelect, onSelectAll, isSuperAdmin = false }: GuestSidebarProps) {
  const [search, setSearch] = useState("")
  const [collapsed, setCollapsed] = useState(false)

  const filtered = guests.filter((g) => matchesGuestSearch(g, search))

  const selectedCount = selectedGuestIds.size
  const filteredIds = filtered.map((g) => g.id)
  const allFilteredSelected = filtered.length > 0 && filtered.every((g) => selectedGuestIds.has(g.id))
  const someFilteredSelected = !allFilteredSelected && filtered.some((g) => selectedGuestIds.has(g.id))

  if (collapsed) {
    return (
      <div className="flex h-full w-10 flex-shrink-0 flex-col items-center gap-2 border-r bg-gray-50 py-2">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setCollapsed(false)}
          aria-label="Expand unassigned guests"
          title="Expand unassigned guests"
        >
          <RiContractRightLine />
        </Button>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="text-xs font-semibold text-gray-600 hover:text-gray-900 [writing-mode:vertical-rl]"
        >
          Unassigned ({guests.length})
        </button>
        {isSuperAdmin && selectedCount > 0 && (
          <span className="rounded-full bg-blue-500 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {selectedCount}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex h-full w-72 flex-shrink-0 flex-col border-r bg-gray-50">
      <div className="border-b p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Unassigned ({guests.length})</h3>
          <div className="flex items-center gap-1">
            {isSuperAdmin && selectedCount > 0 && (
              <span className="rounded-full bg-blue-500 px-2 py-0.5 text-[11px] font-medium text-white">
                {selectedCount} selected
              </span>
            )}
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse unassigned guests"
              title="Collapse"
            >
              <RiContractLeftLine />
            </Button>
          </div>
        </div>
        <Input
          placeholder="Search guests..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 text-sm"
        />
      </div>
      {isSuperAdmin && filtered.length > 0 && (
        <div className="border-b px-3 py-2">
          <button
            onClick={() => onSelectAll(filteredIds, !allFilteredSelected)}
            className="flex items-center gap-2 text-xs text-gray-600 hover:text-gray-900"
          >
            <span
              className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border text-[10px] font-bold transition-colors ${
                allFilteredSelected
                  ? "border-blue-500 bg-blue-500 text-white"
                  : someFilteredSelected
                    ? "border-blue-400 bg-blue-100 text-blue-500"
                    : "border-gray-300 text-transparent"
              }`}
            >
              {someFilteredSelected ? "−" : "✓"}
            </span>
            {allFilteredSelected ? "Deselect all" : "Select all"}
            {search && ` (${filtered.length})`}
          </button>
        </div>
      )}
      <div className="flex-1 space-y-1 overflow-y-auto p-3">
        {filtered.length === 0 && (
          <p className="text-muted-foreground py-4 text-center text-xs">
            {guests.length === 0
              ? "No guests generated yet"
              : "No matches found"}
          </p>
        )}
        {filtered.map((guest) => (
          <DraggableGuest
            key={guest.id}
            guest={guest}
            isSelected={selectedGuestIds.has(guest.id)}
            onToggleSelect={onToggleSelect}
            isSuperAdmin={isSuperAdmin}
          />
        ))}
      </div>
    </div>
  )
}

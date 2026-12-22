import type { RsvpSide } from "@/lib/side-colors"
import type { ZoneDto } from "../zones/types"

export interface GuestDto {
  id: number
  rsvpId: number
  tableId: number | null
  name: string
  sortOrder: number
  rsvpName: string
  /** Real name an admin gave a generated companion; `name` stays as generated. */
  label: string | null
  /** Side of the guest's RSVP, set on /admin/rsvps */
  rsvpSide?: RsvpSide | null
}

export interface WeddingTableDto {
  id: number
  name: string
  capacity: number
  shape: "circle" | "rectangle"
  positionX: number
  positionY: number
  guests: GuestDto[]
  zoneId?: number | null
  zoneName?: string | null
}

export type FloorElementShape = "circle" | "rectangle"

/** Non-table shape on the chart (stage, speaker…): a label, no seats. */
export interface FloorElementDto {
  id: number
  label: string
  shape: FloorElementShape
  positionX: number
  positionY: number
  width: number
  height: number
  /** Degrees clockwise, 0–359; rectangles only (missing from an older API) */
  rotation?: number
}

export interface FloorElementInput {
  label: string
  shape: FloorElementShape
  width: number
  height: number
  rotation: number
}

export interface SeatingOverviewDto {
  tables: WeddingTableDto[]
  unassignedGuests: GuestDto[]
  /** Missing from an API older than the floor-elements release */
  elements?: FloorElementDto[] | null
  /** Missing from an API older than the zones release */
  zones?: ZoneDto[] | null
}

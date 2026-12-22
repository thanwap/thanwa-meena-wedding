export interface ZoneDto {
  id: number
  name: string
  /** How to walk there; guests see it on /table */
  directions: string | null
  tableCount: number
}

export const ZONE_NAME_MAX = 50
export const ZONE_DIRECTIONS_MAX = 200

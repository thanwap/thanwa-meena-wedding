/** Which family a party belongs to; set by an admin on the RSVP. */
export type RsvpSide = "groom" | "bride"

export interface SideColors {
  groom: string
  bride: string
}

export const DEFAULT_SIDE_COLORS: SideColors = { groom: "#dbeafe", bride: "#fce7f3" }

export const SIDE_LABELS: Record<RsvpSide, string> = { groom: "เจ้าบ่าว", bride: "เจ้าสาว" }

/** Pastel swatches offered on the settings page. */
export const SIDE_COLOR_SWATCHES = [
  "#dbeafe", "#e0e7ff", "#cffafe", "#d1fae5", "#ecfccb",
  "#fef9c3", "#ffedd5", "#fee2e2", "#fce7f3", "#f3e8ff",
]

/** Lowest HSL lightness a table background may have, so dark text on it stays readable. */
export const MIN_TINT_LIGHTNESS = 0.9

const HEX = /^#([0-9a-f]{6})$/i

export function isHexColor(value: string): boolean {
  return HEX.test(value)
}

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h =
    max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6
  return [h, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  const channel = (n: number) => {
    const k = (n + h * 12) % 12
    const a = s * Math.min(l, 1 - l)
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0")
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * The colour a table is actually painted with: the admin's pick, lifted to at least
 * MIN_TINT_LIGHTNESS so names stay readable even if a dark colour was chosen.
 */
export function tableTint(hex: string): string {
  if (!isHexColor(hex)) return "#ffffff"
  const [h, s, l] = hexToHsl(hex)
  if (l >= MIN_TINT_LIGHTNESS) return hex.toLowerCase()
  return hslToHex(h, s, MIN_TINT_LIGHTNESS)
}

/** Which sides are seated at a table, in a fixed order (groom first). */
export function sidesAtTable(guests: { rsvpSide?: RsvpSide | null }[]): RsvpSide[] {
  const present = new Set(guests.map((g) => g.rsvpSide).filter(Boolean))
  return (["groom", "bride"] as const).filter((s) => present.has(s))
}

/**
 * CSS `background` for a table: none when no guest has a side, one tint for one side,
 * and a hard half/half split (groom left, bride right) when both sides sit there.
 */
export function tableBackground(
  guests: { rsvpSide?: RsvpSide | null }[],
  colors: SideColors,
): string | undefined {
  const sides = sidesAtTable(guests)
  if (sides.length === 0) return undefined
  if (sides.length === 1) return tableTint(colors[sides[0]])
  const groom = tableTint(colors.groom)
  const bride = tableTint(colors.bride)
  return `linear-gradient(90deg, ${groom} 50%, ${bride} 50%)`
}

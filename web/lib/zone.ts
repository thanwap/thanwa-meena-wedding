/** Shown in admin where a table has no zone. */
export const NO_ZONE_LABEL = "ไม่ระบุโซน"

/** Admins may already have typed "โซน" (or "Zone") in the zone's name. */
export function zoneTitle(name: string): string {
  return /^(โซน|zone)/i.test(name) ? name : `โซน ${name}`
}

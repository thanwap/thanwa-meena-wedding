export const SUPER_ADMIN_ROLE = "super_admin"

/** Admin pages a viewer may not open at all (proxy redirects them to /admin). */
export const SUPER_ADMIN_ROUTES = ["/admin/users", "/admin/gifts"] as const

export function isSuperAdminRoute(pathname: string): boolean {
  return SUPER_ADMIN_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

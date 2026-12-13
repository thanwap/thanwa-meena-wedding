import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { requestId, timed } from "@/lib/timing"
import { auth } from "@/auth"
import { apiFetch } from "@/lib/api"

export async function adminFetch(path: string, options?: RequestInit): Promise<Response> {
  const rid = requestId(await headers())
  const route = path.split("?")[0] // keep guest names in search out of the logs
  const session = await timed(rid, `adminFetch auth ${route}`, () => auth())
  if (!session?.idToken) {
    redirect("/api/auth/force-signout")
  }

  // Multipart bodies need fetch to set Content-Type itself (it adds the boundary)
  const isFormData = options?.body instanceof FormData

  const res = await timed(rid, `adminFetch fetch ${route}`, () => apiFetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.idToken}`,
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options?.headers ?? {}),
    },
  }))

  if (res.status === 401) {
    redirect("/api/auth/force-signout")
  }

  return res
}

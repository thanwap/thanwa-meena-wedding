// TEMPORARY: timing logs to find where /admin/rsvps spends ~1.2 s. Remove once diagnosed.

/** When this server instance loaded the module: a small `age` on a log line means a cold start. */
const bootAt = Date.now()

/**
 * Runs `fn` and logs one line:
 * `[timing] <rid> <label> <ms>ms start=<ISO> age=<instance age>ms`.
 * `start` is wall-clock, so lines can be lined up with Railway's HTTP log.
 */
export async function timed<T>(rid: string, label: string, fn: () => Promise<T>): Promise<T> {
  const start = Date.now()
  try {
    return await fn()
  } finally {
    console.log(
      `[timing] ${rid} ${label} ${Date.now() - start}ms start=${new Date(start).toISOString()} age=${start - bootAt}ms`,
    )
  }
}

/** Short request id from Vercel's `x-vercel-id` (shared by the proxy and the page of one request). */
export function requestId(h: Headers): string {
  return h.get("x-vercel-id")?.split("::").pop() ?? "local"
}

/**
 * TEMPORARY probe: splits a call to the API into DNS, TCP, TLS and HTTP so we can see
 * where ~550 ms goes between Vercel and Railway. Only GETs /health (no data touched).
 * Run it from `after()` so it never delays the page.
 */
export async function probeApi(rid: string): Promise<void> {
  const base = process.env.DOTNET_API_URL
  if (!base) return
  const { hostname } = new URL(base)
  const { lookup } = await import("node:dns/promises")
  const tls = await import("node:tls")
  const { apiFetch } = await import("@/lib/api")

  const log = (label: string, ms: number, extra = "") =>
    console.log(`[probe] ${rid} ${label} ${ms}ms ${extra}`.trim())

  try {
    let t = Date.now()
    const { address } = await lookup(hostname)
    log("dns", Date.now() - t, `ip=${address}`)

    // A brand-new connection, timed in phases
    t = Date.now()
    await new Promise<void>((resolve, reject) => {
      const socket = tls.connect({ host: address, port: 443, servername: hostname })
      socket.once("connect", () => log("tcp connect", Date.now() - t))
      socket.once("secureConnect", () => {
        log("tcp+tls handshake", Date.now() - t, `proto=${socket.getProtocol()}`)
        socket.destroy()
        resolve()
      })
      socket.once("error", reject)
      socket.setTimeout(5000, () => socket.destroy(new Error("timeout")))
    })

    // Same fetch path as real calls: first may reuse a pooled connection, second should
    for (const n of [1, 2, 3]) {
      t = Date.now()
      const res = await apiFetch("/health")
      log(`fetch #${n}`, Date.now() - t, `status=${res.status}`)
      await res.arrayBuffer()
    }
  } catch (e) {
    console.log(`[probe] ${rid} failed`, e)
  }
}

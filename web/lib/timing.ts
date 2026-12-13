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
 * where ~550 ms goes between Vercel and Railway, and compares the round-trip to
 * Cloudflare (a candidate proxy in front of the API). Only GETs /health on the API
 * (no data touched) and Cloudflare's public /cdn-cgi/trace.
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

  // A brand-new connection, timed in phases (TCP connect = one round-trip)
  const handshake = (name: string, host: string, servername: string) => {
    const t = Date.now()
    return new Promise<void>((resolve, reject) => {
      const socket = tls.connect({ host, port: 443, servername })
      socket.once("connect", () => log(`${name} tcp connect`, Date.now() - t))
      socket.once("secureConnect", () => {
        log(`${name} tcp+tls handshake`, Date.now() - t, `proto=${socket.getProtocol()}`)
        socket.destroy()
        resolve()
      })
      socket.once("error", reject)
      socket.setTimeout(5000, () => socket.destroy(new Error("timeout")))
    })
  }

  try {
    let t = Date.now()
    const { address } = await lookup(hostname)
    log("dns", Date.now() - t, `ip=${address}`)

    await handshake("railway", address, hostname)
    await handshake("cloudflare", "1.1.1.1", "one.one.one.one")

    // Which Cloudflare data centre Vercel lands on (colo=SIN would be Singapore)
    t = Date.now()
    const trace = await (await fetch("https://1.1.1.1/cdn-cgi/trace", { cache: "no-store" })).text()
    const colo = trace.match(/^colo=(.*)$/m)?.[1] ?? "?"
    log("cloudflare fetch", Date.now() - t, `colo=${colo}`)

    // Same fetch path as real calls. Distinct URLs so Next doesn't memoize them:
    // #1 may open a connection, #2 and #3 should reuse it if keep-alive works.
    for (const n of [1, 2, 3]) {
      t = Date.now()
      const res = await apiFetch(`/health?probe=${n}`, { cache: "no-store" })
      log(`fetch #${n}`, Date.now() - t, `status=${res.status}`)
      await res.arrayBuffer()
    }

    // The same API behind Cloudflare's proxy (candidate replacement for DOTNET_API_URL)
    const cfApi = "https://api.frommeenatothanwaforever.com"
    const secret = process.env.API_GATEWAY_SECRET ?? ""
    await handshake("cf-api", new URL(cfApi).hostname, new URL(cfApi).hostname)
    for (const n of [1, 2, 3]) {
      t = Date.now()
      const res = await fetch(`${cfApi}/health?probe=${n}`, {
        cache: "no-store",
        headers: { "X-Gateway-Secret": secret },
      })
      log(`cf-api fetch #${n}`, Date.now() - t, `status=${res.status} cf-ray=${res.headers.get("cf-ray")}`)
      await res.arrayBuffer()
    }
  } catch (e) {
    console.log(`[probe] ${rid} failed`, e)
  }
}

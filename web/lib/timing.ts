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

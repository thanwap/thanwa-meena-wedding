"use client"

import { useEffect, useRef, useState } from "react"

type Snapshot = {
  innerH: number
  innerW: number
  clientH: number
  vvH: number
  vvTop: number
  svh: number
  lvh: number
  dvh: number
  vh: number
}

const KEYS: Array<keyof Snapshot> = ["innerH", "innerW", "clientH", "vvH", "vvTop", "svh", "lvh", "dvh", "vh"]
const UNITS = ["svh", "lvh", "dvh", "vh"] as const

const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, Menlo, monospace",
  fontSize: 12,
  lineHeight: 1.45,
}

/** Live readout of every viewport height the landing page depends on, plus a
    log line each time one of them changes. Values are polled once per frame
    so a change is caught even if the browser fires no resize event. */
export function ViewportProbe() {
  const rulers = useRef<Partial<Record<(typeof UNITS)[number], HTMLDivElement | null>>>({})
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [info, setInfo] = useState("")
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const start = performance.now()
    let prev: Snapshot | null = null
    let scrolledAt = -Infinity
    let focused = false
    let raf = 0

    const read = (): Snapshot => {
      const vv = window.visualViewport
      const unit = (u: (typeof UNITS)[number]) => Math.round(rulers.current[u]?.offsetHeight ?? 0)
      return {
        innerH: window.innerHeight,
        innerW: window.innerWidth,
        clientH: document.documentElement.clientHeight,
        vvH: Math.round(vv?.height ?? 0),
        vvTop: Math.round(vv?.offsetTop ?? 0),
        svh: unit("svh"),
        lvh: unit("lvh"),
        dvh: unit("dvh"),
        vh: unit("vh"),
      }
    }
    const add = (line: string) => {
      const t = ((performance.now() - start) / 1000).toFixed(1).padStart(5)
      setLog((l) => [...l.slice(-199), `${t}s ${line}`])
    }

    const tick = () => {
      const cur = read()
      if (!prev) {
        add(`start ${KEYS.map((k) => `${k}=${cur[k]}`).join(" ")}`)
        setInfo(
          [
            navigator.userAgent,
            `scroll-driven animations (view()): ${CSS.supports("animation-timeline: view()") ? "supported" : "NOT supported"}`,
            `devicePixelRatio: ${window.devicePixelRatio}`,
          ].join("\n"),
        )
        setSnap(cur)
      } else {
        const p = prev
        const changed = KEYS.filter((k) => cur[k] !== p[k])
        if (changed.length) {
          const ctx = [focused ? "input-focused" : "", performance.now() - scrolledAt < 300 ? "scrolling" : ""]
            .filter(Boolean)
            .join(",")
          add(`${changed.map((k) => `${k} ${p[k]}→${cur[k]}`).join("  ")}${ctx ? `  [${ctx}]` : ""}`)
          setSnap(cur)
        }
      }
      prev = cur
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    const onScroll = () => {
      scrolledAt = performance.now()
    }
    const onFocus = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement) {
        focused = true
        add("input focus (keyboard opening)")
      }
    }
    const onBlur = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement) {
        focused = false
        add("input blur (keyboard closing)")
      }
    }
    const onResize = () => add("window resize event")
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onResize)
    document.addEventListener("focusin", onFocus)
    document.addEventListener("focusout", onBlur)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onResize)
      document.removeEventListener("focusin", onFocus)
      document.removeEventListener("focusout", onBlur)
    }
  }, [])

  const report = `${info}\n\n${log.join("\n")}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard can be blocked in in-app browsers — the log stays selectable below
    }
  }

  return (
    <main style={{ background: "#FAF7F0", color: "#1C2A18", minHeight: "100vh" }}>
      {/* Invisible rulers — one per viewport unit, measured every frame */}
      {UNITS.map((u) => (
        <div
          key={u}
          aria-hidden
          ref={(el) => {
            rulers.current[u] = el
          }}
          style={{ position: "fixed", top: 0, left: 0, width: 0, height: `100${u}`, visibility: "hidden", pointerEvents: "none" }}
        />
      ))}

      {/* Live readout, pinned to the top */}
      <div
        style={{
          ...mono,
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "rgba(28,42,24,0.92)",
          color: "#FAF7F0",
          padding: "8px 12px",
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "2px 12px",
        }}
      >
        {snap ? KEYS.map((k) => <span key={k}>{k} {snap[k]}</span>) : <span>measuring…</span>}
      </div>

      <div style={{ padding: "16px", maxWidth: 480, margin: "0 auto" }}>
        <h1 style={{ fontSize: 20, fontWeight: 600 }}>Viewport debug</h1>
        <ol style={{ fontFamily: "var(--font-thai)", fontSize: 15, lineHeight: 1.7, paddingLeft: 20, listStyle: "decimal", marginTop: 8 }}>
          <li>เลื่อนลงช้า ๆ แล้วเลื่อนขึ้น ดูว่าตัวเลขด้านบนเปลี่ยนไหม</li>
          <li>แตะช่องพิมพ์ด้านล่าง พิมพ์ 2–3 ตัว แล้วปิดคีย์บอร์ด</li>
          <li>เลื่อนผ่านกล่อง A และ B ด้านล่าง ดูว่ากล่องไหนสั่น</li>
          <li>กลับขึ้นมากด “คัดลอกผล” แล้วส่งให้ Claude</li>
        </ol>

        <input
          type="text"
          placeholder="แตะเพื่อทดสอบคีย์บอร์ด"
          className="rsvp-input"
          style={{ marginTop: 16 }}
        />

        <button type="button" onClick={copy} className="btn-secondary" style={{ marginTop: 16 }}>
          {copied ? "คัดลอกแล้ว ✓" : "คัดลอกผล"}
        </button>

        <pre style={{ ...mono, marginTop: 16, whiteSpace: "pre-wrap", wordBreak: "break-word", userSelect: "text", WebkitUserSelect: "text" }}>
          {report}
        </pre>

        {/* Same heading style twice: A uses the landing page's scroll-driven
            reveal, B is static. If only A stutters, the reveal is the cause. */}
        {Array.from({ length: 6 }, (_, i) => {
          const animated = i % 2 === 0
          return (
            <div
              key={i}
              className={animated ? "reveal" : undefined}
              style={{
                marginTop: 220,
                padding: "28px 16px",
                textAlign: "center",
                borderRadius: 20,
                border: "1px solid #E8C3BE",
                background: animated ? "#F0EBE1" : "#fff",
              }}
            >
              <p style={{ ...mono, color: "#877A6A" }}>{animated ? "A — scroll animation (.reveal)" : "B — no animation"}</p>
              <p className="font-[family-name:var(--font-display)] font-light italic" style={{ fontSize: 40 }}>
                Event Details
              </p>
              <p style={{ fontFamily: "var(--font-thai)", fontSize: 16 }}>วันเสาร์ที่ 26 ธันวาคม 2569</p>
            </div>
          )
        })}
        <div style={{ height: 400 }} />
      </div>
    </main>
  )
}

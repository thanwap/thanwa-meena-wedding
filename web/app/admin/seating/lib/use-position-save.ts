import { useRef } from "react"
import { toast } from "sonner"

type Moves = Map<number, { x: number; y: number }>

/**
 * Debounced fire-and-forget position save: collects moves and flushes them
 * after `delay` ms of inactivity, one `save` call per id.
 */
export function usePositionSave(
  save: (id: number, x: number, y: number) => Promise<void>,
  errorMessage: string,
  delay = 400,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<Moves>(new Map())

  return function queue(moves: Moves) {
    for (const [id, pos] of moves) pending.current.set(id, pos)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const entries = Array.from(pending.current.entries())
      pending.current.clear()
      for (const [id, pos] of entries) {
        save(id, pos.x, pos.y).catch(() => toast.error(errorMessage))
      }
    }, delay)
  }
}

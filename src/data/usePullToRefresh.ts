import { useRef } from 'react'
import type { TouchEvent } from 'react'

const PULL_THRESHOLD = 70

export function usePullToRefresh(onRefresh: () => void | Promise<void>) {
  const startY = useRef<number | null>(null)
  const ready = useRef(false)

  function onTouchStart(event: TouchEvent<HTMLElement>) {
    if (event.currentTarget.scrollTop > 0) {
      startY.current = null
      ready.current = false
      return
    }
    startY.current = event.touches[0]?.clientY ?? null
    ready.current = false
  }

  function onTouchMove(event: TouchEvent<HTMLElement>) {
    if (startY.current === null) return
    const y = event.touches[0]?.clientY
    if (y === undefined) return
    const delta = y - startY.current
    ready.current = delta >= PULL_THRESHOLD && event.currentTarget.scrollTop === 0
  }

  function onTouchEnd() {
    if (startY.current !== null && ready.current) void onRefresh()
    startY.current = null
    ready.current = false
  }

  return { onTouchStart, onTouchMove, onTouchEnd }
}

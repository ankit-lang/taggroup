'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Re-renders the current admin page the moment the next scheduled item goes live, so its
 * "Scheduled" badge turns into "Published" without a manual refresh. Pass the go-live
 * times (ISO) of every scheduled item on the page.
 */
export function RefreshWhenScheduledGoesLive({ times }: { times: (string | null | undefined)[] }) {
  const router = useRouter()
  const key = times.filter(Boolean).join('|')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const now = Date.now()
    const next = key
      .split('|')
      .map((t) => new Date(t).getTime())
      .filter((t) => Number.isFinite(t) && t > now)
      .sort((a, b) => a - b)[0]
    if (!next) return

    // setTimeout caps at ~24.8 days; re-check daily for anything further out.
    const delay = Math.min(next - now + 1000, 24 * 60 * 60 * 1000)
    const timer = setTimeout(() => {
      if (Date.now() >= next) router.refresh()
      else setTick((t) => t + 1) // still in the future: wait again
    }, delay)

    // Catch up after the laptop sleeps or the tab was in the background.
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() >= next) router.refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [key, tick, router])

  return null
}

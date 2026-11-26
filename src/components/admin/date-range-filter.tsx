'use client'

import * as React from 'react'
import { toIstInputValue } from '@/lib/blog-schedule'

export type DateRange = { from: string; to: string } // 'YYYY-MM-DD' (IST) or ''

/** IST calendar day ('YYYY-MM-DD') of a timestamp. */
export function istDay(iso: string | null | undefined) {
  return toIstInputValue(iso).slice(0, 10)
}

/** True when the timestamp's IST day falls inside the (inclusive) range. Empty ends are open. */
export function inRange(iso: string | null | undefined, range: DateRange) {
  if (!range.from && !range.to) return true
  const day = istDay(iso)
  if (!day) return false
  if (range.from && day < range.from) return false
  if (range.to && day > range.to) return false
  return true
}

function today() {
  return istDay(new Date().toISOString())
}
function daysAgo(n: number) {
  return istDay(new Date(Date.now() - n * 86_400_000).toISOString())
}

const PRESETS: { key: string; label: string; range: () => DateRange }[] = [
  { key: 'all', label: 'Any time', range: () => ({ from: '', to: '' }) },
  { key: 'today', label: 'Today', range: () => ({ from: today(), to: today() }) },
  { key: '7', label: 'Last 7 days', range: () => ({ from: daysAgo(6), to: today() }) },
  { key: '30', label: 'Last 30 days', range: () => ({ from: daysAgo(29), to: today() }) },
  { key: 'month', label: 'This month', range: () => ({ from: today().slice(0, 8) + '01', to: today() }) },
  { key: 'custom', label: 'Custom range…', range: () => ({ from: daysAgo(29), to: today() }) },
]

const box = 'h-9 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500'

/** Preset dropdown + from/to date pickers (dates are India time). */
export function DateRangeFilter({ value, onChange, label = 'Date' }: { value: DateRange; onChange: (r: DateRange) => void; label?: string }) {
  const [preset, setPreset] = React.useState(value.from || value.to ? 'custom' : 'all')

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`${label} range`}
        value={preset}
        onChange={e => {
          const p = PRESETS.find(x => x.key === e.target.value)!
          setPreset(p.key)
          onChange(p.range())
        }}
        className={box}
      >
        {PRESETS.map(p => <option key={p.key} value={p.key}>{p.key === 'all' ? `${label}: any time` : p.label}</option>)}
      </select>
      {preset !== 'all' && (
        <>
          <input type="date" aria-label="From" value={value.from} max={value.to || undefined}
            onChange={e => { setPreset('custom'); onChange({ ...value, from: e.target.value }) }} className={box} />
          <span className="text-xs text-slate-400">to</span>
          <input type="date" aria-label="To" value={value.to} min={value.from || undefined}
            onChange={e => { setPreset('custom'); onChange({ ...value, to: e.target.value }) }} className={box} />
        </>
      )}
    </div>
  )
}

export const selectBox = box

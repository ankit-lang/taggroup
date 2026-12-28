import { CLIENT_SECTORS_ROW_1, CLIENT_SECTORS_ROW_2, type ClientSector } from '@/data/client-sectors'

/** Two auto-scrolling rows of client sector cards (replaces the old logo marquee). */
export function ClientSectors() {
  return (
    <div className="sector-rows" role="list" aria-label="Selected clients by sector">
      <SectorRow items={CLIENT_SECTORS_ROW_1} />
      <SectorRow items={CLIENT_SECTORS_ROW_2} reverse />
    </div>
  )
}

function SectorRow({ items, reverse }: { items: ClientSector[]; reverse?: boolean }) {
  if (!items.length) return null
  // The track holds the list twice so the scroll can loop seamlessly (-50%).
  // Repeat short lists so one copy is always wider than the screen.
  const copy = items.length < 8 ? [...items, ...items] : items
  return (
    <div className={`logo-marquee sector-marquee${reverse ? ' rev' : ''}`}>
      <div className="logo-track">
        {[...copy, ...copy].map((s, i) => (
          <div key={i} className="sector-card" role={i < items.length ? 'listitem' : undefined} aria-hidden={i >= items.length || undefined}>
            <span className="sector-bar" aria-hidden="true" />
            <strong>{s.title}</strong>
            <span className="sector-desc">{s.desc}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * A fixed preview grid (home page): the first `max` sectors from both rows, no repeats.
 * CSS shows 8 on desktop and 4 on phones; the full list lives on About → Credentials.
 */
export function ClientSectorsPreview({ max = 8 }: { max?: number }) {
  const items = [...CLIENT_SECTORS_ROW_1, ...CLIENT_SECTORS_ROW_2].slice(0, max)
  return (
    <div className="sector-grid" role="list" aria-label="Selected clients by sector">
      {items.map(s => (
        <div key={s.title} className="sector-card" role="listitem">
          <span className="sector-bar" aria-hidden="true" />
          <strong>{s.title}</strong>
          <span className="sector-desc">{s.desc}</span>
        </div>
      ))}
    </div>
  )
}

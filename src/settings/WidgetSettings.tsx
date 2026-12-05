/**
 * Dashboard widget settings.
 *
 * Picks which saved station platforms the Even Hub Dashboard widget shows:
 * - Station 1 (required): Card view + left column of Expanded view
 * - Station 2 (optional): right column of Expanded view
 *
 * Values are written to plain bridge storage keys that
 * public/widget/manifest.json reads via source.localStorage.
 */

import { useEffect, useState } from 'react'
import type { FavoriteEntry } from '../types'
import {
  getWidgetSettings,
  saveWidgetTarget,
  hasBridge,
  type WidgetTargetSetting,
} from '../lib/storage'
import { getStation } from './search'

interface Props {
  favorites: FavoriteEntry[]
}

type Slot = 'primary' | 'secondary'
type Status = { kind: 'idle' } | { kind: 'saved' } | { kind: 'error'; message: string }

const NONE = ''

function encode(t: WidgetTargetSetting | null): string {
  return t ? `${t.stationId}|${t.platform}` : NONE
}

function decode(v: string): WidgetTargetSetting | null {
  if (!v) return null
  const [stationId, platform] = v.split('|')
  return { stationId, platform: Number(platform) }
}

function labelFor(t: WidgetTargetSetting): string {
  const station = getStation(t.stationId)
  if (!station) return `${t.stationId} (not found)`
  const agency = station.agency === 'BA' ? 'BART' : 'Muni'
  const plat = station.platformLabels[t.platform] ?? `Platform ${t.platform + 1}`
  return `${station.name} (${agency}) — ${plat}`
}

const selectStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.75rem',
  fontSize: '0.9rem',
  background: '#252540',
  color: '#e0e0e0',
  border: '1px solid #444',
  borderRadius: '0.5rem',
  outline: 'none',
  boxSizing: 'border-box',
}

const labelStyle: React.CSSProperties = {
  fontSize: '0.8rem',
  color: '#999',
  marginBottom: '0.25rem',
  display: 'block',
}

const hintStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  color: '#666',
  marginTop: '0.2rem',
}

export function WidgetSettings({ favorites }: Props) {
  const [primary, setPrimary] = useState<WidgetTargetSetting | null>(null)
  const [secondary, setSecondary] = useState<WidgetTargetSetting | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState<Record<Slot, Status>>({
    primary: { kind: 'idle' },
    secondary: { kind: 'idle' },
  })

  useEffect(() => {
    getWidgetSettings().then((s) => {
      setPrimary(s.primary)
      setSecondary(s.secondary)
      setLoaded(true)
    })
  }, [])

  // Options: every favorited platform, plus any saved value no longer favorited.
  const options: WidgetTargetSetting[] = favorites.map((f) => ({
    stationId: f.stationId,
    platform: f.platform,
  }))
  for (const t of [primary, secondary]) {
    if (t && !options.some((o) => encode(o) === encode(t))) options.push(t)
  }

  async function save(slot: Slot, value: string) {
    const target = decode(value)
    const prev = slot === 'primary' ? primary : secondary
    const set = slot === 'primary' ? setPrimary : setSecondary
    set(target)
    const ok = await saveWidgetTarget(slot, target)
    if (!ok) set(prev)
    setStatus((s) => ({
      ...s,
      [slot]: ok
        ? { kind: 'saved' }
        : { kind: 'error', message: 'Could not save. Please try again.' },
    }))
  }

  if (!loaded) return null

  function statusLine(slot: Slot) {
    const s = status[slot]
    if (s.kind === 'saved') return <div style={{ ...hintStyle, color: '#6c6' }}>Saved</div>
    if (s.kind === 'error') return <div style={{ ...hintStyle, color: '#e66' }}>{s.message}</div>
    return null
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ fontSize: '1rem', fontWeight: 600, color: '#e0e0e0' }}>
        Dashboard Widget
      </div>

      {favorites.length === 0 && !primary ? (
        <div style={hintStyle}>
          Add a station in My Stations, then choose it here to show it on your Dashboard.
        </div>
      ) : (
        <>
          <div>
            <label style={labelStyle}>Station 1 (card and expanded view)</label>
            <select
              value={encode(primary)}
              onChange={(e) => save('primary', e.target.value)}
              style={selectStyle}
            >
              {!primary && <option value={NONE}>Choose a station…</option>}
              {options.map((o) => (
                <option key={encode(o)} value={encode(o)}>
                  {labelFor(o)}
                </option>
              ))}
            </select>
            {statusLine('primary')}
          </div>

          <div>
            <label style={labelStyle}>Station 2 (expanded view, optional)</label>
            <select
              value={encode(secondary)}
              onChange={(e) => save('secondary', e.target.value)}
              style={selectStyle}
            >
              <option value={NONE}>None — show more of station 1</option>
              {options.map((o) => (
                <option key={encode(o)} value={encode(o)}>
                  {labelFor(o)}
                </option>
              ))}
            </select>
            {statusLine('secondary')}
          </div>
        </>
      )}

      <div style={hintStyle}>
        {hasBridge()
          ? 'The widget refreshes about once a minute while the Even app is running.'
          : 'The Dashboard widget is only available in the Even Realities app.'}
      </div>
    </div>
  )
}

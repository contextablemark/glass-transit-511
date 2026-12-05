/**
 * Dashboard widget settings.
 *
 * Lists saved station platforms, each with two chips:
 *   [1] Station 1 (required) — Card view + left column of Expanded view
 *   [2] Station 2 (optional) — right column of Expanded view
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

type Status = 'idle' | 'saving' | 'saved' | 'error'

function same(a: WidgetTargetSetting | null, b: WidgetTargetSetting | null): boolean {
  return !!a && !!b && a.stationId === b.stationId && a.platform === b.platform
}

function shortLabel(t: WidgetTargetSetting | null): string {
  if (!t) return '—'
  const station = getStation(t.stationId)
  if (!station) return 'unknown station'
  const plat = station.platformLabels[t.platform] ?? `Platform ${t.platform + 1}`
  return `${station.name} · ${plat}`
}

const hintStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  color: '#666',
  marginTop: '0.2rem',
}

function chipStyle(active: boolean, disabled: boolean): React.CSSProperties {
  return {
    width: '2.25rem',
    padding: '0.35rem 0',
    fontSize: '0.8rem',
    fontWeight: active ? 700 : 500,
    background: active ? '#e0e0e0' : '#1a1a2e',
    color: active ? '#1a1a2e' : disabled ? '#3a3a4a' : '#999',
    border: `1px solid ${active ? '#e0e0e0' : '#333'}`,
    borderRadius: '0.375rem',
    cursor: disabled ? 'default' : 'pointer',
  }
}

export function WidgetSettings({ favorites }: Props) {
  const [primary, setPrimary] = useState<WidgetTargetSetting | null>(null)
  const [secondary, setSecondary] = useState<WidgetTargetSetting | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState<Status>('idle')

  useEffect(() => {
    getWidgetSettings().then((s) => {
      setPrimary(s.primary)
      setSecondary(s.secondary)
      setLoaded(true)
    })
  }, [])

  if (!loaded) return null

  // Rows: every favorited platform, plus saved choices that are no longer favorited.
  const rows: WidgetTargetSetting[] = favorites.map((f) => ({
    stationId: f.stationId,
    platform: f.platform,
  }))
  for (const t of [primary, secondary]) {
    if (t && !rows.some((r) => same(r, t))) rows.push(t)
  }

  // Group rows by station, keeping first-seen order (matches My Stations).
  const groups = new Map<string, WidgetTargetSetting[]>()
  for (const r of rows) {
    const g = groups.get(r.stationId) ?? []
    g.push(r)
    groups.set(r.stationId, g)
  }
  for (const g of groups.values()) g.sort((a, b) => a.platform - b.platform)

  async function apply(
    nextPrimary: WidgetTargetSetting | null,
    nextSecondary: WidgetTargetSetting | null
  ) {
    const prev = { primary, secondary }
    setPrimary(nextPrimary)
    setSecondary(nextSecondary)
    setStatus('saving')

    let ok = true
    if (!same(prev.secondary, nextSecondary) && !(prev.secondary === null && nextSecondary === null)) {
      ok = (await saveWidgetTarget('secondary', nextSecondary)) && ok
    }
    if (!same(prev.primary, nextPrimary)) {
      ok = (await saveWidgetTarget('primary', nextPrimary)) && ok
    }

    if (!ok) {
      setPrimary(prev.primary)
      setSecondary(prev.secondary)
    }
    setStatus(ok ? 'saved' : 'error')
  }

  function tapOne(row: WidgetTargetSetting) {
    if (same(primary, row)) return // Station 1 is required; pick another to change it
    // If this row was Station 2, it moves to Station 1.
    apply(row, same(secondary, row) ? null : secondary)
  }

  function tapTwo(row: WidgetTargetSetting) {
    if (same(primary, row)) return // can't be both
    apply(primary, same(secondary, row) ? null : row)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ fontSize: '1rem', fontWeight: 600, color: '#e0e0e0' }}>
        Dashboard Widget
      </div>

      {rows.length === 0 ? (
        <div style={{
          padding: '1rem',
          color: '#666',
          textAlign: 'center',
          fontSize: '0.875rem',
          background: '#252540',
          borderRadius: '0.5rem',
        }}>
          Add a station in My Stations, then choose it here to show it on your Dashboard.
        </div>
      ) : (
        <>
          <div style={{ fontSize: '0.75rem', color: '#999' }}>
            Tap <b>1</b> for the main station (card view). Tap <b>2</b> to add a
            second station to the expanded view.
          </div>

          {[...groups.entries()].map(([stationId, platforms]) => {
            const station = getStation(stationId)
            const agency = station?.agency === 'BA' ? 'BART' : 'Muni'
            return (
              <div key={stationId} style={{
                background: '#252540',
                borderRadius: '0.5rem',
                padding: '0.6rem 0.75rem',
              }}>
                <div>
                  <span style={{ fontSize: '0.9rem' }}>{station?.name ?? stationId}</span>
                  {station && (
                    <span style={{
                      background: station.agency === 'BA' ? '#0066cc' : '#cc3333',
                      color: '#fff', padding: '0 0.3rem', borderRadius: '0.2rem',
                      marginLeft: '0.4rem', fontSize: '0.65rem', fontWeight: 600,
                    }}>{agency}</span>
                  )}
                </div>

                {platforms.map((row) => {
                  const isOne = same(primary, row)
                  const isTwo = same(secondary, row)
                  const label =
                    station?.platformLabels[row.platform] ?? `Platform ${row.platform + 1}`
                  return (
                    <div key={row.platform} style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      marginTop: '0.4rem',
                    }}>
                      <span style={{
                        flex: 1,
                        fontSize: '0.8rem',
                        color: isOne || isTwo ? '#e0e0e0' : '#999',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}>{label}</span>
                      <button
                        onClick={() => tapOne(row)}
                        aria-pressed={isOne}
                        aria-label={`Use ${label} as widget station 1`}
                        style={chipStyle(isOne, false)}
                      >1</button>
                      <button
                        onClick={() => tapTwo(row)}
                        disabled={isOne}
                        aria-pressed={isTwo}
                        aria-label={`Use ${label} as widget station 2`}
                        style={chipStyle(isTwo, isOne)}
                      >2</button>
                    </div>
                  )
                })}
              </div>
            )
          })}

          <div style={{ fontSize: '0.75rem', color: '#999', lineHeight: 1.5 }}>
            <div>Card: {shortLabel(primary)}</div>
            <div>
              Expanded: {shortLabel(primary)}
              {secondary ? ` + ${shortLabel(secondary)}` : ' (more departures)'}
            </div>
          </div>
        </>
      )}

      {status === 'saved' && <div style={{ ...hintStyle, color: '#6c6' }}>Saved</div>}
      {status === 'error' && (
        <div style={{ ...hintStyle, color: '#e66' }}>Could not save. Please try again.</div>
      )}
      {!primary && rows.length > 0 && (
        <div style={{ ...hintStyle, color: '#cc9' }}>
          The widget will ask for setup until you pick station 1.
        </div>
      )}

      <div style={hintStyle}>
        {hasBridge()
          ? 'The widget refreshes about once a minute while the Even app is running.'
          : 'The Dashboard widget is only available in the Even Realities app.'}
      </div>
    </div>
  )
}

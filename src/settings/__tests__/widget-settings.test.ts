import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import { WidgetSettings } from '../WidgetSettings'
import { WIDGET_KEYS } from '../../lib/storage'
import type { FavoriteEntry } from '../../types'

// React needs this to allow act() outside a test renderer.
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const favorites: FavoriteEntry[] = [
  { stationId: 'bart-902409', platform: 0 }, // San Leandro P1
  { stationId: 'bart-902409', platform: 1 }, // San Leandro P2
  { stationId: 'muni-14006', platform: 0 }, // Church & Duboce NE Embarcadero
]

let container: HTMLDivElement
let root: Root

async function render() {
  await act(async () => {
    root.render(createElement(WidgetSettings, { favorites }))
  })
  // let getWidgetSettings() resolve
  await act(async () => {})
}

/** Chip buttons in row order: [row0-1, row0-2, row1-1, row1-2, row2-1, row2-2] */
function chips(): HTMLButtonElement[] {
  return [...container.querySelectorAll('button')]
}

async function tap(b: HTMLButtonElement) {
  await act(async () => {
    b.click()
  })
  await act(async () => {})
}

const stored = () => ({
  s1: localStorage.getItem(WIDGET_KEYS.station),
  p1: localStorage.getItem(WIDGET_KEYS.platform),
  s2: localStorage.getItem(WIDGET_KEYS.station2),
  p2: localStorage.getItem(WIDGET_KEYS.platform2),
})

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

describe('WidgetSettings chips', () => {
  it('renders one row per favorited platform with 1/2 chips', async () => {
    await render()
    expect(chips()).toHaveLength(6)
    expect(container.textContent).toContain('San Leandro')
    expect(container.textContent).toContain('NE Embarcadero')
    expect(container.textContent).toContain('ask for setup')
  })

  it('tapping 1 sets station 1', async () => {
    await render()
    await tap(chips()[2]) // San Leandro P2 → 1
    expect(stored()).toMatchObject({ s1: 'bart-902409', p1: '1' })
    expect(chips()[2].getAttribute('aria-pressed')).toBe('true')
    expect(chips()[3].disabled).toBe(true) // can't also be 2
    expect(container.textContent).toContain('Saved')
  })

  it('tapping 2 toggles station 2 on and off', async () => {
    await render()
    await tap(chips()[0]) // San Leandro P1 → 1
    await tap(chips()[5]) // Muni → 2
    expect(stored()).toMatchObject({ s2: 'muni-14006', p2: '0' })
    expect(container.textContent).toContain('+ Church St')
    await tap(chips()[5]) // Muni → off
    expect(stored()).toMatchObject({ s2: '', p2: '' })
    expect(container.textContent).toContain('(more departures)')
  })

  it('moving station 2 to station 1 clears station 2', async () => {
    await render()
    await tap(chips()[0]) // San Leandro P1 → 1
    await tap(chips()[5]) // Muni → 2
    await tap(chips()[4]) // Muni → 1
    expect(stored()).toEqual({ s1: 'muni-14006', p1: '0', s2: '', p2: '' })
  })

  it('tapping the current station 1 does nothing (it is required)', async () => {
    await render()
    await tap(chips()[0])
    await tap(chips()[0])
    expect(stored()).toMatchObject({ s1: 'bart-902409', p1: '0' })
  })

  it('loads saved choices, including ones no longer favorited', async () => {
    localStorage.setItem(WIDGET_KEYS.station, 'bart-901209')
    localStorage.setItem(WIDGET_KEYS.platform, '0')
    await render()
    expect(chips()).toHaveLength(8) // 3 favorites + Montgomery
    expect(container.textContent).toContain('Montgomery')
    expect(chips()[6].getAttribute('aria-pressed')).toBe('true')
  })
})

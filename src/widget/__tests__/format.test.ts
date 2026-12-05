import { describe, it, expect } from 'vitest'
import {
  buildWidgetResponse,
  formatTitle,
  formatTrainLine,
  formatTrains,
  formatUpdated,
  CARD_CHARS,
  COLUMN_CHARS,
  TRAIN_LINES,
} from '../format'
import type { Station, TrainArrival } from '../../types'

const bart: Station = {
  id: 'bart-902409',
  name: 'San Leandro',
  stops: ['902401', '902402'],
  agency: 'BA',
  routes: ['Blue', 'Green', 'Orange'],
  lat: 0,
  lng: 0,
  platformLabels: ['Platform 1', 'Platform 2'],
  platformMap: { '902401': 0, '902402': 1 },
  bartAbbr: 'SANL',
}

const muni: Station = {
  id: 'muni-x',
  name: 'Church St & Duboce Ave',
  stops: ['1'],
  agency: 'SF',
  routes: ['N'],
  lat: 0,
  lng: 0,
  platformLabels: ['W Ocean Beach'],
  platformMap: { '1': 0 },
}

function train(min: number, extra: Partial<TrainArrival> = {}): TrainArrival {
  return {
    route: 'N',
    stopId: '1',
    arrivalTime: 0,
    minutesAway: min,
    terminal: 'Ocean Beach',
    ...extra,
  }
}

const bartTrain = (min: number) =>
  train(min, { route: 'Orange', terminal: 'Berryessa/North San Jose', cars: 9 })

describe('formatTrainLine', () => {
  it('shows Muni route letters', () => {
    expect(formatTrainLine(train(3), CARD_CHARS)).toBe('3m N Ocean Beach')
  })

  it('shows "Now" for 0 minutes', () => {
    expect(formatTrainLine(train(0), CARD_CHARS)).toBe('Now N Ocean Beach')
  })

  it('drops the part after "/" when a terminal does not fit', () => {
    const t = train(26, { route: 'Blue', terminal: 'Dublin/Pleasanton', cars: 10 })
    expect(formatTrainLine(t, COLUMN_CHARS)).toBe('26m Dublin 10c')
    expect(formatTrainLine({ ...t, terminal: 'Daly City' }, COLUMN_CHARS)).toBe('26m Daly City 10c')
  })

  it('omits BART color, keeps car count, truncates terminal', () => {
    const line = formatTrainLine(bartTrain(12), COLUMN_CHARS)
    expect(line.startsWith('12m Berryessa')).toBe(true)
    expect(line.endsWith(' 9c')).toBe(true)
    expect(line.length).toBeLessThanOrEqual(COLUMN_CHARS)
  })
})

describe('formatTitle', () => {
  it('shortens "Platform N" and adds the agency', () => {
    expect(formatTitle({ station: bart, platform: 1 }, CARD_CHARS)).toBe(
      'San Leandro\nBART | Plat. 2'
    )
  })

  it('truncates long names to the budget', () => {
    const [name, label] = formatTitle({ station: muni, platform: 0 }, COLUMN_CHARS).split('\n')
    expect(name.length).toBeLessThanOrEqual(COLUMN_CHARS)
    expect(label).toBe('Muni | W Ocean B.')
    expect(label.length).toBeLessThanOrEqual(COLUMN_CHARS)
  })
})

describe('formatTrains', () => {
  it('caps the number of lines', () => {
    const trains = Array.from({ length: 10 }, (_, i) => train(i))
    expect(formatTrains(trains, CARD_CHARS).split('\n')).toHaveLength(TRAIN_LINES)
  })

  it('says when nothing is coming', () => {
    expect(formatTrains([], CARD_CHARS)).toBe('No departures')
  })
})

describe('formatUpdated', () => {
  it('uses Pacific time', () => {
    // 2026-07-01T17:05Z = 10:05 PDT
    expect(formatUpdated(Date.UTC(2026, 6, 1, 17, 5))).toBe('Updated 10:05 AM')
  })
})

describe('buildWidgetResponse', () => {
  it('puts the second station in the right column', () => {
    const r = buildWidgetResponse(
      { station: bart, platform: 0 },
      [bartTrain(3)],
      { target: { station: muni, platform: 0 }, trains: [train(5)] }
    )
    expect(r.leftTitle.startsWith('San Leandro')).toBe(true)
    expect(r.rightTitle.startsWith('Church St')).toBe(true)
    expect(r.rightTrains).toBe('5m N Ocean Beach')
  })

  it('continues station 1 in the right column when there is no station 2', () => {
    const trains = Array.from({ length: 9 }, (_, i) => train(i + 1))
    const r = buildWidgetResponse({ station: muni, platform: 0 }, trains, null)
    expect(r.rightTitle).toBe('(more)')
    expect(r.rightTrains.split('\n')).toHaveLength(3)
    expect(r.rightTrains.startsWith('7m')).toBe(true)
  })

  it('leaves the right column blank when station 1 fits on the left', () => {
    const r = buildWidgetResponse({ station: muni, platform: 0 }, [train(2)], null)
    expect(r.rightTitle).toBe('')
    expect(r.rightTrains).toBe('')
  })

  it('stays within the 512-byte refreshed-content limit per field', () => {
    const trains = Array.from({ length: 20 }, (_, i) => bartTrain(i))
    const r = buildWidgetResponse({ station: bart, platform: 0 }, trains, null)
    for (const v of Object.values(r)) {
      expect(new TextEncoder().encode(v).length).toBeLessThanOrEqual(512)
    }
  })
})

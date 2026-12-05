/**
 * Dashboard widget formatting — pure functions shared by the widget
 * backend (proxy/src/widget.ts) and tests.
 *
 * The Even app only does field lookup + simple binding, so every string
 * here is display-ready. Widget text is a fixed 20px proportional font
 * (28px line height); character budgets are conservative estimates
 * (~15px/char, same ratio as the plugin's 38 chars @ 576px).
 */

import type { Station, TrainArrival } from '../types'

/** Response shape returned by GET /widget (and used as defaultData). */
export interface WidgetResponse {
  /** Card view: station name + platform (2 lines). */
  cardTitle: string
  /** Card view: next departures, one per line. */
  cardTrains: string
  /** Expanded view, left column: station 1 title. */
  leftTitle: string
  leftTrains: string
  /** Expanded view, right column: station 2 (or station 1 continued). */
  rightTitle: string
  rightTrains: string
  /** Footer shared by both views, e.g. "Updated 10:42". */
  updated: string
}

/** Character budgets per container width. */
export const CARD_CHARS = 21 // 320px
export const COLUMN_CHARS = 17 // 264px
/** Train lines per trains container (168px / 28px line height). */
export const TRAIN_LINES = 6

export interface WidgetTarget {
  station: Station
  platform: number
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, Math.max(1, max - 1)).trimEnd() + '.'
}

/** Two-line title: station name, then platform/direction label. */
export function formatTitle(target: WidgetTarget, maxChars: number): string {
  const { station, platform } = target
  const label = station.platformLabels[platform] ?? `Platform ${platform + 1}`
  const shortLabel = label.replace(/^Platform (\d+)$/, 'Plat. $1')
  const agency = station.agency === 'BA' ? 'BART' : 'Muni'
  return (
    truncate(station.name, maxChars) +
    '\n' +
    truncate(`${agency} | ${shortLabel}`, maxChars)
  )
}

/**
 * One departure line: "3m N Ocean Beach" (Muni) or "3m Berryessa 9c" (BART).
 * BART line colors are omitted — the destination already implies the line,
 * and the color names eat most of a narrow column.
 */
export function formatTrainLine(t: TrainArrival, maxChars: number): string {
  const time = t.minutesAway === 0 ? 'Now' : `${t.minutesAway}m`
  const route = t.cars == null && t.route.length <= 3 ? `${t.route} ` : ''
  const cars = t.cars != null ? ` ${t.cars}c` : ''
  const prefix = `${time} ${route}`
  const room = Math.max(1, maxChars - prefix.length - cars.length)
  return prefix + shortTerminal(t.terminal, room) + cars
}

/**
 * Fit a terminal name: "Dublin/Pleasanton" → "Dublin" rather than
 * "Dublin/Ple." when it doesn't fit; otherwise truncate.
 */
export function shortTerminal(terminal: string, room: number): string {
  if (terminal.length <= room) return terminal
  const head = terminal.split('/')[0].trim()
  return truncate(head || terminal, room)
}

export function formatTrains(
  trains: TrainArrival[],
  maxChars: number,
  maxLines: number = TRAIN_LINES
): string {
  if (trains.length === 0) return 'No departures'
  return trains
    .slice(0, maxLines)
    .map((t) => formatTrainLine(t, maxChars))
    .join('\n')
}

/** "Updated 10:42" in Bay Area time (the Worker runs in UTC). */
export function formatUpdated(nowMs: number = Date.now()): string {
  const time = new Date(nowMs).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Los_Angeles',
  })
  return `Updated ${time}`
}

/**
 * Build the full widget response.
 * If there's no second station, the right column continues station 1's list.
 */
export function buildWidgetResponse(
  first: WidgetTarget,
  firstTrains: TrainArrival[],
  second: { target: WidgetTarget; trains: TrainArrival[] } | null,
  nowMs: number = Date.now()
): WidgetResponse {
  const right = second
    ? {
        title: formatTitle(second.target, COLUMN_CHARS),
        trains: formatTrains(second.trains, COLUMN_CHARS),
      }
    : {
        title: firstTrains.length > TRAIN_LINES ? '(more)' : '',
        trains:
          firstTrains.length > TRAIN_LINES
            ? formatTrains(firstTrains.slice(TRAIN_LINES), COLUMN_CHARS)
            : '',
      }

  return {
    cardTitle: formatTitle(first, CARD_CHARS),
    cardTrains: formatTrains(firstTrains, CARD_CHARS),
    leftTitle: formatTitle(first, COLUMN_CHARS),
    leftTrains: formatTrains(firstTrains, COLUMN_CHARS),
    rightTitle: right.title,
    rightTrains: right.trains,
    updated: formatUpdated(nowMs),
  }
}

/** A message shown in place of departures (e.g. unknown station). */
export function messageResponse(
  title: string,
  body: string,
  nowMs: number = Date.now()
): WidgetResponse {
  return {
    cardTitle: title,
    cardTrains: body,
    leftTitle: title,
    leftTrains: body,
    rightTitle: '',
    rightTrains: '',
    updated: formatUpdated(nowMs),
  }
}

/**
 * GET /widget — Even Hub Dashboard widget data endpoint.
 *
 * Called natively by the Even Realities app (not a WebView, so no CORS),
 * at most every data.interval seconds while the widget is on the Dashboard.
 *
 * Query params (mapped from widget config in public/widget/manifest.json):
 *   station   required  station id from stations.json, e.g. "bart-902409"
 *   platform  required  platform index, "0".."3"
 *   station2  optional  second station for the Expanded view ("" = none)
 *   platform2 optional  platform index for station2
 *
 * Returns display-ready strings (see WidgetResponse in src/widget/format.ts).
 * Returns 502 if station 1's data can't be fetched, so the app keeps the
 * last good content instead of showing an error.
 */

import GtfsRealtimeBindings from 'gtfs-realtime-bindings'
import stationsData from '../../src/data/stations.json'
import { extractArrivals } from '../../src/transit/feeds'
import { parseBartEtd, type BartEtdResponse } from '../../src/transit/bart-api'
import {
  buildWidgetResponse,
  messageResponse,
  type WidgetTarget,
} from '../../src/widget/format'
import type { Station, TrainArrival } from '../../src/types'

export interface WidgetEnv {
  API_511_KEY?: string
  BART_API_KEY?: string
}

type FeedEntity = GtfsRealtimeBindings.transit_realtime.IFeedEntity

const stationById = new Map(
  (stationsData as unknown as Station[]).map((s) => [s.id, s])
)

// ── Upstream cache ──
// Per-isolate memory cache so many widget users share one upstream fetch.
// 511.org's key allows 3,600 req/hr; refreshes are every 60s per user.
const UPSTREAM_TTL_MS = 30_000
const upstreamCache = new Map<string, { at: number; value: Promise<unknown> }>()

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = upstreamCache.get(key)
  if (hit && Date.now() - hit.at < UPSTREAM_TTL_MS) return hit.value as Promise<T>
  const value = load()
  upstreamCache.set(key, { at: Date.now(), value })
  // Don't cache failures
  value.catch(() => upstreamCache.delete(key))
  return value
}

function loadGtfsFeed(agency: string, env: WidgetEnv): Promise<FeedEntity[]> {
  return cached(`gtfs:${agency}`, async () => {
    if (!env.API_511_KEY) throw new Error('API_511_KEY not configured')
    const url = new URL('http://api.511.org/transit/tripupdates')
    url.searchParams.set('api_key', env.API_511_KEY)
    url.searchParams.set('agency', agency)
    const resp = await fetch(url.toString())
    if (!resp.ok) throw new Error(`511.org ${resp.status} for ${agency}`)
    let bytes = new Uint8Array(await resp.arrayBuffer())
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      bytes = bytes.slice(3) // strip UTF-8 BOM
    }
    return GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(bytes).entity || []
  })
}

function loadBartEtd(abbr: string, env: WidgetEnv): Promise<BartEtdResponse> {
  return cached(`bart:${abbr}`, async () => {
    const url = `https://api.bart.gov/api/etd.aspx?cmd=etd&orig=${encodeURIComponent(
      abbr
    )}&key=${encodeURIComponent(env.BART_API_KEY || '')}&json=y`
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`BART API ${resp.status}`)
    return (await resp.json()) as BartEtdResponse
  })
}

/**
 * Departures for one platform. BART: legacy API first (car counts), then
 * GTFS-RT fallback. Muni: GTFS-RT. Throws if no source could be reached.
 */
async function departuresFor(target: WidgetTarget, env: WidgetEnv): Promise<TrainArrival[]> {
  const { station, platform } = target

  if (station.agency === 'BA' && station.bartAbbr && env.BART_API_KEY) {
    try {
      const etd = await loadBartEtd(station.bartAbbr, env)
      const parsed = parseBartEtd(station, etd)
      if (parsed && parsed.platforms.some((p) => p.length > 0)) {
        return parsed.platforms[platform] ?? []
      }
      // BART returns 200 with root.message.error for bad keys etc.
      const message = (etd as { root?: { message?: unknown } }).root?.message
      console.warn(
        `[widget] BART API had no departures for ${station.bartAbbr}, using GTFS-RT.`,
        message ? JSON.stringify(message).slice(0, 300) : ''
      )
    } catch (err) {
      console.warn('[widget] BART API failed, falling back to GTFS-RT:', err)
    }
  }

  const entities = await loadGtfsFeed(station.agency, env)
  return extractArrivals(station, entities).platforms[platform] ?? []
}

/** Parse a station/platform pair. Returns null if unset, 'invalid' if bad. */
function parseTarget(
  stationId: string | null,
  platformRaw: string | null
): WidgetTarget | null | 'invalid' {
  if (!stationId) return null
  const station = stationById.get(stationId)
  const platform = Number(platformRaw ?? '0')
  if (!station || !Number.isInteger(platform)) return 'invalid'
  if (platform < 0 || platform >= station.platformLabels.length) return 'invalid'
  return { station, platform }
}

export async function handleWidget(request: Request, env: WidgetEnv): Promise<Response> {
  const url = new URL(request.url)
  const pluginVersion = request.headers.get('X-EvenHub-Plugin-Version') || 'unknown'
  const hasRecipient = request.headers.has('X-EvenHub-Recipient-Id')
  console.log(`[widget] plugin=${pluginVersion} recipient=${hasRecipient ? 'yes' : 'no'}`)

  const first = parseTarget(url.searchParams.get('station'), url.searchParams.get('platform'))
  const second = parseTarget(url.searchParams.get('station2'), url.searchParams.get('platform2'))

  if (first === null) {
    return json(messageResponse('Glass Transit', 'Pick a station in app settings'))
  }
  if (first === 'invalid') {
    return json(messageResponse('Station not found', 'Re-select it in app settings'))
  }

  let firstTrains: TrainArrival[]
  try {
    firstTrains = await departuresFor(first, env)
  } catch (err) {
    console.error('[widget] station 1 fetch failed:', err)
    // Non-2xx → the app keeps showing the last good content.
    return json({ error: 'Upstream unavailable' }, 502)
  }

  let secondPart: { target: WidgetTarget; trains: TrainArrival[] } | null = null
  if (second && second !== 'invalid') {
    try {
      secondPart = { target: second, trains: await departuresFor(second, env) }
    } catch (err) {
      console.warn('[widget] station 2 fetch failed:', err)
      secondPart = { target: second, trains: [] }
    }
  }

  const body = buildWidgetResponse(first, firstTrains, secondPart)
  if (second === 'invalid') {
    body.rightTitle = 'Station 2 not found'
    body.rightTrains = 'Re-select in settings'
  }
  return json(body)
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  })
}

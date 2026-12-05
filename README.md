# Glass Transit 511

Real-time BART and Muni departure times on [Even Realities G2](https://www.evenrealities.com/) smart glasses.

Scroll between saved station platforms, see upcoming trains with car counts, and never miss your ride.

## How It Works

- **Glasses display**: Each page shows one platform for one station — up to 6 trains per page with arrival times and car count
- **Phone UI**: Tabbed interface — Departures (live view), My Stations (search/manage), Settings
- **Dashboard widget**: Glanceable departures on the G2 Dashboard without opening the app — one station on the card, an optional second station when expanded
- **BART data**: [BART Legacy API](https://api.bart.gov/) — richer data including car count, platform number, and destination names. Direct fetch, no proxy needed (CORS supported).
- **Muni data**: [GTFS-RT](https://gtfs.org/documentation/realtime/reference/) protobuf feeds from [511.org](https://511.org/open-data/transit), decoded client-side. Requires a CORS proxy since 511.org doesn't send CORS headers.
- **BART fallback**: If the BART Legacy API is unavailable or no BART key is configured, BART stations fall back to GTFS-RT via 511.org (same as Muni).

### Glasses Display

Each saved platform gets its own page:

<img width="576" height="288" alt="image" src="https://github.com/user-attachments/assets/b9ed17c1-b715-49cc-b40d-a025887f9a62" />

### Phone UI

Listings for the next five departures at all My Stations : 

<img width="460" height="894" alt="image" src="https://github.com/user-attachments/assets/d737d95b-c81d-4dee-bf32-ad43a824da21" />

My Stations : 

<img width="461" height="895" alt="image" src="https://github.com/user-attachments/assets/d9dadc1b-7dbf-4050-b6cb-ff9708405979" />

Settings : 

<img width="459" height="897" alt="image" src="https://github.com/user-attachments/assets/487d95e2-4573-490f-a708-d295c8bcae7c" />


### Input

| Gesture | Action |
|---------|--------|
| Scroll down | Next page |
| Scroll up | Previous page |
| Tap | Refresh |
| Double-tap | Exit app |

### Per-Platform Favorites

When you add a station, both platforms are favorited by default. Each becomes its own page on the glasses. On the phone UI, you can toggle platforms independently — useful when you only care about one direction for your commute. The Departures tab filters to show only your favorited platforms.

### Dashboard Widget

The app includes an Even Hub [Dashboard widget](https://hub.evenrealities.com/docs/build/widgets) (Even Realities App 2.5.0+). It has two views that share the same data:

| View | Shows |
|------|-------|
| **Card** | Your main station platform and its next 6 departures |
| **Expanded** | The main station on the left, an optional second station on the right (or more departures for the main station if no second station is set) |

```
San Leandro                 Church St & Dubo.
BART | Plat. 1              Muni | NE Embarc.
7m Berryessa 6c             2m J Embarcadero
10m Berryessa 6c            19m J Embarcadero
15m Dublin 10c              ...
Updated 10:56 AM
```

**Setup:** In the Settings tab, under **Dashboard Widget**, tap **1** next to a saved platform to make it the main station, and **2** to add a second station to the expanded view. Then add the widget to your Dashboard from the Even Realities App.

The widget refreshes every 60 seconds while the Even Realities App is running. Data comes from the community proxy's `/widget` endpoint (see [proxy/README.md](proxy/README.md)), which returns display-ready text. BART car counts appear when the proxy has a `BART_API_KEY` secret; otherwise BART falls back to GTFS-RT.

## Data Sources

| Agency | Primary source | Proxy needed? | Car count? |
|--------|---------------|---------------|------------|
| BART | [BART Legacy API](https://api.bart.gov/) (api.bart.gov) | No (CORS supported) | Yes (6 or 9 cars) |
| Muni | [511.org GTFS-RT](https://511.org/open-data/transit) | Community proxy included | No |
| BART (fallback) | 511.org GTFS-RT | Community proxy included | No |

A community CORS proxy is built into the app for Muni and BART GTFS-RT fallback — no setup required. You can override it with your own proxy in Settings → Advanced.

Each source has its own configurable refresh interval: BART API (15/30/60s), GTFS-RT (30/60/120s).

## Setup

### Prerequisites

- Node.js 20+

### API Keys

| Key | Where to get it | Required? |
|-----|----------------|-----------|
| BART API key | [api.bart.gov/api/register.aspx](https://api.bart.gov/api/register.aspx) | Optional but recommended — enables car count and richer BART data |
| 511.org API key | [511.org/open-data](https://511.org/open-data) | Optional — only needed to use your own key instead of the community proxy |

**Muni works out of the box** — a community CORS proxy is included. BART works with just a BART API key (no proxy needed). No setup is required for basic usage.

### Local Development

```bash
git clone https://github.com/contextablemark/glass-transit-511.git
cd glass-transit-511
npm install

# Add your 511.org API key for the Vite dev proxy (server-side only)
cp .env.example .env
# Edit .env: API_511_KEY=your-key-here

npm run dev
```

Open http://localhost:5174 to see the phone UI. In dev mode:
- BART API requests route through a Vite dev proxy for terminal-visible logging
- GTFS-RT requests route through a Vite dev proxy that injects the 511.org key from `.env`
- No external proxy or Cloudflare Worker needed

Enter your BART API key in Settings to enable BART Legacy API data.

### Deploy to G2

```bash
# Sideload via QR code (use --ip to override detected IP)
npm run qr
npm run qr -- --ip 192.168.1.100

# Or package for Even Hub
npm run pack
```

#### Previewing the widget

The regular QR sideload opens only the plugin. To preview the Dashboard widget, scan with **Widget preview** instead:

```bash
npx evenhub qr --url http://<your-lan-ip>:5174/
```

In the Even Realities App: **Even Hub → profile → Developer hub → Widget preview**, scan the code, check both Card and Expanded views, use **Reload** after editing `public/widget/*.json`, and **Add to Dashboard** to see it on the glasses. Widget settings are tied to the exact preview URL (including port and trailing slash). The simulator does not preview widgets.

### Web Demo (Vercel)

The phone UI works as a standalone web app — no glasses required. BART data loads directly in any browser (CORS supported).

```bash
# Deploy to Vercel
npx vercel
```

Or connect the GitHub repo to Vercel for automatic deploys on push. Enter your BART API key in Settings to see live departures. Muni works out of the box via the community proxy.

### CORS Proxy

A **community CORS proxy** is included in the app by default — Muni data and BART GTFS-RT fallback work without any setup.

If you want to run your own proxy (e.g. for higher rate limits or privacy), see [proxy/README.md](proxy/README.md) for Cloudflare Worker setup. Override the proxy URL in Settings → Advanced.

The proxy also serves the Dashboard widget's `/widget` endpoint. The widget's endpoint URL is fixed in `public/widget/manifest.json`, not the Settings override. After changing `proxy/src/`, deploy with `cd proxy && npx wrangler deploy`.

## Project Structure

```
glass-transit-511/
  proxy/                    # Cloudflare Worker (CORS proxy for 511.org GTFS-RT)
    src/widget.ts           # GET /widget — Dashboard widget data endpoint
  public/
    widget/                 # Dashboard widget (copied to dist/widget/ at build)
      layout.json           # Card (352x288) + Expanded (576x288) text containers
      manifest.json         # Config keys, 60s GET request, response map, bindings
      fixture.json          # Sample data for the Even app's Add Widget preview
  scripts/
    build-stations.ts       # Generates stations.json from 511.org GTFS static data
  src/
    data/
      stations.json         # Bundled BART + Muni station data (303 stations)
      route-terminals.json  # Route → terminal name mapping (BART + Muni)
      feed-urls.ts          # 511.org GTFS-RT feed URL builder
    transit/
      bart-api.ts           # BART Legacy API client (car count, platform, destinations)
      feeds.ts              # GTFS-RT protobuf fetch + decode (Muni + BART fallback)
      cache.ts              # Per-agency feed cache with TTL
      rate-limiter.ts       # Sliding-window rate limiter for 511.org (60 req/hr)
    glasses/
      boot.ts               # Glasses mode entry point + display lifecycle
      display.ts            # Single-platform page rendering for G2
      input.ts              # SDK event handler (tap, scroll, quirk workarounds)
      stations.ts           # Per-platform page manager (BART API primary, GTFS-RT fallback)
    widget/
      format.ts             # Display-ready widget strings (shared with proxy/src/widget.ts)
    settings/
      SettingsApp.tsx        # Tabbed React UI (Departures, My Stations, Settings)
      StationSearch.tsx      # Fuzzy station search
      FavoritesList.tsx      # Stations with per-platform toggle buttons
      SettingsPanel.tsx      # BART key, intervals, Advanced (proxy/GTFS-RT config)
      DepartureView.tsx      # Live departure display filtered by favorited platforms
      WidgetSettings.tsx     # Dashboard widget station picker (1/2 chips)
      search.ts             # Search algorithm (abbreviation expansion, aliases)
    lib/
      storage.ts            # Bridge/localStorage persistence
      time.ts               # Arrival time formatting
```

## Station Data

The app bundles 303 stations (50 BART, 253 Muni rail) in `src/data/stations.json`, plus 147 route → terminal name mappings in `route-terminals.json`. Station data includes platform mappings so arrivals are grouped by physical platform (not GTFS direction_id, which is unreliable at BART stations where multiple lines share platforms).

To regenerate from 511.org GTFS static feeds:

```bash
API_511_KEY=your-key npm run build-stations
```

A GitHub Action (manual trigger) is also available — requires `API_511_KEY` in repo secrets.

## Architecture Notes

- **Dual data source**: BART Legacy API is primary for BART (richer data, no proxy needed). GTFS-RT via 511.org is used for Muni and as BART fallback. Each has independent refresh intervals and caching.
- **Platform-based grouping**: Arrivals are grouped by physical platform stop_id, not GTFS `direction_id`. At BART stations, different lines share platforms despite having different direction_ids (e.g. Blue-N and Orange-S both use Platform 1 at San Leandro).
- **Terminal names**: BART terminals come from the Legacy API's `destination` field. Muni terminals are derived from the most common last stop per route+direction in GTFS static data.
- **Per-platform pages**: Each favorited platform is its own glasses page — gives room for 6 trains without needing a direction separator.
- **Community proxy**: A shared Cloudflare Worker proxy is included by default for Muni GTFS-RT data. The 511.org API key is held server-side in the proxy. Can be overridden in Settings → Advanced.
- **Rate limiting**: The community proxy's 511.org key allows 3,600 requests per hour (increased limit). Cloudflare Worker allows 100K requests/day. The app also tracks requests client-side in a sliding window. The BART Legacy API has no documented rate limit.
- **Auto-sync**: Glasses display updates automatically when stations are added, removed, or platform toggles change on the phone.
- **Dual-mode bootstrap**: Phone settings UI always renders (React). Glasses mode activates only inside the Even App WebView.
- **Widget data path**: The widget can't run app code; the Even Realities App fetches `/widget` natively and maps the JSON into fixed text containers. So BART/GTFS-RT fetching, platform grouping, and formatting run in the Worker, reusing `parseBartEtd`, `extractArrivals`, and `src/widget/format.ts`. Widget settings are four plain storage keys (`widgetStationId`, `widgetPlatform`, `widgetStationId2`, `widgetPlatform2`) read by the manifest's `config`. Upstream responses are cached for 30s per Worker isolate.
- **UTF-8 BOM handling**: 511.org prepends BOM to some protobuf responses — stripped before decode.

## Adapting for Other Transit Agencies

This app can be adapted for any transit agency:

- **Agency with its own real-time API** (like BART): Add a client module similar to `bart-api.ts` that fetches directly. No proxy needed if the API sends CORS headers.
- **Agency with GTFS-RT feeds**: Update `feed-urls.ts` with the agency's endpoint, generate new `stations.json` and `route-terminals.json` from their GTFS static data, and deploy a CORS proxy if needed.
- **Station data**: Run `scripts/build-stations.ts` with the agency's GTFS feed, or create `stations.json` manually.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (port 5174) with BART + GTFS-RT proxy logging |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm test` | Run tests (Vitest) |
| `npm run build-stations` | Regenerate station data from 511.org GTFS |
| `npm run qr` | QR code for G2 sideloading |
| `npm run pack` | Package as .ehpk for Even Hub |

## Credits

Inspired by [SubwayLens](https://github.com/laolao91/subwaylens) — NYC subway arrivals for G2.

BART data provided by [BART Legacy API](https://api.bart.gov/). Muni data provided by [511.org](https://511.org/open-data/transit) via [GTFS-RT](https://gtfs.org/documentation/realtime/reference/).

## License

MIT

# INDIA & GOA NOW — Real-Time Travel Places, Parties, Cafes & Instagram Handles

**Live Website (GitHub Pages):** https://satwik-2006.github.io/goa-travel-and-party/

A zero-dependency, full-stack real-time travel web app featuring **Goa's flagship travel spots, nightlife & cafes** alongside **all 28 Indian States and 8 Union Territories (93 destinations total)**, verified Instagram handles and hashtags, live Open-Meteo weather & sea telemetry, interactive OpenStreetMap radar, OpenStreetMap Overpass discovery, and real-time updates (SSE locally with `server.py`, or direct browser Open-Meteo + Overpass + `BroadcastChannel` + `localStorage` on GitHub Pages!).

## Key Features
- **Real-Time Backend (`server.py`)** — Pure Python 3 standard library HTTP + SSE + SQLite server:
  - `/api/stream`: Live Server-Sent Events broadcasting check-ins, crowd scores, upvotes, party drops, and weather updates instantaneously across tabs.
  - `/api/weather`: Live Open-Meteo weather & Arabian Sea/coastal marine telemetry across 10 zones (`Goa`, `Delhi/Agra`, `Jaipur`, `Mumbai`, `Bengaluru`, `Kerala`, `Ladakh`, `Varanasi`, `Shillong`, `Andaman`), with labeled seasonal baseline fallback when offline.
  - `/api/discover`: On-demand OpenStreetMap Overpass API discovery across all regions of India.
  - `/api/checkins` & `/api/events`: SQLite-persisted community vibe checks and live party/event drops.
- **93 Destinations Across All 36 States & UTs** — All 34 flagship Goa places, clubs & cafes plus 59 iconic Pan-India destinations, cafes, and nightlife spots (`tools/build_india_dataset.py` → `data/seed_data.json`).
- **Verified Instagram Integration** — Clickable `@handle` pills on every card, dedicated Instagram Connect panel with copy & `#hashtag Reels & Stories` links inside the detail drawer, searchable 36 State/UT Tourism Boards hub, and `@handle` search filtering.
- **Interactive Map + Offline Fallback** — Watermark-free OpenStreetMap Leaflet map (dark/light tiles matched to Coastal Dusk & Konkan Daylight themes) with built-in India SVG coastline fallback and GPS `Near Me` distance sorting.
- **Live IST Schedule Engine** — Real-time `Open`, `Peak`, `Closes in Xm`, overnight wrap-around club hours, and weekday market schedules computed in `Asia/Kolkata`.
- **Pulse Feed Transparency** — Separates ambient demo pulses (`Live Sim`) from user-submitted reports (`Verified Drop`) with an instant `All / Real only` filter.

## Run Locally
Requires **Python 3.9+** (zero `pip` or `npm` packages needed):

```bash
python3 server.py
```

Open `http://127.0.0.1:8765` in your browser.

To rebuild `data/seed_data.json`:

```bash
python3 tools/build_india_dataset.py
```

## Project Structure
```text
server.py                     # HTTP + SSE + SQLite + Open-Meteo + Overpass server
data/seed_data.json           # 93 destinations, 36 tourism boards, events & advisories
tools/build_india_dataset.py  # Dataset builder script
public/
  index.html                  # SPA layout & modals/drawers
  styles.css                  # Coastal Dusk / Konkan Daylight design system
  js/
    app.js                    # Main controller, filters, SSE & modal wiring
    api.js                    # REST + SSE client + localStorage helpers
    map.js                    # Leaflet map + SVG India coastline fallback
    render.js                 # Escaped HTML view renderers & Instagram panels
    time.js                   # IST schedule & countdown helpers
  assets/                     # Local editorial destination imagery
```

## Data Notes
- Official venue handles link directly to Instagram profiles; heritage/natural landmarks link to their official State/UT Tourism Board handle and hashtag explorer.
- `data/goa_live.db` is ignored in Git and automatically created and seeded on first server launch.

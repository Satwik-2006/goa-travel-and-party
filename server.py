#!/usr/bin/env python3
"""
GOA NOW — Zero-dependency real-time Goa travel, cafe, and nightlife backend.

Features:
- Serves static SPA from ./public
- Real-time Server-Sent Events (SSE) stream at /api/stream
- Live Open-Meteo Weather & Marine API proxy (cached, graceful offline fallback)
- Live OpenStreetMap Overpass API discovery proxy at /api/discover
- SQLite persistence for community check-ins, live party/event posts, and upvotes
- Optional clearly-labeled demo pulse ticker (toggleable by clients)
"""

from __future__ import annotations

import datetime as dt
import json
import mimetypes
import os
import queue
import random
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
DATA_DIR = ROOT_DIR / "data"
SEED_FILE = DATA_DIR / "seed_data.json"
DB_FILE = DATA_DIR / "goa_live.db"

IST = dt.timezone(dt.timedelta(hours=5, minutes=30), name="IST")

WEATHER_ZONES = {
    "goa": {"label": "Goa (Vagator / Anjuna)", "lat": 15.598, "lng": 73.744, "coastal": True, "base_temp": 25.0, "wave": 0.72, "sst": 27.4},
    "delhi": {"label": "Delhi / Agra", "lat": 28.613, "lng": 77.209, "coastal": False, "base_temp": 14.5, "wave": 0.0, "sst": 0.0},
    "jaipur": {"label": "Jaipur (Rajasthan)", "lat": 26.912, "lng": 75.787, "coastal": False, "base_temp": 16.0, "wave": 0.0, "sst": 0.0},
    "mumbai": {"label": "Mumbai (Maharashtra)", "lat": 18.943, "lng": 72.823, "coastal": True, "base_temp": 24.5, "wave": 0.65, "sst": 26.8},
    "bengaluru": {"label": "Bengaluru (Karnataka)", "lat": 12.971, "lng": 77.594, "coastal": False, "base_temp": 18.5, "wave": 0.0, "sst": 0.0},
    "kerala": {"label": "Kochi / Alleppey (Kerala)", "lat": 9.931, "lng": 76.267, "coastal": True, "base_temp": 26.2, "wave": 0.58, "sst": 28.6},
    "ladakh": {"label": "Leh (Ladakh)", "lat": 34.152, "lng": 77.577, "coastal": False, "base_temp": -9.5, "wave": 0.0, "sst": 0.0},
    "varanasi": {"label": "Varanasi (UP)", "lat": 25.317, "lng": 82.973, "coastal": False, "base_temp": 15.0, "wave": 0.0, "sst": 0.0},
    "shillong": {"label": "Shillong (Meghalaya)", "lat": 25.578, "lng": 91.893, "coastal": False, "base_temp": 10.5, "wave": 0.0, "sst": 0.0},
    "andaman": {"label": "Havelock (Andamans)", "lat": 11.984, "lng": 92.951, "coastal": True, "base_temp": 26.8, "wave": 0.52, "sst": 28.9},
}

WMO_LABELS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Light mist",
    48: "Fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Brief shower",
    81: "Rain showers",
    82: "Heavy showers",
    95: "Thunderstorm",
}

CROWD_SCORES = {"quiet": 22, "chill": 46, "buzzing": 74, "packed": 92}

DEMO_PULSE_TEMPLATES = [
    ("salud-vagator", "buzzing", 10, "Peak techno energy kicking in—laser rig glowing inside Ozran room.", "Vibe"),
    ("raeeth-vagator", "packed", 22, "Main room full swing; cab queue forming outside Vagator junction.", "Queue"),
    ("curlies-anjuna", "buzzing", 8, "Sea breeze cooling down the sand deck, awesome late set.", "Beach"),
    ("taj-mahal-agra", "chill", 15, "Golden pink mist lifting off the marble dome—East Gate moving smoothly.", "Sunrise"),
    ("toit-bengaluru", "packed", 24, "Weekend buzz across all floors, Basmati Blonde flowing steady.", "Crowd"),
    ("bastian-mumbai", "packed", 20, "48th-floor skyline sparkling tonight; dress code checked at lobby.", "Vibe"),
    ("alleppey-backwaters", "quiet", 0, "Mirror-calm morning canals with light mist over coconut palms.", "Nature"),
    ("cherrapunji-meghalaya", "quiet", 0, "Dry winter blue sky—Dawki river transparency is crystal clear.", "Tip"),
    ("varanasi-ghats", "buzzing", 10, "Glowing lamps along Dashashwamedh steps; wooden boats filling up.", "Aarti"),
    ("pangong-ladakh", "quiet", 0, "Sub-zero crisp air and unreal stars above frozen lake shores.", "Weather"),
    ("radhanagar-andaman", "quiet", 0, "Glassy neon-cyan lagoon with 20m dive visibility right now.", "Beach"),
    ("soro-assagao", "chill", 6, "Great funk set and craft cocktails without the crush.", "Vibe"),
    ("dylans-shillong", "chill", 5, "Warm cocoa and acoustic playlist humming on a cool Shillong evening.", "Coffee"),
    ("tapri-jaipur", "buzzing", 12, "Rooftop cutting chai terrace packed for sunset over Central Park.", "Coffee"),
]
last_demo_place_id = ""

DEMO_NAMES = [
    "Saanvi", "Vikram", "Aisha", "Nikhil", "Zoya", "Rishi", "Tara", "Siddharth",
    "Maya", "Karan", "Ishita", "Omkar", "Priya", "Elena", "Lucas", "Nadia",
]

# Thread-safe globals
db_lock = threading.Lock()
cache_lock = threading.Lock()
sse_lock = threading.Lock()
sse_clients: list[queue.Queue[str]] = []
weather_cache: dict[str, Any] = {"ts": 0.0, "payload": None}
discover_cache: dict[str, tuple[float, dict[str, Any]]] = {}

with SEED_FILE.open("r", encoding="utf-8") as fh:
    SEED_DATA = json.load(fh)

PLACES_BY_ID = {p["id"]: p for p in SEED_DATA["places"]}


def now_ist() -> dt.datetime:
    return dt.datetime.now(IST)


def format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def broadcast(event: str, data: dict[str, Any]) -> None:
    msg = format_sse(event, data)
    with sse_lock:
        dead: list[queue.Queue[str]] = []
        for q in sse_clients:
            try:
                q.put_nowait(msg)
            except queue.Full:
                dead.append(q)
        for q in dead:
            if q in sse_clients:
                sse_clients.remove(q)


def init_db() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_FILE) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS checkins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                place_id TEXT NOT NULL,
                author TEXT NOT NULL,
                crowd_level TEXT NOT NULL,
                wait_mins INTEGER NOT NULL DEFAULT 0,
                vibe_note TEXT NOT NULL,
                tag TEXT NOT NULL DEFAULT 'Vibe',
                upvotes INTEGER NOT NULL DEFAULT 0,
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                place_id TEXT,
                title TEXT NOT NULL,
                venue_name TEXT NOT NULL,
                area TEXT NOT NULL,
                region TEXT NOT NULL,
                genre TEXT NOT NULL,
                start_iso TEXT NOT NULL,
                end_iso TEXT NOT NULL,
                price_label TEXT NOT NULL,
                lineup TEXT NOT NULL,
                ticket_url TEXT,
                source_note TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )

        # Seed check-ins only if table empty
        count = conn.execute("SELECT COUNT(*) FROM checkins").fetchone()[0]
        if count == 0:
            base_now = now_ist()
            for item in SEED_DATA.get("seed_checkins", []):
                ts = (base_now - dt.timedelta(minutes=item["minutes_ago"])).isoformat()
                conn.execute(
                    """
                    INSERT INTO checkins (place_id, author, crowd_level, wait_mins, vibe_note, tag, upvotes, is_demo, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
                    """,
                    (
                        item["place_id"],
                        item["author"],
                        item["crowd_level"],
                        int(item.get("wait_mins", 0)),
                        item["vibe_note"],
                        item.get("tag", "Vibe"),
                        random.randint(1, 9),
                        ts,
                    ),
                )

        # Seed curated Dec 2026 events if missing
        for evt in SEED_DATA.get("events", []):
            conn.execute(
                """
                INSERT OR IGNORE INTO events
                (id, place_id, title, venue_name, area, region, genre, start_iso, end_iso, price_label, lineup, ticket_url, source_note, is_demo, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    evt["id"],
                    evt.get("place_id"),
                    evt["title"],
                    evt["venue_name"],
                    evt["area"],
                    evt["region"],
                    evt["genre"],
                    evt["start_iso"],
                    evt["end_iso"],
                    evt["price_label"],
                    evt["lineup"],
                    evt.get("ticket_url", ""),
                    evt.get("source_note", "Curated Calendar"),
                    now_ist().isoformat(),
                ),
            )
        conn.commit()


def row_to_checkin(row: sqlite3.Row) -> dict[str, Any]:
    place = PLACES_BY_ID.get(row["place_id"], {})
    return {
        "id": row["id"],
        "place_id": row["place_id"],
        "place_name": place.get("name", row["place_id"]),
        "area": place.get("area", "India"),
        "state": place.get("state", "Goa"),
        "region": place.get("region", "goa"),
        "category": place.get("category", "place"),
        "instagram_handle": (place.get("instagram") or {}).get("handle", "incredibleindia"),
        "author": row["author"],
        "crowd_level": row["crowd_level"],
        "wait_mins": row["wait_mins"],
        "vibe_note": row["vibe_note"],
        "tag": row["tag"],
        "upvotes": row["upvotes"],
        "is_demo": bool(row["is_demo"]),
        "created_at": row["created_at"],
    }


def row_to_event(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "place_id": row["place_id"],
        "title": row["title"],
        "venue_name": row["venue_name"],
        "area": row["area"],
        "region": row["region"],
        "genre": row["genre"],
        "start_iso": row["start_iso"],
        "end_iso": row["end_iso"],
        "price_label": row["price_label"],
        "lineup": row["lineup"],
        "ticket_url": row["ticket_url"] or "",
        "source_note": row["source_note"],
        "is_demo": bool(row["is_demo"]),
        "created_at": row["created_at"],
    }


def get_checkins(limit: int = 45, include_demo: bool = True) -> list[dict[str, Any]]:
    with db_lock, sqlite3.connect(DB_FILE) as conn:
        conn.row_factory = sqlite3.Row
        if include_demo:
            rows = conn.execute(
                "SELECT * FROM checkins ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM checkins WHERE is_demo = 0 ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        return [row_to_checkin(r) for r in rows]


def get_events() -> list[dict[str, Any]]:
    with db_lock, sqlite3.connect(DB_FILE) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM events ORDER BY start_iso ASC").fetchall()
        return [row_to_event(r) for r in rows]


def compute_crowd_summary(checkins: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Aggregate latest check-ins per place to derive real-time crowd score & wait time."""
    buckets: dict[str, list[dict[str, Any]]] = {}
    for c in checkins:
        buckets.setdefault(c["place_id"], []).append(c)

    summary: dict[str, dict[str, Any]] = {}
    for pid, items in buckets.items():
        top = items[:4]
        avg_score = round(sum(CROWD_SCORES.get(i["crowd_level"], 50) for i in top) / len(top))
        avg_wait = round(sum(int(i["wait_mins"]) for i in top) / len(top))
        latest = top[0]
        summary[pid] = {
            "score": avg_score,
            "crowd_level": latest["crowd_level"],
            "wait_mins": avg_wait,
            "report_count": len(items),
            "last_report_at": latest["created_at"],
            "last_note": latest["vibe_note"],
            "last_is_demo": latest["is_demo"],
        }
    return summary


def fetch_json_url(url: str, timeout: float = 5.0) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "GoaNowLiveGuide/1.0 (+local-dev)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def seasonal_fallback_weather() -> dict[str, Any]:
    """Honest clearly-labeled late-December India climatology fallback when offline."""
    now = now_ist()
    hour = now.hour + now.minute / 60.0
    is_day = 6.9 <= hour <= 18.1
    diurnal = 3.6 * max(0.0, 1.0 - abs(hour - 14.0) / 5.0) if is_day else 0.0

    zones: dict[str, Any] = {}
    for key, meta in WEATHER_ZONES.items():
        temp = meta["base_temp"] + diurnal
        wave = meta["wave"]
        sst = meta["sst"]
        coastal = meta["coastal"]
        zones[key] = {
            "label": meta["label"],
            "lat": meta["lat"],
            "lng": meta["lng"],
            "coastal": coastal,
            "temp_c": round(temp, 1),
            "feels_like_c": round(temp + (1.0 if temp > 20 else -1.5), 1),
            "humidity_pct": 62 if coastal else 48,
            "wind_kmh": 11 if coastal else 8,
            "wind_gust_kmh": 16 if coastal else 13,
            "cloud_pct": 12,
            "uv_index": round(max(0.0, 6.2 * (1.0 - abs(hour - 12.5) / 5.5)), 1) if is_day else 0.0,
            "condition": "Clear crisp sky" if temp < 12 else ("Clear sky" if not is_day else "Mainly clear"),
            "weather_code": 0 if not is_day else 1,
            "is_day": is_day,
            "sunrise": f"{now.strftime('%Y-%m-%d')}T06:58",
            "sunset": f"{now.strftime('%Y-%m-%d')}T18:05",
            "precip_prob_max": 5,
            "wave_height_m": wave,
            "wave_period_s": 11.2 if coastal else 0.0,
            "sea_temp_c": sst,
            "swim_rating": ("Calm & Swimmable" if wave < 0.85 else "Moderate Chop") if coastal else ("Crisp Cold Air" if temp < 14 else "Pleasant Outdoors"),
        }
    return {
        "source": "seasonal-fallback",
        "source_label": "Dec Seasonal Baseline (offline)",
        "updated_at": now.isoformat(),
        "fallback": True,
        "zones": zones,
    }


def fetch_live_weather(force: bool = False) -> dict[str, Any]:
    with cache_lock:
        age = time.time() - weather_cache["ts"]
        if not force and weather_cache["payload"] is not None and age < 300:
            return weather_cache["payload"]

    zones: dict[str, Any] = {}
    any_live = False
    for key, meta in WEATHER_ZONES.items():
        lat, lng = meta["lat"], meta["lng"]
        coastal = meta["coastal"]
        w_url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lng}"
            "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m"
            "&daily=sunrise,sunset,uv_index_max,precipitation_probability_max"
            "&timezone=Asia%2FKolkata&forecast_days=1"
        )
        try:
            w = fetch_json_url(w_url, timeout=4.0)
            cur = w.get("current", {})
            daily = w.get("daily", {})
            any_live = True
            wave_h, wave_p, sst = (meta["wave"], 10.5, meta["sst"]) if coastal else (0.0, 0.0, 0.0)
            if coastal:
                m_url = (
                    f"https://marine-api.open-meteo.com/v1/marine?latitude={lat}&longitude={lng}"
                    "&current=wave_height,wave_period,sea_surface_temperature"
                    "&timezone=Asia%2FKolkata"
                )
                try:
                    m = fetch_json_url(m_url, timeout=3.5)
                    mcur = m.get("current", {})
                    if mcur.get("wave_height") is not None:
                        wave_h = float(mcur["wave_height"])
                    if mcur.get("wave_period") is not None:
                        wave_p = float(mcur["wave_period"])
                    if mcur.get("sea_surface_temperature") is not None:
                        sst = float(mcur["sea_surface_temperature"])
                except Exception:
                    pass

            wcode = int(cur.get("weather_code", 1))
            is_day = bool(cur.get("is_day", 0))
            temp_c = round(float(cur.get("temperature_2m", meta["base_temp"])), 1)
            rating = (
                ("Calm & Swimmable" if wave_h < 0.8 else ("Light Swell" if wave_h < 1.3 else "Caution · Strong Surf"))
                if coastal
                else ("Crisp Cold Air" if temp_c < 14 else "Pleasant Outdoors")
            )
            zones[key] = {
                "label": meta["label"],
                "lat": lat,
                "lng": lng,
                "coastal": coastal,
                "temp_c": temp_c,
                "feels_like_c": round(float(cur.get("apparent_temperature", temp_c)), 1),
                "humidity_pct": int(cur.get("relative_humidity_2m", 60)),
                "wind_kmh": round(float(cur.get("wind_speed_10m", 10.0)), 1),
                "wind_gust_kmh": round(float(cur.get("wind_gusts_10m", 14.0)), 1),
                "cloud_pct": int(cur.get("cloud_cover", 15)),
                "uv_index": round(float((daily.get("uv_index_max") or [6.0])[0]) if is_day else 0.0, 1),
                "condition": WMO_LABELS.get(wcode, "Fair"),
                "weather_code": wcode,
                "is_day": is_day,
                "sunrise": (daily.get("sunrise") or [f"{now_ist().strftime('%Y-%m-%d')}T06:58"])[0],
                "sunset": (daily.get("sunset") or [f"{now_ist().strftime('%Y-%m-%d')}T18:05"])[0],
                "precip_prob_max": int((daily.get("precipitation_probability_max") or [5])[0]),
                "wave_height_m": round(wave_h, 2),
                "wave_period_s": round(wave_p, 1),
                "sea_temp_c": round(sst, 1),
                "swim_rating": rating,
            }
        except Exception:
            break

    if any_live and len(zones) == len(WEATHER_ZONES):
        payload = {
            "source": "open-meteo-live",
            "source_label": "Open-Meteo Live Weather & Marine",
            "updated_at": now_ist().isoformat(),
            "fallback": False,
            "zones": zones,
        }
    else:
        payload = seasonal_fallback_weather()

    with cache_lock:
        weather_cache["ts"] = time.time()
        weather_cache["payload"] = payload
    return payload


def query_overpass_osm(category: str, region: str, query_text: str) -> dict[str, Any]:
    """Query live OpenStreetMap Overpass API for real cafes, places, or nightlife across India."""
    bbox_map = {
        "goa": (14.89, 73.68, 15.79, 74.34),
        "north": (24.0, 72.5, 35.0, 84.5),
        "west": (15.8, 68.1, 24.5, 76.5),
        "south": (8.0, 73.5, 19.2, 84.8),
        "east": (17.7, 81.2, 27.6, 89.8),
        "northeast": (21.9, 88.0, 29.5, 97.4),
        "central": (17.8, 74.0, 26.8, 84.5),
        "islands": (6.7, 71.5, 13.8, 94.0),
        "all": (6.7, 68.1, 35.5, 97.4),
    }
    south, west, north, east = bbox_map.get(region, bbox_map["goa"])
    cache_key = f"{category}:{region}:{query_text.strip().lower()}"
    with cache_lock:
        cached = discover_cache.get(cache_key)
        if cached and time.time() - cached[0] < 600:
            return cached[1]

    selector_map = {
        "cafe": f'node["amenity"="cafe"]["name"]({south},{west},{north},{east});',
        "party": (
            f'node["amenity"~"nightclub|bar|pub"]["name"]({south},{west},{north},{east});'
        ),
        "place": (
            f'node["tourism"~"attraction|viewpoint"]["name"]({south},{west},{north},{east});'
            f'node["natural"="beach"]["name"]({south},{west},{north},{east});'
        ),
    }
    sel = selector_map.get(category, selector_map["cafe"])
    overpass_ql = f"[out:json][timeout:10];({sel});out body 45;"
    url = "https://overpass-api.de/api/interpreter?" + urllib.parse.urlencode({"data": overpass_ql})

    try:
        raw = fetch_json_url(url, timeout=9.0)
        q_low = query_text.strip().lower()
        results: list[dict[str, Any]] = []
        seen: set[str] = set()
        for el in raw.get("elements", []):
            tags = el.get("tags", {})
            name = (tags.get("name") or "").strip()
            if not name:
                continue
            key = name.lower()
            if key in seen:
                continue
            if q_low and q_low not in key and q_low not in json.dumps(tags).lower():
                continue
            seen.add(key)
            lat = el.get("lat")
            lng = el.get("lon")
            if lat is None or lng is None:
                continue
            slug = "".join(ch for ch in name.lower() if ch.isalnum())
            results.append(
                {
                    "id": f"osm-{el.get('id')}",
                    "name": name,
                    "category": category,
                    "lat": lat,
                    "lng": lng,
                    "area": tags.get("addr:suburb") or tags.get("addr:city") or region.title(),
                    "opening_hours": tags.get("opening_hours") or "Check venue hours",
                    "cuisine": tags.get("cuisine") or tags.get("amenity") or tags.get("tourism") or tags.get("natural") or "",
                    "website": tags.get("website") or "",
                    "maps_url": f"https://www.google.com/maps/search/?api=1&query={lat},{lng}",
                    "instagram_url": f"https://www.instagram.com/explore/tags/{slug}/" if slug else "https://www.instagram.com/incredibleindia/",
                    "source": "OpenStreetMap Live",
                }
            )
            if len(results) >= 24:
                break

        payload = {
            "source": "overpass-live",
            "offline": False,
            "count": len(results),
            "results": results,
            "fetched_at": now_ist().isoformat(),
        }
        with cache_lock:
            discover_cache[cache_key] = (time.time(), payload)
        return payload
    except Exception as exc:
        q_low = query_text.strip().lower()
        local_matches = []
        for p in SEED_DATA["places"]:
            if category != "all" and p["category"] != category:
                continue
            if region != "all" and p["region"] != region:
                continue
            hay = f"{p['name']} {p['state']} {p['area']} {' '.join(p.get('tags', []))} {p.get('subcategory', '')}".lower()
            if q_low and q_low not in hay:
                continue
            ig = p.get("instagram") or {}
            local_matches.append(
                {
                    "id": f"local-{p['id']}",
                    "name": p["name"],
                    "category": p["category"],
                    "lat": p["lat"],
                    "lng": p["lng"],
                    "area": f"{p['area']}, {p.get('state', 'India')}",
                    "opening_hours": p["hours"].get("schedule_note", ""),
                    "cuisine": p.get("subcategory", ""),
                    "website": "",
                    "maps_url": p["external_links"]["maps"],
                    "instagram_url": ig.get("url", "https://www.instagram.com/incredibleindia/"),
                    "instagram_handle": ig.get("handle", "incredibleindia"),
                    "source": "Curated Local Fallback",
                }
            )
        return {
            "source": "offline-fallback",
            "offline": True,
            "error": f"Live OpenStreetMap endpoint unavailable ({type(exc).__name__}). Showing matching curated India spots instead.",
            "count": len(local_matches),
            "results": local_matches,
            "fetched_at": now_ist().isoformat(),
        }


def demo_pulse_worker(stop_event: threading.Event) -> None:
    """Emit clearly-labeled ambient demo pulse check-ins over SSE so real-time streaming is alive."""
    global last_demo_place_id
    while not stop_event.wait(18.0):
        with sse_lock:
            has_clients = len(sse_clients) > 0
        if not has_clients:
            continue
        choices = [t for t in DEMO_PULSE_TEMPLATES if t[0] != last_demo_place_id] or DEMO_PULSE_TEMPLATES
        place_id, crowd_level, wait_mins, vibe_note, tag = random.choice(choices)
        last_demo_place_id = place_id
        author = f"{random.choice(DEMO_NAMES)} · Live Sim"
        ts = now_ist().isoformat()
        with db_lock, sqlite3.connect(DB_FILE) as conn:
            conn.row_factory = sqlite3.Row
            cur = conn.execute(
                """
                INSERT INTO checkins (place_id, author, crowd_level, wait_mins, vibe_note, tag, upvotes, is_demo, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?)
                """,
                (place_id, author, crowd_level, wait_mins, vibe_note, tag, ts),
            )
            # Keep demo rows bounded so DB stays tidy
            conn.execute(
                """
                DELETE FROM checkins
                WHERE is_demo = 1 AND id NOT IN (
                    SELECT id FROM checkins WHERE is_demo = 1 ORDER BY id DESC LIMIT 40
                )
                """
            )
            row = conn.execute("SELECT * FROM checkins WHERE id = ?", (cur.lastrowid,)).fetchone()
            conn.commit()
        if row:
            payload = row_to_checkin(row)
            summary = compute_crowd_summary(get_checkins(limit=60, include_demo=True))
            broadcast("checkin", {"checkin": payload, "crowd_summary": summary.get(place_id)})


def weather_refresh_worker(stop_event: threading.Event) -> None:
    """Periodically refresh live weather & marine telemetry and broadcast to SSE clients."""
    while not stop_event.wait(300.0):
        payload = fetch_live_weather(force=True)
        broadcast("weather", payload)


def sse_heartbeat_worker(stop_event: threading.Event) -> None:
    while not stop_event.wait(20.0):
        with sse_lock:
            count = len(sse_clients)
        if count > 0:
            broadcast("heartbeat", {"server_time": now_ist().isoformat(), "listeners": count})


class GoaNowHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Quiet clean request logs
        print(f"[{now_ist().strftime('%H:%M:%S')}] {self.address_string()} {format % args}")

    def send_json(self, payload: dict[str, Any], status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 65536:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            with sse_lock:
                listeners = len(sse_clients)
            self.send_json({"ok": True, "server_time": now_ist().isoformat(), "listeners": listeners})
            return

        if path == "/api/state":
            include_demo = qs.get("include_demo", ["1"])[0] != "0"
            checkins = get_checkins(limit=50, include_demo=include_demo)
            events = get_events()
            weather = fetch_live_weather()
            with sse_lock:
                listeners = len(sse_clients)
            self.send_json(
                {
                    "server_time": now_ist().isoformat(),
                    "listeners": listeners,
                    "meta": SEED_DATA["meta"],
                    "advisories": SEED_DATA["advisories"],
                    "state_tourism": SEED_DATA.get("state_tourism", []),
                    "places": SEED_DATA["places"],
                    "events": events,
                    "checkins": checkins,
                    "crowd_summary": compute_crowd_summary(get_checkins(limit=80, include_demo=True)),
                    "weather": weather,
                }
            )
            return

        if path == "/api/weather":
            force = qs.get("refresh", ["0"])[0] == "1"
            self.send_json(fetch_live_weather(force=force))
            return

        if path == "/api/discover":
            category = qs.get("category", ["cafe"])[0]
            region = qs.get("region", ["north"])[0]
            q = qs.get("q", [""])[0][:80]
            self.send_json(query_overpass_osm(category, region, q))
            return

        if path == "/api/stream":
            self.handle_sse()
            return

        self.serve_static(path)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/checkins":
            try:
                body = self.read_json_body()
            except Exception:
                self.send_json({"error": "Invalid JSON body"}, status=400)
                return

            place_id = str(body.get("place_id", "")).strip()
            if place_id not in PLACES_BY_ID:
                self.send_json({"error": "Unknown place_id"}, status=400)
                return
            crowd_level = str(body.get("crowd_level", "buzzing")).strip().lower()
            if crowd_level not in CROWD_SCORES:
                crowd_level = "buzzing"
            try:
                wait_mins = max(0, min(180, int(body.get("wait_mins", 0))))
            except Exception:
                wait_mins = 0
            author = (str(body.get("author", "")).strip() or "Goa Explorer")[:32]
            vibe_note = str(body.get("vibe_note", "")).strip()[:240]
            if not vibe_note:
                self.send_json({"error": "Please add a short live note"}, status=400)
                return
            tag = (str(body.get("tag", "Vibe")).strip() or "Vibe")[:18]
            ts = now_ist().isoformat()

            with db_lock, sqlite3.connect(DB_FILE) as conn:
                conn.row_factory = sqlite3.Row
                cur = conn.execute(
                    """
                    INSERT INTO checkins (place_id, author, crowd_level, wait_mins, vibe_note, tag, upvotes, is_demo, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)
                    """,
                    (place_id, author, crowd_level, wait_mins, vibe_note, tag, ts),
                )
                row = conn.execute("SELECT * FROM checkins WHERE id = ?", (cur.lastrowid,)).fetchone()
                conn.commit()

            payload = row_to_checkin(row)
            summary = compute_crowd_summary(get_checkins(limit=80, include_demo=True))
            broadcast("checkin", {"checkin": payload, "crowd_summary": summary.get(place_id)})
            self.send_json({"ok": True, "checkin": payload, "crowd_summary": summary.get(place_id)}, status=201)
            return

        if path.startswith("/api/checkins/") and path.endswith("/upvote"):
            parts = path.strip("/").split("/")
            if len(parts) != 4:
                self.send_json({"error": "Invalid path"}, status=400)
                return
            try:
                cid = int(parts[2])
            except ValueError:
                self.send_json({"error": "Invalid check-in id"}, status=400)
                return
            with db_lock, sqlite3.connect(DB_FILE) as conn:
                conn.execute("UPDATE checkins SET upvotes = upvotes + 1 WHERE id = ?", (cid,))
                row = conn.execute("SELECT upvotes FROM checkins WHERE id = ?", (cid,)).fetchone()
                conn.commit()
            if not row:
                self.send_json({"error": "Check-in not found"}, status=404)
                return
            broadcast("upvote", {"id": cid, "upvotes": row[0]})
            self.send_json({"ok": True, "id": cid, "upvotes": row[0]})
            return

        if path == "/api/events":
            try:
                body = self.read_json_body()
            except Exception:
                self.send_json({"error": "Invalid JSON body"}, status=400)
                return
            title = str(body.get("title", "")).strip()[:80]
            venue_name = str(body.get("venue_name", "")).strip()[:60]
            area = (str(body.get("area", "Vagator")).strip() or "Vagator")[:32]
            region = str(body.get("region", "goa")).strip().lower()
            if region not in ("goa", "north", "west", "south", "east", "northeast", "central", "islands"):
                region = "goa"
            genre = (str(body.get("genre", "House / Techno")).strip() or "Live Music")[:40]
            price_label = (str(body.get("price_label", "Check venue")).strip() or "Free")[:28]
            lineup = (str(body.get("lineup", "TBA")).strip() or "Community Listed")[:100]
            start_iso = str(body.get("start_iso", "")).strip()
            end_iso = str(body.get("end_iso", "")).strip()
            place_id = str(body.get("place_id", "")).strip() or None
            if not title or not venue_name:
                self.send_json({"error": "Title and venue are required"}, status=400)
                return
            if not start_iso:
                start_dt = now_ist()
                start_iso = start_dt.isoformat()
            if not end_iso:
                try:
                    s_parsed = dt.datetime.fromisoformat(start_iso)
                    end_iso = (s_parsed + dt.timedelta(hours=5)).isoformat()
                except Exception:
                    end_iso = (now_ist() + dt.timedelta(hours=5)).isoformat()

            evt_id = f"usr-{int(time.time() * 1000)}-{random.randint(100,999)}"
            ts = now_ist().isoformat()
            with db_lock, sqlite3.connect(DB_FILE) as conn:
                conn.row_factory = sqlite3.Row
                conn.execute(
                    """
                    INSERT INTO events
                    (id, place_id, title, venue_name, area, region, genre, start_iso, end_iso, price_label, lineup, ticket_url, source_note, is_demo, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Community Drop', 0, ?)
                    """,
                    (
                        evt_id,
                        place_id if place_id in PLACES_BY_ID else None,
                        title,
                        venue_name,
                        area,
                        region,
                        genre,
                        start_iso,
                        end_iso,
                        price_label,
                        lineup,
                        f"https://www.google.com/search?q={urllib.parse.quote(title + ' ' + venue_name + ' Goa')}",
                        ts,
                    ),
                )
                row = conn.execute("SELECT * FROM events WHERE id = ?", (evt_id,)).fetchone()
                conn.commit()
            evt_payload = row_to_event(row)
            broadcast("event", {"event": evt_payload})
            self.send_json({"ok": True, "event": evt_payload}, status=201)
            return

        self.send_json({"error": "Not found"}, status=404)

    def handle_sse(self) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        client_q: queue.Queue[str] = queue.Queue(maxsize=32)
        with sse_lock:
            sse_clients.append(client_q)
            listeners = len(sse_clients)

        try:
            hello = format_sse(
                "connected",
                {"server_time": now_ist().isoformat(), "listeners": listeners},
            )
            self.wfile.write(hello.encode("utf-8"))
            self.wfile.flush()

            while True:
                try:
                    msg = client_q.get(timeout=25.0)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with sse_lock:
                if client_q in sse_clients:
                    sse_clients.remove(client_q)

    def serve_static(self, req_path: str) -> None:
        if req_path in ("/", ""):
            rel = "index.html"
        else:
            rel = req_path.lstrip("/")

        target = (PUBLIC_DIR / rel).resolve()
        if not str(target).startswith(str(PUBLIC_DIR.resolve())) or not target.exists() or target.is_dir():
            # SPA fallback for non-asset routes
            if "." not in Path(rel).name:
                target = PUBLIC_DIR / "index.html"
            else:
                self.send_error(HTTPStatus.NOT_FOUND, "File not found")
                return

        ctype, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            ctype = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            ctype = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            ctype = "text/html; charset=utf-8"
        elif ctype is None:
            ctype = "application/octet-stream"

        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        if target.suffix in (".png", ".jpg", ".jpeg", ".webp", ".svg"):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    port = int(os.environ.get("PORT", "8765"))
    host = os.environ.get("HOST", "127.0.0.1")
    init_db()

    # Warm weather cache in background so startup is instantaneous
    stop_event = threading.Event()
    threading.Thread(target=fetch_live_weather, kwargs={"force": True}, daemon=True).start()
    threading.Thread(target=demo_pulse_worker, args=(stop_event,), daemon=True).start()
    threading.Thread(target=weather_refresh_worker, args=(stop_event,), daemon=True).start()
    threading.Thread(target=sse_heartbeat_worker, args=(stop_event,), daemon=True).start()

    server = ThreadingHTTPServer((host, port), GoaNowHandler)
    print(f"🌴 GOA NOW live server listening at http://{host}:{port}")
    print(f"   IST Clock: {now_ist().strftime('%Y-%m-%d %H:%M:%S %Z')}")
    print("   Endpoints: /api/state | /api/stream (SSE) | /api/weather | /api/discover | /api/checkins | /api/events")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down GOA NOW server...")
    finally:
        stop_event.set()
        server.server_close()


if __name__ == "__main__":
    main()

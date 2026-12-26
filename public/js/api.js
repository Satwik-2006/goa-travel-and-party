// Unified API & real-time client for INDIA & GOA NOW
// Supports both:
//   1. Full Python backend mode (SSE + SQLite + server proxies) when running server.py locally
//   2. Static GitHub Pages Live Mode (direct Open-Meteo + Overpass + localStorage + BroadcastChannel)

const IS_STATIC_HOST =
  location.hostname.endsWith("github.io") ||
  location.protocol === "file:";

let staticMode = IS_STATIC_HOST;
let cachedSeed = null;
let cachedWeather = null;
let weatherFetchedAt = 0;
let lastDemoPlace = "";

const LS_CHECKINS = "india_now_checkins_v1";
const LS_EVENTS = "india_now_events_v1";
const LS_UPVOTES = "india_now_upvotes_v1";
const SAVED_KEY = "goa_now_saved_v1";
const THEME_KEY = "goa_now_theme_v1";

const CROWD_SCORES = { quiet: 22, chill: 46, buzzing: 74, packed: 92 };

const WEATHER_ZONES = {
  goa: { label: "Goa (Vagator / Anjuna)", lat: 15.598, lng: 73.744, coastal: true, base_temp: 25.0, wave: 0.72, sst: 27.4 },
  delhi: { label: "Delhi / Agra", lat: 28.613, lng: 77.209, coastal: false, base_temp: 14.5, wave: 0.0, sst: 0.0 },
  jaipur: { label: "Jaipur (Rajasthan)", lat: 26.912, lng: 75.787, coastal: false, base_temp: 16.0, wave: 0.0, sst: 0.0 },
  mumbai: { label: "Mumbai (Maharashtra)", lat: 18.943, lng: 72.823, coastal: true, base_temp: 24.5, wave: 0.65, sst: 26.8 },
  bengaluru: { label: "Bengaluru (Karnataka)", lat: 12.971, lng: 77.594, coastal: false, base_temp: 18.5, wave: 0.0, sst: 0.0 },
  kerala: { label: "Kochi / Alleppey (Kerala)", lat: 9.931, lng: 76.267, coastal: true, base_temp: 26.2, wave: 0.58, sst: 28.6 },
  ladakh: { label: "Leh (Ladakh)", lat: 34.152, lng: 77.577, coastal: false, base_temp: -9.5, wave: 0.0, sst: 0.0 },
  varanasi: { label: "Varanasi (UP)", lat: 25.317, lng: 82.973, coastal: false, base_temp: 15.0, wave: 0.0, sst: 0.0 },
  shillong: { label: "Shillong (Meghalaya)", lat: 25.578, lng: 91.893, coastal: false, base_temp: 10.5, wave: 0.0, sst: 0.0 },
  andaman: { label: "Havelock (Andamans)", lat: 11.984, lng: 92.951, coastal: true, base_temp: 26.8, wave: 0.52, sst: 28.9 },
};

const WMO_LABELS = {
  0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
  45: "Light mist", 48: "Fog", 51: "Light drizzle", 53: "Drizzle",
  61: "Light rain", 63: "Moderate rain", 65: "Heavy rain", 80: "Brief shower",
  81: "Rain showers", 95: "Thunderstorm",
};

const DEMO_PULSE_TEMPLATES = [
  ["salud-vagator", "buzzing", 10, "Peak techno energy kicking in—laser rig glowing inside Ozran room.", "Vibe"],
  ["raeeth-vagator", "packed", 22, "Main room full swing; cab queue forming outside Vagator junction.", "Queue"],
  ["curlies-anjuna", "buzzing", 8, "Sea breeze cooling down the sand deck, awesome late set.", "Beach"],
  ["taj-mahal-agra", "chill", 15, "Golden pink mist lifting off the marble dome—East Gate moving smoothly.", "Sunrise"],
  ["toit-bengaluru", "packed", 24, "Weekend buzz across all floors, Basmati Blonde flowing steady.", "Crowd"],
  ["bastian-mumbai", "packed", 20, "48th-floor skyline sparkling tonight; dress code checked at lobby.", "Vibe"],
  ["alleppey-backwaters", "quiet", 0, "Mirror-calm morning canals with light mist over coconut palms.", "Nature"],
  ["cherrapunji-meghalaya", "quiet", 0, "Dry winter blue sky—Dawki river transparency is crystal clear.", "Tip"],
  ["varanasi-ghats", "buzzing", 10, "Glowing lamps along Dashashwamedh steps; wooden boats filling up.", "Aarti"],
  ["pangong-ladakh", "quiet", 0, "Sub-zero crisp air and unreal stars above frozen lake shores.", "Weather"],
  ["radhanagar-andaman", "quiet", 0, "Glassy neon-cyan lagoon with 20m dive visibility right now.", "Beach"],
  ["dylans-shillong", "chill", 5, "Warm cocoa and acoustic playlist humming on a cool Shillong evening.", "Coffee"],
  ["tapri-jaipur", "buzzing", 12, "Rooftop cutting chai terrace packed for sunset over Central Park.", "Coffee"],
];

const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("india_now_live_v1") : null;

export function isStaticMode() {
  return staticMode;
}

function readJson(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return raw ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function computeCrowdSummary(checkins) {
  const buckets = {};
  for (const c of checkins) {
    (buckets[c.place_id] ||= []).push(c);
  }
  const summary = {};
  for (const [pid, items] of Object.entries(buckets)) {
    const top = items.slice(0, 4);
    const avgScore = Math.round(top.reduce((a, b) => a + (CROWD_SCORES[b.crowd_level] ?? 50), 0) / top.length);
    const avgWait = Math.round(top.reduce((a, b) => a + Number(b.wait_mins || 0), 0) / top.length);
    const latest = top[0];
    summary[pid] = {
      score: avgScore,
      crowd_level: latest.crowd_level,
      wait_mins: avgWait,
      report_count: items.length,
      last_report_at: latest.created_at,
      last_note: latest.vibe_note,
      last_is_demo: Boolean(latest.is_demo),
    };
  }
  return summary;
}

function seasonalWeatherFallback() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const hour = ist.getUTCHours() + ist.getUTCMinutes() / 60;
  const isDay = hour >= 6.9 && hour <= 18.1;
  const diurnal = isDay ? 3.6 * Math.max(0, 1 - Math.abs(hour - 14) / 5) : 0;
  const dayStr = `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-${String(ist.getUTCDate()).padStart(2, "0")}`;

  const zones = {};
  for (const [key, meta] of Object.entries(WEATHER_ZONES)) {
    const temp = meta.base_temp + diurnal;
    zones[key] = {
      label: meta.label,
      lat: meta.lat,
      lng: meta.lng,
      coastal: meta.coastal,
      temp_c: Number(temp.toFixed(1)),
      feels_like_c: Number((temp + (temp > 20 ? 1 : -1.5)).toFixed(1)),
      humidity_pct: meta.coastal ? 62 : 48,
      wind_kmh: meta.coastal ? 11 : 8,
      wind_gust_kmh: meta.coastal ? 16 : 13,
      cloud_pct: 12,
      uv_index: isDay ? Number(Math.max(0, 6.2 * (1 - Math.abs(hour - 12.5) / 5.5)).toFixed(1)) : 0,
      condition: temp < 12 ? "Clear crisp sky" : isDay ? "Mainly clear" : "Clear sky",
      weather_code: isDay ? 1 : 0,
      is_day: isDay,
      sunrise: `${dayStr}T06:58`,
      sunset: `${dayStr}T18:05`,
      precip_prob_max: 5,
      wave_height_m: meta.wave,
      wave_period_s: meta.coastal ? 11.2 : 0,
      sea_temp_c: meta.sst,
      swim_rating: meta.coastal ? (meta.wave < 0.85 ? "Calm & Swimmable" : "Moderate Chop") : (temp < 14 ? "Crisp Cold Air" : "Pleasant Outdoors"),
    };
  }
  return {
    source: "seasonal-fallback",
    source_label: "Dec Seasonal Baseline (offline)",
    updated_at: now.toISOString(),
    fallback: true,
    zones,
  };
}

async function fetchDirectOpenMeteo(force = false) {
  if (!force && cachedWeather && Date.now() - weatherFetchedAt < 300000) {
    return cachedWeather;
  }
  const entries = Object.entries(WEATHER_ZONES);
  const zones = {};
  try {
    await Promise.all(
      entries.map(async ([key, meta]) => {
        const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${meta.lat}&longitude=${meta.lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m&daily=sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=1`;
        const wRes = await fetch(wUrl);
        if (!wRes.ok) throw new Error("Open-Meteo unavailable");
        const w = await wRes.json();
        const cur = w.current || {};
        const daily = w.daily || {};

        let waveH = meta.coastal ? meta.wave : 0;
        let waveP = meta.coastal ? 10.5 : 0;
        let sst = meta.coastal ? meta.sst : 0;
        if (meta.coastal) {
          try {
            const mUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${meta.lat}&longitude=${meta.lng}&current=wave_height,wave_period,sea_surface_temperature&timezone=Asia%2FKolkata`;
            const mRes = await fetch(mUrl);
            if (mRes.ok) {
              const m = await mRes.json();
              const mc = m.current || {};
              if (mc.wave_height != null) waveH = Number(mc.wave_height);
              if (mc.wave_period != null) waveP = Number(mc.wave_period);
              if (mc.sea_surface_temperature != null) sst = Number(mc.sea_surface_temperature);
            }
          } catch {}
        }

        const wcode = Number(cur.weather_code ?? 1);
        const isDay = Boolean(cur.is_day);
        const tempC = Number(Number(cur.temperature_2m ?? meta.base_temp).toFixed(1));
        zones[key] = {
          label: meta.label,
          lat: meta.lat,
          lng: meta.lng,
          coastal: meta.coastal,
          temp_c: tempC,
          feels_like_c: Number(Number(cur.apparent_temperature ?? tempC).toFixed(1)),
          humidity_pct: Math.round(Number(cur.relative_humidity_2m ?? 60)),
          wind_kmh: Number(Number(cur.wind_speed_10m ?? 10).toFixed(1)),
          wind_gust_kmh: Number(Number(cur.wind_gusts_10m ?? 14).toFixed(1)),
          cloud_pct: Math.round(Number(cur.cloud_cover ?? 15)),
          uv_index: isDay ? Number(Number((daily.uv_index_max || [6])[0]).toFixed(1)) : 0,
          condition: WMO_LABELS[wcode] || "Fair",
          weather_code: wcode,
          is_day: isDay,
          sunrise: (daily.sunrise || ["2026-12-27T06:58"])[0],
          sunset: (daily.sunset || ["2026-12-27T18:05"])[0],
          precip_prob_max: Math.round(Number((daily.precipitation_probability_max || [5])[0])),
          wave_height_m: Number(waveH.toFixed(2)),
          wave_period_s: Number(waveP.toFixed(1)),
          sea_temp_c: Number(sst.toFixed(1)),
          swim_rating: meta.coastal
            ? (waveH < 0.8 ? "Calm & Swimmable" : waveH < 1.3 ? "Light Swell" : "Caution · Strong Surf")
            : (tempC < 14 ? "Crisp Cold Air" : "Pleasant Outdoors"),
        };
      })
    );
    cachedWeather = {
      source: "open-meteo-live",
      source_label: "Open-Meteo Live Weather & Marine",
      updated_at: new Date().toISOString(),
      fallback: false,
      zones,
    };
  } catch {
    cachedWeather = seasonalWeatherFallback();
  }
  weatherFetchedAt = Date.now();
  return cachedWeather;
}

async function loadStaticSeed() {
  if (cachedSeed) return cachedSeed;
  const res = await fetch("./data/seed_data.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`Seed data load failed (${res.status})`);
  cachedSeed = await res.json();
  return cachedSeed;
}

function buildStaticCheckins(seed) {
  const byId = Object.fromEntries((seed.places || []).map((p) => [p.id, p]));
  const upvotesMap = readJson(LS_UPVOTES, {});
  const seedRows = (seed.seed_checkins || []).map((item, idx) => {
    const place = byId[item.place_id] || {};
    const id = 1000 + idx;
    return {
      id,
      place_id: item.place_id,
      place_name: place.name || item.place_id,
      area: place.area || "India",
      state: place.state || "Goa",
      region: place.region || "goa",
      category: place.category || "place",
      instagram_handle: place.instagram?.handle || "incredibleindia",
      author: item.author,
      crowd_level: item.crowd_level,
      wait_mins: Number(item.wait_mins || 0),
      vibe_note: item.vibe_note,
      tag: item.tag || "Vibe",
      upvotes: upvotesMap[id] ?? (3 + (idx % 5)),
      is_demo: true,
      created_at: new Date(Date.now() - Number(item.minutes_ago || 30) * 60000).toISOString(),
    };
  });
  const userRows = readJson(LS_CHECKINS, []).map((c) => ({
    ...c,
    upvotes: upvotesMap[c.id] ?? c.upvotes ?? 0,
  }));
  return [...userRows, ...seedRows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export async function fetchState(includeDemo = true) {
  if (!staticMode) {
    try {
      const res = await fetch(`./api/state?include_demo=${includeDemo ? "1" : "0"}`, { cache: "no-store" });
      if (res.ok && (res.headers.get("content-type") || "").includes("json")) {
        return await res.json();
      }
      staticMode = true;
    } catch {
      staticMode = true;
    }
  }

  const seed = await loadStaticSeed();
  const checkins = buildStaticCheckins(seed);
  const customEvents = readJson(LS_EVENTS, []);
  const weather = await fetchDirectOpenMeteo(false);
  return {
    server_time: new Date().toISOString(),
    mode: "static-live",
    listeners: 1,
    meta: seed.meta,
    advisories: seed.advisories || [],
    state_tourism: seed.state_tourism || [],
    places: seed.places || [],
    events: [...(seed.events || []), ...customEvents],
    checkins: includeDemo ? checkins : checkins.filter((c) => !c.is_demo),
    crowd_summary: computeCrowdSummary(checkins),
    weather,
  };
}

export async function fetchWeather(force = false) {
  if (!staticMode) {
    try {
      const res = await fetch(`./api/weather${force ? "?refresh=1" : ""}`, { cache: "no-store" });
      if (res.ok) return await res.json();
    } catch {
      staticMode = true;
    }
  }
  return fetchDirectOpenMeteo(force);
}

export async function discoverLiveOsm({ category, region, q }) {
  if (!staticMode) {
    const params = new URLSearchParams({ category, region, q: q || "" });
    const res = await fetch(`./api/discover?${params.toString()}`, { cache: "no-store" });
    if (res.ok) return await res.json();
  }

  const bboxMap = {
    goa: [14.89, 73.68, 15.79, 74.34],
    north: [24.0, 72.5, 35.0, 84.5],
    west: [15.8, 68.1, 24.5, 76.5],
    south: [8.0, 73.5, 19.2, 84.8],
    east: [17.7, 81.2, 27.6, 89.8],
    northeast: [21.9, 88.0, 29.5, 97.4],
    central: [17.8, 74.0, 26.8, 84.5],
    islands: [6.7, 71.5, 13.8, 94.0],
    all: [6.7, 68.1, 35.5, 97.4],
  };
  const [south, west, north, east] = bboxMap[region] || bboxMap.goa;
  const selMap = {
    cafe: `node["amenity"="cafe"]["name"](${south},${west},${north},${east});`,
    party: `node["amenity"~"nightclub|bar|pub"]["name"](${south},${west},${north},${east});`,
    place: `node["tourism"~"attraction|viewpoint"]["name"](${south},${west},${north},${east});node["natural"="beach"]["name"](${south},${west},${north},${east});`,
  };
  const ql = `[out:json][timeout:10];(${selMap[category] || selMap.cafe});out body 45;`;
  try {
    const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(ql)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const qLow = (q || "").trim().toLowerCase();
    const seen = new Set();
    const results = [];
    for (const el of raw.elements || []) {
      const tags = el.tags || {};
      const name = (tags.name || "").trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      if (qLow && !name.toLowerCase().includes(qLow) && !JSON.stringify(tags).toLowerCase().includes(qLow)) continue;
      seen.add(name.toLowerCase());
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "");
      results.push({
        id: `osm-${el.id}`,
        name,
        category,
        lat: el.lat,
        lng: el.lon,
        area: tags["addr:suburb"] || tags["addr:city"] || region,
        opening_hours: tags.opening_hours || "Check venue hours",
        cuisine: tags.cuisine || tags.amenity || tags.tourism || tags.natural || "",
        maps_url: `https://www.google.com/maps/search/?api=1&query=${el.lat},${el.lon}`,
        instagram_url: slug ? `https://www.instagram.com/explore/tags/${slug}/` : "https://www.instagram.com/incredibleindia/",
        source: "OpenStreetMap Live",
      });
      if (results.length >= 24) break;
    }
    return { source: "overpass-live", offline: false, count: results.length, results };
  } catch (err) {
    const seed = await loadStaticSeed();
    const qLow = (q || "").trim().toLowerCase();
    const results = (seed.places || [])
      .filter((p) => (category === "all" || p.category === category) && (region === "all" || p.region === region))
      .filter((p) => !qLow || `${p.name} ${p.state} ${p.area}`.toLowerCase().includes(qLow))
      .map((p) => ({
        id: `local-${p.id}`,
        name: p.name,
        category: p.category,
        lat: p.lat,
        lng: p.lng,
        area: `${p.area}, ${p.state}`,
        opening_hours: p.hours?.schedule_note || "",
        cuisine: p.subcategory,
        maps_url: p.external_links.maps,
        instagram_url: p.instagram?.url || "https://www.instagram.com/incredibleindia/",
        source: "Curated Local Fallback",
      }));
    return { source: "offline-fallback", offline: true, error: `Overpass API busy (${err.message}). Showing matching curated India spots.`, count: results.length, results };
  }
}

export async function submitCheckin(payload) {
  if (!staticMode) {
    const res = await fetch("./api/checkins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not submit check-in");
    return data;
  }

  const seed = await loadStaticSeed();
  const place = (seed.places || []).find((p) => p.id === payload.place_id) || {};
  const checkin = {
    id: Date.now(),
    place_id: payload.place_id,
    place_name: place.name || payload.place_id,
    area: place.area || "India",
    state: place.state || "Goa",
    region: place.region || "goa",
    category: place.category || "place",
    instagram_handle: place.instagram?.handle || "incredibleindia",
    author: payload.author || "India Explorer",
    crowd_level: payload.crowd_level || "buzzing",
    wait_mins: Number(payload.wait_mins || 0),
    vibe_note: payload.vibe_note,
    tag: payload.tag || "Vibe",
    upvotes: 0,
    is_demo: false,
    created_at: new Date().toISOString(),
  };
  const saved = [checkin, ...readJson(LS_CHECKINS, [])].slice(0, 60);
  writeJson(LS_CHECKINS, saved);
  const summary = computeCrowdSummary(buildStaticCheckins(seed))[payload.place_id];
  const msg = { ok: true, checkin, crowd_summary: summary };
  channel?.postMessage({ type: "checkin", payload: msg });
  window.dispatchEvent(new CustomEvent("india-now-local-event", { detail: { type: "checkin", payload: msg } }));
  return msg;
}

export async function upvoteCheckin(id) {
  if (!staticMode) {
    const res = await fetch(`./api/checkins/${id}/upvote`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upvote failed");
    return data;
  }

  const upvotesMap = readJson(LS_UPVOTES, {});
  upvotesMap[id] = Number(upvotesMap[id] || 0) + 1;
  writeJson(LS_UPVOTES, upvotesMap);
  const msg = { ok: true, id, upvotes: upvotesMap[id] };
  channel?.postMessage({ type: "upvote", payload: msg });
  return msg;
}

export async function submitEvent(payload) {
  if (!staticMode) {
    const res = await fetch("./api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not post event");
    return data;
  }

  const startIso = payload.start_iso || new Date().toISOString();
  const endIso = new Date(new Date(startIso).getTime() + 5 * 3600 * 1000).toISOString();
  const event = {
    id: `usr-${Date.now()}`,
    place_id: null,
    title: payload.title,
    venue_name: payload.venue_name,
    area: payload.area || "India",
    region: payload.region || "goa",
    genre: payload.genre || "Live Music",
    start_iso: startIso,
    end_iso: endIso,
    price_label: payload.price_label || "Check venue",
    lineup: payload.lineup || "Community Drop",
    ticket_url: `https://www.google.com/search?q=${encodeURIComponent(`${payload.title} ${payload.venue_name} India`)}`,
    source_note: "Saved Locally",
    is_demo: false,
    created_at: new Date().toISOString(),
  };
  writeJson(LS_EVENTS, [...readJson(LS_EVENTS, []), event].slice(-30));
  const msg = { ok: true, event };
  channel?.postMessage({ type: "event", payload: msg });
  window.dispatchEvent(new CustomEvent("india-now-local-event", { detail: { type: "event", payload: msg } }));
  return msg;
}

export function connectLiveStream(handlers) {
  if (staticMode) {
    handlers.onConnected?.({ listeners: 1, mode: "static-live" });

    const onChannel = (e) => {
      if (e.data?.type === "checkin") handlers.onCheckin?.(e.data.payload);
      if (e.data?.type === "upvote") handlers.onUpvote?.(e.data.payload);
      if (e.data?.type === "event") handlers.onEvent?.(e.data.payload);
    };
    const onLocal = (e) => onChannel({ data: e.detail });
    channel?.addEventListener("message", onChannel);
    window.addEventListener("india-now-local-event", onLocal);

    const pulseTimer = setInterval(async () => {
      try {
        const seed = await loadStaticSeed();
        const choices = DEMO_PULSE_TEMPLATES.filter((t) => t[0] !== lastDemoPlace);
        const [placeId, crowdLevel, waitMins, vibeNote, tag] = choices[Math.floor(Math.random() * choices.length)];
        lastDemoPlace = placeId;
        const place = (seed.places || []).find((p) => p.id === placeId) || {};
        handlers.onCheckin?.({
          checkin: {
            id: Date.now(),
            place_id: placeId,
            place_name: place.name || placeId,
            area: place.area || "India",
            state: place.state || "Goa",
            region: place.region || "goa",
            category: place.category || "place",
            instagram_handle: place.instagram?.handle || "incredibleindia",
            author: "Live Sim",
            crowd_level: crowdLevel,
            wait_mins: waitMins,
            vibe_note: vibeNote,
            tag,
            upvotes: 0,
            is_demo: true,
            created_at: new Date().toISOString(),
          },
        });
      } catch {}
    }, 22000);

    const wxTimer = setInterval(async () => {
      handlers.onWeather?.(await fetchDirectOpenMeteo(true));
    }, 300000);

    return () => {
      channel?.removeEventListener("message", onChannel);
      window.removeEventListener("india-now-local-event", onLocal);
      clearInterval(pulseTimer);
      clearInterval(wxTimer);
    };
  }

  let es = null;
  let closed = false;
  let retryTimer = null;

  const open = () => {
    if (closed) return;
    es = new EventSource("./api/stream");
    es.addEventListener("connected", (e) => { try { handlers.onConnected?.(JSON.parse(e.data)); } catch {} });
    es.addEventListener("heartbeat", (e) => { try { handlers.onHeartbeat?.(JSON.parse(e.data)); } catch {} });
    es.addEventListener("checkin", (e) => { try { handlers.onCheckin?.(JSON.parse(e.data)); } catch {} });
    es.addEventListener("upvote", (e) => { try { handlers.onUpvote?.(JSON.parse(e.data)); } catch {} });
    es.addEventListener("event", (e) => { try { handlers.onEvent?.(JSON.parse(e.data)); } catch {} });
    es.addEventListener("weather", (e) => { try { handlers.onWeather?.(JSON.parse(e.data)); } catch {} });
    es.onerror = () => {
      handlers.onDisconnect?.();
      es?.close();
      if (!closed) retryTimer = setTimeout(open, 4000);
    };
  };
  open();
  return () => {
    closed = true;
    clearTimeout(retryTimer);
    es?.close();
  };
}

export function loadSavedIds() {
  return new Set(Array.isArray(readJson(SAVED_KEY, [])) ? readJson(SAVED_KEY, []) : []);
}

export function saveSavedIds(set) {
  writeJson(SAVED_KEY, [...set]);
}

export function loadTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

export function saveTheme(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
}

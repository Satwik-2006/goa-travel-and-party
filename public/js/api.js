// Unified API & real-time SSE client for GOA NOW

export async function fetchState(includeDemo = true) {
  const res = await fetch(`/api/state?include_demo=${includeDemo ? "1" : "0"}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`State request failed (${res.status})`);
  return res.json();
}

export async function fetchWeather(force = false) {
  const res = await fetch(`/api/weather${force ? "?refresh=1" : ""}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  return res.json();
}

export async function discoverLiveOsm({ category, region, q }) {
  const params = new URLSearchParams({ category, region, q: q || "" });
  const res = await fetch(`/api/discover?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Discovery failed (${res.status})`);
  return res.json();
}

export async function submitCheckin(payload) {
  const res = await fetch("/api/checkins", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not submit check-in");
  return data;
}

export async function upvoteCheckin(id) {
  const res = await fetch(`/api/checkins/${id}/upvote`, { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Upvote failed");
  return data;
}

export async function submitEvent(payload) {
  const res = await fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not post party/event");
  return data;
}

export function connectLiveStream(handlers) {
  let es = null;
  let closed = false;
  let retryTimer = null;

  const open = () => {
    if (closed) return;
    es = new EventSource("/api/stream");

    es.addEventListener("connected", (e) => {
      try {
        handlers.onConnected?.(JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener("heartbeat", (e) => {
      try {
        handlers.onHeartbeat?.(JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener("checkin", (e) => {
      try {
        handlers.onCheckin?.(JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener("upvote", (e) => {
      try {
        handlers.onUpvote?.(JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener("event", (e) => {
      try {
        handlers.onEvent?.(JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener("weather", (e) => {
      try {
        handlers.onWeather?.(JSON.parse(e.data));
      } catch {}
    });

    es.onerror = () => {
      handlers.onDisconnect?.();
      es?.close();
      if (!closed) {
        retryTimer = setTimeout(open, 4000);
      }
    };
  };

  open();

  return () => {
    closed = true;
    clearTimeout(retryTimer);
    es?.close();
  };
}

// Local storage helpers
const SAVED_KEY = "goa_now_saved_v1";
const THEME_KEY = "goa_now_theme_v1";

export function loadSavedIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

export function saveSavedIds(set) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...set]));
  } catch {}
}

export function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
}

// INDIA & GOA NOW — Main Real-Time App Controller

import {
  connectLiveStream,
  discoverLiveOsm,
  fetchState,
  fetchWeather,
  loadSavedIds,
  loadTheme,
  saveSavedIds,
  saveTheme,
  submitCheckin,
  submitEvent,
  upvoteCheckin,
} from "./api.js";
import { GoaMapController } from "./map.js";
import {
  renderAdvisories,
  renderCards,
  renderDetailDrawer,
  renderEvents,
  renderIgModal,
  renderInstagramHub,
  renderOsmResults,
  renderPulseFeed,
  renderRadarRail,
  renderSavedDrawer,
  renderTelemetry,
  showToast,
} from "./render.js";
import {
  evaluatePlaceStatus,
  getHeroGreeting,
  getIstParts,
  haversineKm,
} from "./time.js";

const state = {
  places: [],
  events: [],
  checkins: [],
  crowdSummary: {},
  advisories: [],
  stateTourism: [],
  weather: null,
  listeners: 1,
  osmPinned: [],
  weatherZone: "goa",
  pulseMode: "all",
  igModalTab: "boards",
  selectedPlaceId: null,
  savedIds: loadSavedIds(),
  userCoords: null,
  filters: {
    search: "",
    category: "all",
    region: "all",
    stateName: "all",
    openOnly: false,
    sort: "smart",
  },
  selectedCrowd: "buzzing",
};

let mapCtrl = null;
let stopStream = null;

function applyTheme(theme, persist = false) {
  document.documentElement.setAttribute("data-theme", theme);
  if (persist) saveTheme(theme);
  mapCtrl?.applyTiles(theme);
  const icon = document.getElementById("themeIcon");
  if (icon) {
    icon.innerHTML =
      theme === "dusk"
        ? `<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>`
        : `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>`;
  }
}

function getInitialTheme() {
  const saved = loadTheme();
  if (saved === "day" || saved === "dusk") return saved;
  const ist = getIstParts();
  return ist.hours >= 6 && ist.hours < 18 ? "day" : "dusk";
}

function copyHandle(text) {
  navigator.clipboard?.writeText(text).then(
    () => showToast("Copied Instagram Handle", `${text} ready to paste.`),
    () => showToast("Copy Failed", text)
  );
}

function deriveCrowd(place) {
  const live = state.crowdSummary[place.id];
  if (live) return live;
  const base = Number(place.baseline_crowd || 55);
  const level = base >= 78 ? "packed" : base >= 58 ? "buzzing" : base >= 38 ? "chill" : "quiet";
  return {
    score: base,
    crowd_level: level,
    wait_mins: Number(place.wait_mins_base || 0),
    report_count: 0,
  };
}

function getEnrichedPlaces(nowDate = new Date()) {
  return state.places.map((p) => {
    const status = evaluatePlaceStatus(p, nowDate);
    const crowd = deriveCrowd(p);
    const distanceKm = state.userCoords
      ? haversineKm(state.userCoords.lat, state.userCoords.lng, p.lat, p.lng)
      : null;
    return { ...p, status, crowd, distanceKm };
  });
}

function getFilteredPlaces(enriched) {
  const { search, category, region, stateName, openOnly, sort } = state.filters;
  const q = search.trim().toLowerCase().replace(/^@/, "");

  const list = enriched.filter((p) => {
    if (category !== "all" && p.category !== category) return false;
    if (region !== "all" && p.region !== region) return false;
    if (stateName !== "all" && p.state !== stateName) return false;
    if (openOnly && !p.status.open) return false;
    if (q) {
      const ig = p.instagram || {};
      const hay = `${p.name} ${p.state || ""} ${p.area} ${p.region} ${p.subcategory} ${p.vibe_summary} ${ig.handle || ""} ${ig.hashtag || ""} ${(p.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === "open") {
    list.sort((a, b) => Number(b.status.open) - Number(a.status.open) || b.rating - a.rating);
  } else if (sort === "quiet") {
    list.sort((a, b) => a.crowd.score - b.crowd.score || b.rating - a.rating);
  } else if (sort === "rating") {
    list.sort((a, b) => b.rating - a.rating || b.crowd.score - a.crowd.score);
  } else if (sort === "nearest" && state.userCoords) {
    list.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  } else {
    list.sort((a, b) => {
      const scoreA = (a.status.open ? 100 : 0) + (a.status.isPeak ? 12 : 0) + a.rating * 10 + (a.crowd.report_count ? 8 : 0) + (a.instagram?.kind === "official_venue" ? 6 : 0);
      const scoreB = (b.status.open ? 100 : 0) + (b.status.isPeak ? 12 : 0) + b.rating * 10 + (b.crowd.report_count ? 8 : 0) + (b.instagram?.kind === "official_venue" ? 6 : 0);
      return scoreB - scoreA;
    });
  }
  return list;
}

function updateClockAndHero(nowDate = new Date()) {
  const ist = getIstParts(nowDate);
  document.getElementById("istClock").textContent = `${ist.clockStr} IST`;
  document.getElementById("heroDate").textContent = `${ist.weekdayLabel} · ${ist.monthDay}, ${ist.year}`;

  const greet = getHeroGreeting(ist);
  document.getElementById("heroKicker").innerHTML = `<span class="live-dot-inline"></span> ${greet.kicker}`;
  document.getElementById("heroTitle").textContent = greet.headline;
  document.getElementById("heroSubtitle").textContent = greet.subtitle;
}

function updateStats(enriched) {
  const openCount = enriched.filter((p) => p.status.open).length;
  const statesCount = new Set(enriched.map((p) => p.state).filter(Boolean)).size;
  const goaZone = state.weather?.zones?.goa;

  document.getElementById("statOpen").textContent = String(openCount);
  document.getElementById("statStates").textContent = String(statesCount || 36);
  document.getElementById("statTotal").textContent = String(enriched.length);
  document.getElementById("statWave").textContent = goaZone ? `${goaZone.wave_height_m.toFixed(2)}m` : "--";
  document.getElementById("savedCount").textContent = String(state.savedIds.size);
}

function syncFilterChipsUi() {
  const { category, region, stateName, openOnly } = state.filters;
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.nav === category);
  });
  document.querySelectorAll("[data-category]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.category === category);
  });
  document.querySelectorAll("[data-region]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.region === region);
  });
  document.querySelectorAll("[data-filter-toggle='openOnly']").forEach((btn) => {
    btn.classList.toggle("is-active", openOnly);
  });
  document.getElementById("stateFilterSelect").value = stateName;

  const hasFilter = category !== "all" || region !== "all" || stateName !== "all" || openOnly || Boolean(state.filters.search.trim());
  document.getElementById("resetFiltersBtn").classList.toggle("hidden", !hasFilter);

  const labels = {
    all: stateName !== "all" ? `${stateName} Destinations` : region === "goa" ? "Goa Live — Places, Parties & Cafes" : "All India Destinations",
    party: "Parties, Clubs & Breweries",
    cafe: "Cafes, Roasteries & Bakeries",
    place: "Tourist Destinations & Wonders",
  };
  document.getElementById("directoryTitle").textContent = labels[category] || "All India Destinations";
  document.getElementById("directoryKicker").textContent = openOnly
    ? "Live open now filter active"
    : stateName !== "all"
      ? `Filtered to ${stateName}`
      : "All 28 States & 8 Union Territories";
}

function populateSelectors() {
  const ciSelect = document.getElementById("ciPlace");
  ciSelect.innerHTML = state.places
    .map((p) => `<option value="${p.id}">${p.name} (${p.area}, ${p.state || "India"})</option>`)
    .join("");

  const stateSelect = document.getElementById("stateFilterSelect");
  const states = [...new Set(state.places.map((p) => p.state).filter(Boolean))].sort();
  stateSelect.innerHTML =
    `<option value="all">All ${states.length} States / UTs</option>` +
    states.map((st) => `<option value="${st}">${st}</option>`).join("");
}

function renderAll(nowDate = new Date()) {
  const enriched = getEnrichedPlaces(nowDate);
  const filtered = getFilteredPlaces(enriched);
  const openNow = enriched
    .filter((p) => p.status.open)
    .sort((a, b) => b.crowd.score - a.crowd.score || b.rating - a.rating);

  updateStats(enriched);
  renderTelemetry(state.weather, state.weatherZone, nowDate);
  renderRadarRail(openNow, openDetail);
  renderPulseFeed(state.checkins, state.pulseMode, state.listeners, nowDate, {
    onSelectPlace: openDetail,
    onUpvote: handleUpvote,
  });
  renderEvents(state.events, nowDate, { onSelectPlace: openDetail });
  renderCards(filtered, state.savedIds, {
    onSelect: openDetail,
    onToggleSave: toggleSave,
    onCheckin: openCheckinModal,
  });
  renderInstagramHub(state.stateTourism, document.getElementById("igHubSearch").value || "", {
    onCopyHandle: copyHandle,
    onFilterState: (stName) => {
      state.filters.stateName = stName;
      state.filters.region = "all";
      state.filters.category = "all";
      renderAll();
      document.getElementById("directory-section").scrollIntoView({ behavior: "smooth" });
    },
  });
  mapCtrl?.updateMarkers(filtered, state.osmPinned);
  syncFilterChipsUi();

  if (state.selectedPlaceId) {
    const selected = enriched.find((p) => p.id === state.selectedPlaceId);
    if (selected) {
      const placeReports = state.checkins.filter((c) => c.place_id === selected.id);
      renderDetailDrawer(selected, placeReports, state.savedIds.has(selected.id), nowDate, {
        onClose: closeDrawers,
        onToggleSave: toggleSave,
        onCopyHandle: copyHandle,
        onCheckin: (id) => {
          closeDrawers();
          openCheckinModal(id);
        },
        onFocusMap: (place) => {
          document.getElementById("live-map-section").scrollIntoView({ behavior: "smooth" });
          mapCtrl?.focusPlace(place);
        },
      });
    }
  }
}

function openDetail(placeId) {
  state.selectedPlaceId = placeId;
  document.getElementById("detailBackdrop").classList.remove("hidden");
  document.getElementById("detailDrawer").classList.remove("hidden");
  document.getElementById("savedDrawer").classList.add("hidden");
  renderAll();
}

function openSavedDrawer() {
  state.selectedPlaceId = null;
  const enriched = getEnrichedPlaces();
  const saved = enriched.filter((p) => state.savedIds.has(p.id));
  document.getElementById("detailBackdrop").classList.remove("hidden");
  document.getElementById("detailDrawer").classList.add("hidden");
  document.getElementById("savedDrawer").classList.remove("hidden");
  renderSavedDrawer(saved, {
    onClose: closeDrawers,
    onRemove: (id) => {
      toggleSave(id);
      openSavedDrawer();
    },
    onSelect: openDetail,
    onCopy: () => {
      const text = saved
        .map((p) => `• ${p.name} (${p.area}, ${p.state}) — IG: @${p.instagram?.handle || "incredibleindia"} — ${p.external_links.maps}`)
        .join("\n");
      navigator.clipboard?.writeText(`INDIA & GOA NOW Trip Plan:\n${text}`).then(
        () => showToast("Itinerary Copied", "Includes maps and Instagram handles!"),
        () => showToast("Copy Failed", "Select items manually from your plan.")
      );
    },
  });
}

function closeDrawers() {
  state.selectedPlaceId = null;
  document.getElementById("detailBackdrop").classList.add("hidden");
  document.getElementById("detailDrawer").classList.add("hidden");
  document.getElementById("savedDrawer").classList.add("hidden");
}

function openModal(id) {
  document.getElementById("modalBackdrop").classList.remove("hidden");
  document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function closeModals() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  document.querySelectorAll(".modal").forEach((m) => m.classList.add("hidden"));
}

function openCheckinModal(placeId = null) {
  if (placeId) document.getElementById("ciPlace").value = placeId;
  openModal("checkinModal");
}

function openIgModal() {
  openModal("igModal");
  refreshIgModal();
}

function refreshIgModal() {
  renderIgModal(
    state.igModalTab,
    document.getElementById("igModalSearch").value || "",
    state.stateTourism,
    state.places,
    {
      onCopyHandle: copyHandle,
      onSelectPlace: (pid) => {
        closeModals();
        openDetail(pid);
      },
    }
  );
}

function toggleSave(placeId) {
  if (state.savedIds.has(placeId)) {
    state.savedIds.delete(placeId);
  } else {
    state.savedIds.add(placeId);
    const p = state.places.find((x) => x.id === placeId);
    if (p) showToast("Saved to Trip Plan", `${p.name} added to your route.`);
  }
  saveSavedIds(state.savedIds);
  renderAll();
}

async function handleUpvote(id) {
  try {
    const res = await upvoteCheckin(id);
    const item = state.checkins.find((c) => c.id === id);
    if (item) item.upvotes = res.upvotes;
    renderAll();
  } catch (err) {
    showToast("Upvote Failed", err.message);
  }
}

function setStreamBadge(mode, text) {
  const dot = document.getElementById("streamDot");
  const label = document.getElementById("streamStatus");
  dot.classList.remove("is-live", "is-off");
  if (mode === "live") dot.classList.add("is-live");
  if (mode === "off") dot.classList.add("is-off");
  label.textContent = text;
}

function bindEvents() {
  document.getElementById("themeToggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dusk" ? "day" : "dusk";
    applyTheme(next, true);
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.category = btn.dataset.nav;
      syncFilterChipsUi();
      renderAll();
      document.getElementById("directory-section").scrollIntoView({ behavior: "smooth" });
    });
  });

  const searchInput = document.getElementById("searchInput");
  const searchClear = document.getElementById("searchClear");
  searchInput.addEventListener("input", () => {
    state.filters.search = searchInput.value;
    searchClear.classList.toggle("hidden", !searchInput.value);
    renderAll();
  });
  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.filters.search = "";
    searchClear.classList.add("hidden");
    renderAll();
  });

  document.querySelectorAll("[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.category;
      state.filters.category = state.filters.category === val ? "all" : val;
      renderAll();
    });
  });
  document.querySelectorAll("[data-region]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.region;
      state.filters.region = state.filters.region === val ? "all" : val;
      state.filters.stateName = "all";
      mapCtrl?.jumpToRegion(state.filters.region);
      renderAll();
    });
  });
  document.querySelectorAll("[data-filter-toggle='openOnly']").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.openOnly = !state.filters.openOnly;
      renderAll();
    });
  });

  document.getElementById("stateFilterSelect").addEventListener("change", (e) => {
    state.filters.stateName = e.target.value;
    if (e.target.value !== "all") {
      state.filters.region = "all";
      const match = state.places.find((p) => p.state === e.target.value);
      if (match) mapCtrl?.focusPlace(match);
    }
    renderAll();
  });

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    renderAll();
  });

  const resetAll = () => {
    state.filters = { search: "", category: "all", region: "all", stateName: "all", openOnly: false, sort: "smart" };
    searchInput.value = "";
    searchClear.classList.add("hidden");
    document.getElementById("sortSelect").value = "smart";
    mapCtrl?.jumpToRegion("all");
    renderAll();
  };
  document.getElementById("resetFiltersBtn").addEventListener("click", resetAll);
  document.getElementById("emptyResetBtn").addEventListener("click", resetAll);
  document.getElementById("seeAllOpenBtn").addEventListener("click", () => {
    state.filters.openOnly = true;
    renderAll();
    document.getElementById("directory-section").scrollIntoView({ behavior: "smooth" });
  });

  document.querySelectorAll("[data-zone]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.weatherZone = btn.dataset.zone;
      document.querySelectorAll("[data-zone]").forEach((b) => b.classList.toggle("is-active", b === btn));
      renderTelemetry(state.weather, state.weatherZone, new Date());
    });
  });
  document.getElementById("refreshWeatherBtn").addEventListener("click", async () => {
    try {
      state.weather = await fetchWeather(true);
      renderAll();
      showToast("Weather Updated", state.weather.source_label);
    } catch {
      showToast("Refresh Failed", "Showing cached India telemetry.");
    }
  });

  document.querySelectorAll("[data-map-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-map-jump]").forEach((b) => b.classList.toggle("is-active", b === btn));
      mapCtrl?.jumpToRegion(btn.dataset.mapJump);
    });
  });

  document.getElementById("locateMeBtn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("Location Unavailable", "Your browser does not support geolocation.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        state.filters.sort = "nearest";
        document.getElementById("sortSelect").value = "nearest";
        mapCtrl?.setUserLocation(state.userCoords.lat, state.userCoords.lng);
        renderAll();
        showToast("Location Active", "Sorted spots by distance from you.");
      },
      () => showToast("Location Denied", "Enable location permissions to calculate distances.")
    );
  });

  document.querySelectorAll("[data-pulse-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.pulseMode = btn.dataset.pulseMode;
      document.querySelectorAll("[data-pulse-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
      renderAll();
    });
  });

  document.getElementById("igHubSearch").addEventListener("input", () => {
    renderInstagramHub(state.stateTourism, document.getElementById("igHubSearch").value || "", {
      onCopyHandle: copyHandle,
      onFilterState: (stName) => {
        state.filters.stateName = stName;
        state.filters.region = "all";
        state.filters.category = "all";
        renderAll();
        document.getElementById("directory-section").scrollIntoView({ behavior: "smooth" });
      },
    });
  });

  document.getElementById("openIgHubBtn").addEventListener("click", openIgModal);
  document.getElementById("igModalSearch").addEventListener("input", refreshIgModal);
  document.querySelectorAll("[data-ig-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.igModalTab = btn.dataset.igTab;
      document.querySelectorAll("[data-ig-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
      refreshIgModal();
    });
  });

  document.getElementById("detailBackdrop").addEventListener("click", closeDrawers);
  document.getElementById("openSavedBtn").addEventListener("click", openSavedDrawer);
  document.getElementById("mobileSavedBtn").addEventListener("click", openSavedDrawer);
  document.getElementById("openCheckinBtn").addEventListener("click", () => openCheckinModal());
  document.getElementById("pulseDropBtn").addEventListener("click", () => openCheckinModal());
  document.getElementById("mobileCheckinBtn").addEventListener("click", () => openCheckinModal());
  document.getElementById("openPostEventBtn").addEventListener("click", () => {
    const startDefault = new Date(Date.now() + 2 * 3600 * 1000);
    const localIso = new Date(startDefault.getTime() - startDefault.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    document.getElementById("evStart").value = localIso;
    openModal("eventModal");
  });
  document.getElementById("openDiscoverBtn").addEventListener("click", () => openModal("discoverModal"));
  document.getElementById("emptyDiscoverBtn").addEventListener("click", () => openModal("discoverModal"));

  document.querySelectorAll("[data-close-modal]").forEach((btn) => btn.addEventListener("click", closeModals));
  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModals();
  });

  document.querySelectorAll(".crowd-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedCrowd = btn.dataset.crowd;
      document.querySelectorAll(".crowd-opt").forEach((b) => b.classList.toggle("is-selected", b === btn));
    });
  });
  document.getElementById("ciWait").addEventListener("input", (e) => {
    document.getElementById("waitLabel").textContent = `${e.target.value} min`;
  });

  document.getElementById("checkinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      place_id: document.getElementById("ciPlace").value,
      crowd_level: state.selectedCrowd,
      wait_mins: Number(document.getElementById("ciWait").value),
      tag: document.getElementById("ciTag").value,
      vibe_note: document.getElementById("ciNote").value.trim(),
      author: document.getElementById("ciAuthor").value.trim() || "India Explorer",
    };
    try {
      await submitCheckin(payload);
      document.getElementById("ciNote").value = "";
      closeModals();
      showToast("Broadcast Sent", "Your live report is now streaming to everyone.");
    } catch (err) {
      showToast("Error", err.message);
    }
  });

  document.getElementById("eventForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const startVal = document.getElementById("evStart").value;
    const payload = {
      title: document.getElementById("evTitle").value.trim(),
      venue_name: document.getElementById("evVenue").value.trim(),
      area: document.getElementById("evArea").value.trim(),
      region: document.getElementById("evRegion").value,
      genre: document.getElementById("evGenre").value.trim(),
      start_iso: startVal ? `${startVal}:00+05:30` : "",
      price_label: document.getElementById("evPrice").value.trim(),
      lineup: document.getElementById("evLineup").value.trim(),
    };
    try {
      await submitEvent(payload);
      document.getElementById("eventForm").reset();
      closeModals();
      showToast("Event Published", "Event added live to Parties & Lineups.");
      document.getElementById("parties-section").scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      showToast("Error", err.message);
    }
  });

  document.getElementById("discoverForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    document.getElementById("discoverStatus").textContent = "Querying OpenStreetMap Overpass API live…";
    try {
      const data = await discoverLiveOsm({
        category: document.getElementById("discCategory").value,
        region: document.getElementById("discRegion").value,
        q: document.getElementById("discQuery").value.trim(),
      });
      renderOsmResults(data, {
        onPin: (item) => {
          if (!state.osmPinned.some((x) => x.id === item.id)) {
            state.osmPinned.push(item);
          }
          document.getElementById("osmLayerLegend").style.display = "inline-flex";
          closeModals();
          renderAll();
          document.getElementById("live-map-section").scrollIntoView({ behavior: "smooth" });
          mapCtrl?.focusPlace(item);
          showToast("Pinned Live OSM Spot", `${item.name} added to the map.`);
        },
      });
    } catch (err) {
      document.getElementById("discoverStatus").textContent = err.message;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModals();
      closeDrawers();
    }
  });
}

async function boot() {
  applyTheme(getInitialTheme(), false);

  mapCtrl = new GoaMapController({
    mapId: "goaMap",
    fallbackId: "svgMapFallback",
    noteId: "mapEngineNote",
    onSelectPlace: openDetail,
  });

  updateClockAndHero();
  setInterval(() => updateClockAndHero(), 1000);
  setInterval(() => renderAll(), 60000);

  bindEvents();

  try {
    const data = await fetchState(true);
    state.places = data.places || [];
    state.events = data.events || [];
    state.checkins = data.checkins || [];
    state.crowdSummary = data.crowd_summary || {};
    state.advisories = data.advisories || [];
    state.stateTourism = data.state_tourism || [];
    state.weather = data.weather || null;
    state.listeners = data.listeners || 1;

    populateSelectors();
    renderAdvisories(state.advisories);
    renderAll();
  } catch (err) {
    setStreamBadge("off", "Server offline");
    showToast("Could not load feed", err.message);
  }

  stopStream = connectLiveStream({
    onConnected: (msg) => {
      state.listeners = msg.listeners || 1;
      setStreamBadge("live", msg.mode === "static-live" ? "Live Web" : "Live SSE");
      renderAll();
    },
    onHeartbeat: (msg) => {
      state.listeners = msg.listeners || 1;
      renderPulseFeed(state.checkins, state.pulseMode, state.listeners, new Date(), {
        onSelectPlace: openDetail,
        onUpvote: handleUpvote,
      });
    },
    onCheckin: (msg) => {
      if (!msg?.checkin) return;
      state.checkins.unshift(msg.checkin);
      if (state.checkins.length > 60) state.checkins.length = 60;
      if (msg.crowd_summary) {
        state.crowdSummary[msg.checkin.place_id] = msg.crowd_summary;
      }
      if (!msg.checkin.is_demo || state.pulseMode === "all") {
        const tag = msg.checkin.is_demo ? " · Sim" : " · New";
        showToast(`${msg.checkin.place_name}${tag}`, `${msg.checkin.crowd_level.toUpperCase()} — ${msg.checkin.vibe_note.slice(0, 72)}`);
      }
      renderAll();
    },
    onUpvote: (msg) => {
      const target = state.checkins.find((c) => c.id === msg.id);
      if (target) {
        target.upvotes = msg.upvotes;
        renderPulseFeed(state.checkins, state.pulseMode, state.listeners, new Date(), {
          onSelectPlace: openDetail,
          onUpvote: handleUpvote,
        });
      }
    },
    onEvent: (msg) => {
      if (!msg?.event) return;
      if (!state.events.some((e) => e.id === msg.event.id)) {
        state.events.push(msg.event);
      }
      showToast("New Event Dropped!", `${msg.event.title} at ${msg.event.venue_name}`);
      renderAll();
    },
    onWeather: (wx) => {
      state.weather = wx;
      renderAll();
    },
    onDisconnect: () => {
      setStreamBadge("off", "Reconnecting…");
    },
  });

  window.addEventListener("beforeunload", () => stopStream?.());
}

boot();

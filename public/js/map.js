// Interactive Goa Map (Leaflet + CartoDB tiles with graceful SVG coastline fallback)

const REGION_VIEWS = {
  all: { center: [22.4, 79.4], zoom: 5 },
  goa: { center: [15.37, 73.91], zoom: 10 },
  north: { center: [29.4, 76.8], zoom: 6 },
  west: { center: [20.8, 72.5], zoom: 6 },
  south: { center: [13.0, 77.5], zoom: 6 },
  east: { center: [22.8, 86.2], zoom: 6 },
  northeast: { center: [25.6, 92.2], zoom: 7 },
  central: { center: [22.0, 80.5], zoom: 6 },
  islands: { center: [11.6, 82.8], zoom: 5 },
};

const CAT_COLORS = {
  party: "#ff6b4a",
  cafe: "#f4b942",
  place: "#2cc5b4",
  osm: "#7aa2ff",
};

// Simplified India geographic outline [lat, lng] for offline SVG fallback
const INDIA_OUTLINE = [
  [35.5, 76.2], [34.5, 78.9], [32.8, 79.0], [31.2, 78.6], [29.6, 80.2],
  [28.5, 81.2], [27.4, 84.5], [27.3, 88.2], [28.0, 89.2], [27.8, 92.2],
  [28.3, 95.8], [27.2, 97.1], [25.5, 95.1], [23.6, 93.3], [22.0, 92.8],
  [23.5, 91.2], [25.1, 89.8], [22.2, 88.9], [21.5, 86.9], [19.8, 85.8],
  [17.7, 83.3], [15.8, 80.9], [13.1, 80.3], [10.3, 79.8], [8.1, 77.5],
  [9.9, 76.2], [12.9, 74.8], [15.4, 73.8], [18.9, 72.8], [21.1, 72.7],
  [20.7, 70.9], [22.4, 69.0], [23.7, 68.5], [24.6, 70.9], [27.0, 69.8],
  [30.2, 73.9], [32.6, 74.6], [34.5, 74.2], [35.5, 76.2],
];

export class GoaMapController {
  constructor({ mapId, fallbackId, noteId, onSelectPlace }) {
    this.mapEl = document.getElementById(mapId);
    this.fallbackEl = document.getElementById(fallbackId);
    this.noteEl = document.getElementById(noteId);
    this.onSelectPlace = onSelectPlace;

    this.map = null;
    this.tileLayer = null;
    this.markerLayer = null;
    this.userLayer = null;
    this.useFallback = false;
    this.lastPlaces = [];
    this.lastOsm = [];
    this.theme = "dusk";
    this.userCoords = null;
    this.tileErrors = 0;

    this.init();
  }

  init() {
    if (typeof window.L === "undefined") {
      this.activateFallback("Offline Vector Map");
      return;
    }

    try {
      this.map = window.L.map(this.mapEl, {
        center: REGION_VIEWS.all.center,
        zoom: REGION_VIEWS.all.zoom,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      this.markerLayer = window.L.layerGroup().addTo(this.map);
      this.userLayer = window.L.layerGroup().addTo(this.map);
      this.applyTiles(this.theme);
      this.noteEl.textContent = "Live Leaflet Map";
    } catch {
      this.activateFallback("Vector Coastline Map");
    }
  }

  activateFallback(label) {
    this.useFallback = true;
    this.mapEl.classList.add("hidden");
    this.fallbackEl.classList.remove("hidden");
    this.noteEl.textContent = label;
    this.renderSvgFallback();
  }

  applyTiles(theme) {
    this.theme = theme;
    if (this.useFallback || !this.map) {
      this.renderSvgFallback();
      return;
    }
    if (this.tileLayer) {
      this.map.removeLayer(this.tileLayer);
    }
    const url = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    this.tileErrors = 0;
    this.tileLayer = window.L.tileLayer(url, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
      className: theme === "dusk" ? "goa-tiles-dusk" : "goa-tiles-day",
    });
    this.tileLayer.on("tileerror", () => {
      this.tileErrors += 1;
      if (this.tileErrors >= 6 && !this.useFallback) {
        this.activateFallback("Vector Map (offline tiles)");
      }
    });
    this.tileLayer.addTo(this.map);
  }

  setUserLocation(lat, lng) {
    this.userCoords = { lat, lng };
    if (!this.useFallback && this.map) {
      this.userLayer.clearLayers();
      window.L.circleMarker([lat, lng], {
        radius: 8,
        color: "#fff",
        weight: 2,
        fillColor: "#38bdf8",
        fillOpacity: 1,
      })
        .bindTooltip("You are here", { direction: "top" })
        .addTo(this.userLayer);
      this.map.setView([lat, lng], 12, { animate: true });
    } else {
      this.renderSvgFallback();
    }
  }

  jumpToRegion(region) {
    const view = REGION_VIEWS[region] || REGION_VIEWS.all;
    if (!this.useFallback && this.map) {
      this.map.setView(view.center, view.zoom, { animate: true });
    }
  }

  focusPlace(place) {
    if (!this.useFallback && this.map) {
      this.map.setView([place.lat, place.lng], 13, { animate: true });
    }
  }

  updateMarkers(placesWithStatus, osmItems = []) {
    this.lastPlaces = placesWithStatus;
    this.lastOsm = osmItems;

    if (this.useFallback || !this.map) {
      this.renderSvgFallback();
      return;
    }

    this.markerLayer.clearLayers();

    for (const item of placesWithStatus) {
      const color = CAT_COLORS[item.category] || "#2cc5b4";
      const isOpen = item.status.open;
      const pulseHtml = isOpen
        ? `<span class="goa-pin-pulse" style="background:${color}"></span>`
        : "";
      const icon = window.L.divIcon({
        className: "",
        html: `<div class="goa-pin-wrap">${pulseHtml}<span class="goa-pin ${isOpen ? "" : "is-closed"}" style="background:${color}"></span></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = window.L.marker([item.lat, item.lng], { icon });
      const popupDiv = document.createElement("div");
      popupDiv.className = "map-popup";
      popupDiv.innerHTML = `
        <h4>${escapeHtml(item.name)}</h4>
        <p>${escapeHtml(item.area)}, ${escapeHtml(item.state || "India")} · ${escapeHtml(item.status.label)}<br/>Crowd: ${escapeHtml(item.crowd.crowd_level)} (${item.crowd.score}%) · @${escapeHtml(item.instagram?.handle || "incredibleindia")}</p>
      `;
      const btn = document.createElement("button");
      btn.className = "map-popup-btn";
      btn.textContent = "Inspect live vibe";
      btn.addEventListener("click", () => this.onSelectPlace?.(item.id));
      popupDiv.appendChild(btn);

      marker.bindPopup(popupDiv);
      marker.bindTooltip(`${item.name} · ${item.status.label}`, { direction: "top", offset: [0, -10] });
      marker.addTo(this.markerLayer);
    }

    for (const osm of osmItems) {
      const icon = window.L.divIcon({
        className: "",
        html: `<div class="goa-pin-wrap"><span class="goa-pin" style="background:${CAT_COLORS.osm}"></span></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      window.L.marker([osm.lat, osm.lng], { icon })
        .bindPopup(
          `<div class="map-popup"><h4>${escapeHtml(osm.name)}</h4><p>OSM Live · ${escapeHtml(osm.area)}<br/>${escapeHtml(osm.opening_hours || "")}</p><a class="map-popup-btn" target="_blank" rel="noopener" href="${escapeHtml(osm.maps_url)}">Open Maps</a></div>`
        )
        .addTo(this.markerLayer);
    }
  }

  renderSvgFallback() {
    if (!this.fallbackEl) return;
    const minLat = 6.5, maxLat = 36.2, minLng = 67.5, maxLng = 98.0;
    const W = 720, H = 520;
    const proj = (lat, lng) => {
      const x = ((lng - minLng) / (maxLng - minLng)) * W;
      const y = (1 - (lat - minLat) / (maxLat - minLat)) * H;
      return [x, y];
    };
    const pathD =
      INDIA_OUTLINE.map(([lat, lng], idx) => {
        const [x, y] = proj(lat, lng);
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ") + " Z";

    const labels = [
      ["LADAKH", 34.4, 77.2],
      ["DELHI", 28.9, 76.2],
      ["GOA", 15.3, 71.8],
      ["NORTHEAST", 26.2, 92.2],
      ["ARABIAN SEA", 14.0, 69.5],
      ["BAY OF BENGAL", 14.5, 85.8],
    ];

    const pinsSvg = this.lastPlaces
      .map((item) => {
        const [x, y] = proj(item.lat, item.lng);
        const col = CAT_COLORS[item.category] || "#2cc5b4";
        const op = item.status.open ? 1 : 0.45;
        return `
          <g class="svg-pin" data-place-id="${escapeHtml(item.id)}" style="cursor:pointer" opacity="${op}">
            ${item.status.open ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="${col}" opacity="0.22"/>` : ""}
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${col}" stroke="#ffffff" stroke-width="1.6"/>
            <title>${escapeHtml(item.name)} — ${escapeHtml(item.status.label)}</title>
          </g>
        `;
      })
      .join("");

    const osmSvg = this.lastOsm
      .map((osm) => {
        const [x, y] = proj(osm.lat, osm.lng);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${CAT_COLORS.osm}" stroke="#fff" stroke-width="1.4"><title>${escapeHtml(osm.name)} (OSM)</title></circle>`;
      })
      .join("");

    const userSvg = this.userCoords
      ? (() => {
          const [x, y] = proj(this.userCoords.lat, this.userCoords.lng);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#38bdf8" stroke="#fff" stroke-width="2"><title>You are here</title></circle>`;
        })()
      : "";

    this.fallbackEl.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="seaGlow" cx="30%" cy="45%" r="65%">
            <stop offset="0%" stop-color="rgba(44,197,180,0.18)"/>
            <stop offset="100%" stop-color="rgba(44,197,180,0)"/>
          </radialGradient>
        </defs>
        <rect width="${W}" height="${H}" fill="url(#seaGlow)" />
        <path d="${pathD}" fill="var(--map-land)" stroke="var(--map-stroke)" stroke-width="2.2" />
        ${labels
          .map(([t, lat, lng]) => {
            const [x, y] = proj(lat, lng);
            return `<text x="${x}" y="${y}" fill="var(--text-soft)" font-size="11" font-family="var(--font-mono)" letter-spacing="2" opacity="0.72">${t}</text>`;
          })
          .join("")}
        ${pinsSvg}
        ${osmSvg}
        ${userSvg}
      </svg>
    `;

    this.fallbackEl.querySelectorAll("[data-place-id]").forEach((el) => {
      el.addEventListener("click", () => this.onSelectPlace?.(el.dataset.placeId));
    });
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

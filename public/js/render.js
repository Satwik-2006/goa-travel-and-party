// Pure view renderers for INDIA & GOA NOW (all untrusted strings HTML-escaped)

import { evaluateEventStatus, formatEventDate, getSunCountdown, timeAgo } from "./time.js";

export function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function resolveAsset(src) {
  if (!src) return "./assets/hero-goa-sunset.jpg";
  return src.startsWith("/assets/") ? `.${src}` : src;
}

const CROWD_COLOR = {
  quiet: "#2cc5b4",
  chill: "#36d399",
  buzzing: "#f4b942",
  packed: "#ff6b4a",
};

const CAT_LABELS = {
  party: "Party",
  cafe: "Cafe",
  place: "Place",
};

const IG_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/></svg>`;

export function renderTelemetry(weather, zoneKey, nowDate) {
  const pill = document.getElementById("weatherSourcePill");
  if (!weather?.zones) return;
  const zone = weather.zones[zoneKey] || weather.zones.goa || Object.values(weather.zones)[0];
  if (!zone) return;

  pill.textContent = weather.fallback ? "Seasonal Baseline · Offline" : "Open-Meteo Live";
  pill.classList.toggle("is-fallback", Boolean(weather.fallback));

  document.getElementById("wxTemp").textContent = `${zone.temp_c}°C`;
  document.getElementById("wxCondition").textContent = `${zone.condition} · Feels ${zone.feels_like_c}°`;

  const waveLabel = document.getElementById("wxWaveLabel");
  const waveVal = document.getElementById("wxWave");
  const seaMeta = document.getElementById("wxSeaMeta");
  const ratingLabel = document.getElementById("wxRatingLabel");

  if (zone.coastal) {
    waveLabel.textContent = "Sea & Swell";
    waveVal.textContent = `${zone.wave_height_m.toFixed(2)} m`;
    seaMeta.textContent = `Sea ${zone.sea_temp_c}°C · ${zone.wave_period_s}s period`;
    ratingLabel.textContent = "Beach Rating";
  } else {
    waveLabel.textContent = "Cloud Cover";
    waveVal.textContent = `${zone.cloud_pct ?? 12}%`;
    seaMeta.textContent = `Inland · ${zone.label}`;
    ratingLabel.textContent = "Outdoor Rating";
  }

  document.getElementById("wxWind").textContent = `${zone.wind_kmh} km/h`;
  document.getElementById("wxHumidity").textContent = `Gust ${zone.wind_gust_kmh} · ${zone.humidity_pct}% RH`;

  const sun = getSunCountdown(zone, nowDate);
  document.getElementById("wxSunLabel").textContent = sun.label;
  document.getElementById("wxSunTime").textContent = sun.time;
  document.getElementById("wxSunCountdown").textContent = sun.countdown;

  document.getElementById("wxSwim").textContent = zone.swim_rating;
  document.getElementById("wxUv").textContent = `Peak UV ${zone.uv_index} · Rain ${zone.precip_prob_max}%`;
}

export function renderAdvisories(advisories = []) {
  const el = document.getElementById("advisoriesStrip");
  el.innerHTML = advisories
    .map(
      (a) => `
      <div class="advisory-pill sev-${esc(a.severity)}">
        <span class="advisory-tag">${esc(a.tag)}</span>
        <div class="advisory-title">${esc(a.title)}</div>
        <p class="advisory-body">${esc(a.body)}</p>
      </div>
    `
    )
    .join("");
}

export function renderRadarRail(openPlaces, onSelect) {
  const el = document.getElementById("radarRail");
  if (!openPlaces.length) {
    el.innerHTML = `<div class="radar-card"><strong>Quiet hour across curated spots.</strong><span class="radar-meta">Check upcoming sunrise spots or tonight’s lineups below.</span></div>`;
    return;
  }

  el.innerHTML = openPlaces
    .slice(0, 10)
    .map(
      (p) => `
      <article class="radar-card" data-open-detail="${esc(p.id)}">
        <div class="radar-top">
          <span class="cat-pill cat-${esc(p.category)}">${esc(CAT_LABELS[p.category] || p.category)}</span>
          <span class="status-pill status-${esc(p.status.state)}">${esc(p.status.label)}</span>
        </div>
        <h3 class="radar-name">${esc(p.name)}</h3>
        <div class="radar-meta">${esc(p.area)}, ${esc(p.state || "Goa")}</div>
        <div class="radar-foot">
          <span class="crowd-pill crowd-${esc(p.crowd.crowd_level)}">${esc(p.crowd.crowd_level)} · ${p.crowd.score}%</span>
          <span class="mono">@${esc(p.instagram?.handle || "incredibleindia")}</span>
        </div>
      </article>
    `
    )
    .join("");

  el.querySelectorAll("[data-open-detail]").forEach((card) => {
    card.addEventListener("click", () => onSelect(card.dataset.openDetail));
  });
}

export function renderPulseFeed(checkins, pulseMode, listeners, nowDate, { onSelectPlace, onUpvote }) {
  const listEl = document.getElementById("pulseList");
  const metaEl = document.getElementById("pulseMeta");
  metaEl.textContent = `${listeners} live viewer${listeners === 1 ? "" : "s"} · SSE ${pulseMode === "real" ? "verified drops only" : "all pulse reports"}`;

  const realCount = checkins.filter((c) => !c.is_demo).length;
  const realBtn = document.querySelector("[data-pulse-mode='real']");
  if (realBtn) {
    realBtn.textContent = realCount > 0 ? `Real only (${realCount})` : "Real only";
  }

  const visible = pulseMode === "real" ? checkins.filter((c) => !c.is_demo) : checkins;
  if (!visible.length) {
    listEl.innerHTML = `<div class="empty-state" style="padding:1.6rem 1rem;"><p style="margin:0;color:var(--text-muted);font-size:0.84rem;">No user-submitted reports yet.<br/>Be the first to drop a live vibe check!</p></div>`;
    return;
  }

  listEl.innerHTML = visible
    .slice(0, 28)
    .map(
      (c) => `
      <div class="pulse-item">
        <div class="pulse-item-head">
          <button class="pulse-place" data-pulse-place="${esc(c.place_id)}">${esc(c.place_name)}</button>
          <span class="pulse-time mono">${esc(timeAgo(c.created_at, nowDate))}</span>
        </div>
        <p class="pulse-note">${esc(c.vibe_note)}</p>
        <div class="pulse-item-foot">
          <div class="pulse-tags">
            <span class="crowd-pill crowd-${esc(c.crowd_level)}">${esc(c.crowd_level)}</span>
            ${c.state ? `<span class="tag-mini">${esc(c.state)}</span>` : ""}
            ${c.is_demo ? `<span class="demo-chip">Live Sim</span>` : `<span class="real-chip">Verified Drop</span>`}
          </div>
          <button class="upvote-btn" data-upvote-id="${c.id}" title="Mark helpful">
            ▲ <span>${c.upvotes || 0}</span>
          </button>
        </div>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-pulse-place]").forEach((btn) => {
    btn.addEventListener("click", () => onSelectPlace(btn.dataset.pulsePlace));
  });
  listEl.querySelectorAll("[data-upvote-id]").forEach((btn) => {
    btn.addEventListener("click", () => onUpvote(Number(btn.dataset.upvoteId)));
  });
}

export function renderEvents(events, nowDate, { onSelectPlace }) {
  const el = document.getElementById("eventsGrid");
  const sorted = [...events]
    .map((evt) => ({ ...evt, live: evaluateEventStatus(evt, nowDate) }))
    .filter((evt) => evt.live.status !== "ended")
    .sort((a, b) => new Date(a.start_iso) - new Date(b.start_iso));

  if (!sorted.length) {
    el.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><p>No upcoming events listed yet. Drop one live!</p></div>`;
    return;
  }

  el.innerHTML = sorted
    .map(
      (evt) => `
      <article class="event-card">
        <div class="event-top">
          <span class="event-badge ${evt.live.status === "live" ? "is-live" : evt.live.status === "tonight" ? "is-tonight" : ""}">
            ${esc(evt.live.badge)}
          </span>
          <span class="mono" style="font-size:0.73rem;color:var(--text-soft)">${esc(evt.live.countdown)}</span>
        </div>
        <h3 class="event-title">${esc(evt.title)}</h3>
        <div class="event-venue">${esc(evt.venue_name)} · ${esc(evt.area)}</div>
        <p class="event-lineup">${esc(evt.genre)} — ${esc(evt.lineup)}</p>
        <div class="mono" style="font-size:0.72rem;color:var(--text-soft)">${esc(formatEventDate(evt.start_iso))}</div>
        <div class="event-foot">
          <span class="event-price">${esc(evt.price_label)}</span>
          <div style="display:flex;gap:0.4rem;">
            ${evt.place_id ? `<button class="btn btn-ghost btn-sm" data-event-place="${esc(evt.place_id)}">Venue</button>` : ""}
            ${evt.ticket_url ? `<a class="btn btn-primary btn-sm" href="${esc(evt.ticket_url)}" target="_blank" rel="noopener">Info</a>` : ""}
          </div>
        </div>
      </article>
    `
    )
    .join("");

  el.querySelectorAll("[data-event-place]").forEach((btn) => {
    btn.addEventListener("click", () => onSelectPlace(btn.dataset.eventPlace));
  });
}

export function renderCards(places, savedIds, { onSelect, onToggleSave, onCheckin }) {
  const grid = document.getElementById("cardsGrid");
  const empty = document.getElementById("emptyState");
  document.getElementById("resultCount").textContent = `${places.length} spot${places.length === 1 ? "" : "s"}`;

  if (!places.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  grid.innerHTML = places
    .map((p) => {
      const saved = savedIds.has(p.id);
      const col = CROWD_COLOR[p.crowd.crowd_level] || "#2cc5b4";
      const distBadge = p.distanceKm != null ? `${p.distanceKm.toFixed(1)} km` : p.price_tier;
      const ig = p.instagram || { handle: "incredibleindia", url: "https://www.instagram.com/incredibleindia/", kind: "official_board" };
      return `
      <article class="spot-card">
        <div class="spot-media" data-open-detail="${esc(p.id)}">
          <img src="${esc(resolveAsset(p.image))}" alt="${esc(p.name)}" loading="lazy" />
          <div class="spot-media-scrim"></div>
          <div class="spot-media-top">
            <span class="cat-pill cat-${esc(p.category)}">${esc(CAT_LABELS[p.category] || p.category)} · ${esc(p.state || p.region)}</span>
            <button class="save-icon-btn ${saved ? "is-saved" : ""}" data-save-id="${esc(p.id)}" aria-label="${saved ? "Remove from saved" : "Save spot"}">
              ${saved ? "★" : "☆"}
            </button>
          </div>
          <div class="spot-media-bottom">
            <span class="status-pill status-${esc(p.status.state)}">${esc(p.status.label)}</span>
            <span class="mono">${esc(distBadge)}</span>
          </div>
        </div>
        <div class="spot-body">
          <div class="spot-title-row">
            <div>
              <h3 class="spot-title" data-open-detail="${esc(p.id)}">${esc(p.name)}</h3>
              <div class="spot-area">${esc(p.area)} · ${esc(p.subcategory)}</div>
            </div>
            <span class="spot-rating">★ ${p.rating.toFixed(1)}</span>
          </div>
          <p class="spot-desc">${esc(p.vibe_summary)}</p>
          <div class="spot-ig-row">
            <a class="ig-pill" href="${esc(ig.url)}" target="_blank" rel="noopener" data-stop-prop title="${ig.kind === "official_venue" ? "Official venue Instagram" : "Official State Tourism Instagram"}">
              ${IG_ICON} @${esc(ig.handle)}
            </a>
            <span class="state-badge">${ig.kind === "official_venue" ? "Venue IG" : "Tourism IG"}</span>
          </div>
          <div class="crowd-meter">
            <div class="crowd-meter-head">
              <span style="font-weight:700;text-transform:capitalize;color:${col}">${esc(p.crowd.crowd_level)} · ${p.crowd.score}%</span>
              <span class="mono" style="color:var(--text-soft)">${p.crowd.wait_mins > 0 ? `~${p.crowd.wait_mins}m wait` : "Walk-in"}</span>
            </div>
            <div class="crowd-bar"><span style="width:${p.crowd.score}%;background:${col}"></span></div>
          </div>
          <div class="spot-tags">
            ${(p.tags || []).slice(0, 3).map((t) => `<span class="tag-mini">${esc(t)}</span>`).join("")}
          </div>
          <div class="spot-actions">
            <button class="btn btn-ghost btn-sm" data-open-detail="${esc(p.id)}">Details &amp; IG</button>
            <button class="btn btn-primary btn-sm" data-checkin-id="${esc(p.id)}">Drop Vibe</button>
          </div>
        </div>
      </article>
    `;
    })
    .join("");

  grid.querySelectorAll("[data-open-detail]").forEach((el) => {
    el.addEventListener("click", () => onSelect(el.dataset.openDetail));
  });
  grid.querySelectorAll("[data-save-id]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onToggleSave(btn.dataset.saveId);
    });
  });
  grid.querySelectorAll("[data-stop-prop]").forEach((a) => {
    a.addEventListener("click", (e) => e.stopPropagation());
  });
  grid.querySelectorAll("[data-checkin-id]").forEach((btn) => {
    btn.addEventListener("click", () => onCheckin(btn.dataset.checkinId));
  });
}

export function renderInstagramHub(stateTourism, query = "", { onCopyHandle, onFilterState }) {
  const el = document.getElementById("igHubGrid");
  if (!el) return;
  const q = query.trim().toLowerCase();
  const list = stateTourism.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || s.handle.toLowerCase().includes(q) || s.tag.toLowerCase().includes(q)
  );

  if (!list.length) {
    el.innerHTML = `<div class="empty-state" style="grid-column:1/-1;padding:1.5rem;"><p style="margin:0;">No matching state or handle.</p></div>`;
    return;
  }

  el.innerHTML = list
    .map(
      (s) => `
      <div class="ig-hub-card">
        <div class="ig-hub-top">
          <h3 class="ig-hub-name">${esc(s.name)}</h3>
          <span class="tag-mini">${esc(s.kind)}</span>
        </div>
        <div class="ig-hub-meta">${esc(s.verified_note)} · ${s.destination_count} spot${s.destination_count === 1 ? "" : "s"}</div>
        <div class="ig-hub-actions">
          <a class="ig-pill" href="${esc(s.handle_url)}" target="_blank" rel="noopener">${IG_ICON} @${esc(s.handle)}</a>
          <button class="btn btn-ghost btn-sm" style="padding:0.22rem 0.54rem;font-size:0.7rem;" data-copy-ig="@${esc(s.handle)}">Copy</button>
          <a class="tag-mini" href="${esc(s.hashtag_url)}" target="_blank" rel="noopener">#${esc(s.tag)} ↗</a>
          <button class="btn btn-ghost btn-sm" style="padding:0.22rem 0.54rem;font-size:0.7rem;" data-hub-state="${esc(s.name)}">View spots</button>
        </div>
      </div>
    `
    )
    .join("");

  el.querySelectorAll("[data-copy-ig]").forEach((btn) => {
    btn.addEventListener("click", () => onCopyHandle(btn.dataset.copyIg));
  });
  el.querySelectorAll("[data-hub-state]").forEach((btn) => {
    btn.addEventListener("click", () => onFilterState(btn.dataset.hubState));
  });
}

export function renderIgModal(tab, query, stateTourism, places, { onCopyHandle, onSelectPlace }) {
  const el = document.getElementById("igModalResults");
  const q = query.trim().toLowerCase();

  if (tab === "boards") {
    const list = stateTourism.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.handle.toLowerCase().includes(q) || s.tag.toLowerCase().includes(q)
    );
    el.innerHTML = list
      .map(
        (s) => `
        <div class="ig-hub-card">
          <div class="ig-hub-top">
            <h4 class="ig-hub-name" style="font-size:0.86rem;">${esc(s.name)}</h4>
            <span class="tag-mini">${esc(s.kind)}</span>
          </div>
          <div class="ig-hub-actions">
            <a class="ig-pill" href="${esc(s.handle_url)}" target="_blank" rel="noopener">${IG_ICON} @${esc(s.handle)}</a>
            <button class="btn btn-ghost btn-sm" style="padding:0.2rem 0.5rem;font-size:0.69rem;" data-copy-ig="@${esc(s.handle)}">Copy</button>
          </div>
        </div>
      `
      )
      .join("");
  } else {
    const venueSpots = places.filter(
      (p) =>
        p.instagram?.kind === "official_venue" &&
        (!q || p.name.toLowerCase().includes(q) || p.state.toLowerCase().includes(q) || p.instagram.handle.toLowerCase().includes(q))
    );
    el.innerHTML = venueSpots
      .map(
        (p) => `
        <div class="ig-hub-card">
          <div class="ig-hub-top">
            <h4 class="ig-hub-name" style="font-size:0.86rem;cursor:pointer;" data-ig-place="${esc(p.id)}">${esc(p.name)}</h4>
            <span class="tag-mini">${esc(p.state)}</span>
          </div>
          <div class="ig-hub-meta">${esc(p.area)} · ${esc(p.subcategory)}</div>
          <div class="ig-hub-actions">
            <a class="ig-pill" href="${esc(p.instagram.url)}" target="_blank" rel="noopener">${IG_ICON} @${esc(p.instagram.handle)}</a>
            <button class="btn btn-ghost btn-sm" style="padding:0.2rem 0.5rem;font-size:0.69rem;" data-copy-ig="@${esc(p.instagram.handle)}">Copy</button>
          </div>
        </div>
      `
      )
      .join("");
    el.querySelectorAll("[data-ig-place]").forEach((h) => {
      h.addEventListener("click", () => onSelectPlace(h.dataset.igPlace));
    });
  }

  el.querySelectorAll("[data-copy-ig]").forEach((btn) => {
    btn.addEventListener("click", () => onCopyHandle(btn.dataset.copyIg));
  });
}

export function renderDetailDrawer(place, placeCheckins, saved, nowDate, { onClose, onToggleSave, onCheckin, onFocusMap, onCopyHandle }) {
  const drawer = document.getElementById("detailDrawer");
  const col = CROWD_COLOR[place.crowd.crowd_level] || "#2cc5b4";
  const ig = place.instagram || {
    handle: "incredibleindia",
    url: "https://www.instagram.com/incredibleindia/",
    kind: "official_board",
    hashtag: place.name.replace(/[^a-zA-Z0-9]/g, ""),
    hashtag_url: "https://www.instagram.com/incredibleindia/",
    board_handle: "incredibleindia",
    board_url: "https://www.instagram.com/incredibleindia/",
  };

  drawer.innerHTML = `
    <div class="drawer-hero">
      <img src="${esc(resolveAsset(place.image))}" alt="${esc(place.name)}" />
      <button class="drawer-close" id="closeDetailBtn" aria-label="Close">✕</button>
    </div>
    <div class="drawer-body">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
        <span class="cat-pill cat-${esc(place.category)}">${esc(CAT_LABELS[place.category])} · ${esc(place.subcategory)}</span>
        <span class="status-pill status-${esc(place.status.state)}">${esc(place.status.label)}</span>
      </div>
      <div>
        <h2 style="margin:0;font-family:var(--font-display);font-size:1.75rem;line-height:1.15;">${esc(place.name)}</h2>
        <div style="color:var(--text-soft);font-size:0.86rem;margin-top:0.2rem;">${esc(place.area)}, ${esc(place.state || "Goa")} · ★ ${place.rating.toFixed(1)} · ${esc(place.price_tier)}</div>
      </div>
      <p style="margin:0;font-size:0.9rem;color:var(--text-muted);">${esc(place.vibe_summary)}</p>

      <!-- Dedicated Instagram Integration Panel -->
      <div class="ig-panel">
        <div class="ig-panel-head">
          <span class="ig-panel-title">${IG_ICON} Instagram Connect</span>
          <span class="tag-mini">${ig.kind === "official_venue" ? "Official Venue Handle" : "Official Tourism Board"}</span>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
          <strong class="mono" style="font-size:0.96rem;">@${esc(ig.handle)}</strong>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
            <a class="btn btn-primary btn-sm ig-gradient-btn" href="${esc(ig.url)}" target="_blank" rel="noopener">Open IG ↗</a>
            <button class="btn btn-ghost btn-sm" id="copyIgDetailBtn">Copy</button>
          </div>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <a class="ig-pill" href="${esc(ig.hashtag_url)}" target="_blank" rel="noopener">#${esc(ig.hashtag)} Reels &amp; Stories ↗</a>
          ${
            ig.board_handle && ig.board_handle !== ig.handle
              ? `<a class="tag-mini" href="${esc(ig.board_url)}" target="_blank" rel="noopener">Tourism: @${esc(ig.board_handle)} ↗</a>`
              : ""
          }
        </div>
      </div>

      <div class="crowd-meter" style="padding:0.85rem;">
        <div class="crowd-meter-head">
          <span style="font-weight:800;text-transform:capitalize;color:${col}">Live Pulse: ${esc(place.crowd.crowd_level)} (${place.crowd.score}%)</span>
          <span class="mono" style="color:var(--text-soft)">${place.crowd.wait_mins > 0 ? `~${place.crowd.wait_mins}m wait` : "No wait"}</span>
        </div>
        <div class="crowd-bar" style="height:7px;"><span style="width:${place.crowd.score}%;background:${col}"></span></div>
        <span style="font-size:0.72rem;color:var(--text-soft);">${place.crowd.report_count ? `${place.crowd.report_count} pulse report(s) tracked` : "Seasonal Dec baseline until first report"}</span>
      </div>

      <div class="meta-grid">
        <div class="meta-box"><span>Best Window</span><strong>${esc(place.best_window)}</strong></div>
        <div class="meta-box"><span>Schedule</span><strong>${esc(place.hours.schedule_note)}</strong></div>
        ${place.wifi ? `<div class="meta-box"><span>Wi-Fi</span><strong>${esc(place.wifi)}</strong></div>` : ""}
        ${place.dress_code ? `<div class="meta-box"><span>Dress Code</span><strong>${esc(place.dress_code)}</strong></div>` : ""}
        ${place.entry_note ? `<div class="meta-box" style="grid-column:span 2;"><span>Entry / Cover</span><strong>${esc(place.entry_note)}</strong></div>` : ""}
      </div>

      <div class="detail-tip">
        <strong>Insider Tip</strong>
        ${esc(place.insider_tip)}
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <button class="btn btn-primary btn-sm" id="drawerCheckinBtn">Drop Live Vibe Here</button>
        <button class="btn btn-ghost btn-sm" id="drawerSaveBtn">${saved ? "★ Saved" : "☆ Save to Trip"}</button>
        <button class="btn btn-ghost btn-sm" id="drawerMapBtn">Locate on Map</button>
        <a class="btn btn-ghost btn-sm" href="${esc(place.external_links.maps)}" target="_blank" rel="noopener">Google Maps ↗</a>
        <a class="btn btn-ghost btn-sm" href="${esc(place.external_links.search)}" target="_blank" rel="noopener">Live Info ↗</a>
      </div>

      <div style="border-top:1px solid var(--border);padding-top:0.9rem;">
        <h3 style="margin:0 0 0.65rem;font-size:0.94rem;">Recent Live Reports (${placeCheckins.length})</h3>
        <div style="display:flex;flex-direction:column;gap:0.55rem;">
          ${
            placeCheckins.length
              ? placeCheckins
                  .slice(0, 6)
                  .map(
                    (c) => `
                <div class="pulse-item" style="animation:none;">
                  <div class="pulse-item-head">
                    <strong style="font-size:0.8rem;">${esc(c.author)}</strong>
                    <span class="pulse-time mono">${esc(timeAgo(c.created_at, nowDate))}</span>
                  </div>
                  <p class="pulse-note">${esc(c.vibe_note)}</p>
                  <div class="pulse-tags">
                    <span class="crowd-pill crowd-${esc(c.crowd_level)}">${esc(c.crowd_level)}</span>
                    ${c.is_demo ? `<span class="demo-chip">Live Sim</span>` : `<span class="real-chip">Verified Drop</span>`}
                  </div>
                </div>
              `
                  )
                  .join("")
              : `<p style="font-size:0.82rem;color:var(--text-soft);margin:0;">No live notes for this spot yet. Share what it looks like right now!</p>`
          }
        </div>
      </div>
    </div>
  `;

  drawer.querySelector("#closeDetailBtn").addEventListener("click", onClose);
  drawer.querySelector("#drawerSaveBtn").addEventListener("click", () => onToggleSave(place.id));
  drawer.querySelector("#drawerCheckinBtn").addEventListener("click", () => onCheckin(place.id));
  drawer.querySelector("#copyIgDetailBtn").addEventListener("click", () => onCopyHandle(`@${ig.handle}`));
  drawer.querySelector("#drawerMapBtn").addEventListener("click", () => {
    onClose();
    onFocusMap(place);
  });
}

export function renderSavedDrawer(places, { onClose, onRemove, onSelect, onCopy }) {
  const drawer = document.getElementById("savedDrawer");
  const groups = {};
  for (const p of places) {
    const key = p.state || p.region || "India";
    (groups[key] ||= []).push(p);
  }

  drawer.innerHTML = `
    <div class="modal-head">
      <div>
        <span class="section-kicker">Saved locally</span>
        <h3>Your India &amp; Goa Trip Plan (${places.length})</h3>
      </div>
      <button class="modal-close" id="closeSavedBtn">✕</button>
    </div>
    <div class="drawer-body">
      ${
        !places.length
          ? `<p style="color:var(--text-muted);font-size:0.88rem;">Star any destination, cafe, or party card to build your route with maps and Instagram handles.</p>`
          : `
            <button class="btn btn-primary btn-block" id="copyPlanBtn">Copy Itinerary + IG Handles</button>
            ${Object.keys(groups)
              .sort()
              .map(
                (st) => `
              <div>
                <h4 style="margin:0.5rem 0;text-transform:uppercase;font-size:0.74rem;letter-spacing:0.08em;color:var(--teal);">${esc(st)} (${groups[st].length})</h4>
                <div style="display:flex;flex-direction:column;gap:0.5rem;">
                  ${groups[st]
                    .map(
                      (p) => `
                    <div class="saved-item">
                      <div style="cursor:pointer" data-saved-open="${esc(p.id)}">
                        <strong style="font-size:0.88rem;display:block;">${esc(p.name)}</strong>
                        <span style="font-size:0.74rem;color:var(--text-soft);">${esc(p.area)} · @${esc(p.instagram?.handle || "incredibleindia")}</span>
                      </div>
                      <button class="btn btn-ghost btn-sm" data-saved-remove="${esc(p.id)}">Remove</button>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              </div>
            `
              )
              .join("")}
          `
      }
    </div>
  `;

  drawer.querySelector("#closeSavedBtn").addEventListener("click", onClose);
  drawer.querySelector("#copyPlanBtn")?.addEventListener("click", onCopy);
  drawer.querySelectorAll("[data-saved-open]").forEach((el) => {
    el.addEventListener("click", () => {
      onClose();
      onSelect(el.dataset.savedOpen);
    });
  });
  drawer.querySelectorAll("[data-saved-remove]").forEach((btn) => {
    btn.addEventListener("click", () => onRemove(btn.dataset.savedRemove));
  });
}

export function renderOsmResults(data, { onPin }) {
  const statusEl = document.getElementById("discoverStatus");
  const listEl = document.getElementById("discoverResults");

  if (data.offline) {
    statusEl.textContent = data.error || "Live OpenStreetMap endpoint offline — showing matching curated India spots.";
  } else {
    statusEl.textContent = `Fetched ${data.count} real location${data.count === 1 ? "" : "s"} live from OpenStreetMap Overpass API.`;
  }

  if (!data.results?.length) {
    listEl.innerHTML = `<p style="color:var(--text-soft);font-size:0.84rem;">No OSM matches for that filter. Try clearing the search term.</p>`;
    return;
  }

  listEl.innerHTML = data.results
    .map(
      (item, idx) => `
      <div class="osm-item">
        <h4>${esc(item.name)}</h4>
        <p>${esc(item.area)} · ${esc(item.cuisine || item.category)}</p>
        <p>${esc(item.opening_hours || "Hours not listed")}</p>
        <div class="osm-actions">
          <button class="btn btn-primary btn-sm" data-pin-idx="${idx}">Pin</button>
          <a class="btn btn-ghost btn-sm" href="${esc(item.maps_url)}" target="_blank" rel="noopener">Maps ↗</a>
          ${item.instagram_url ? `<a class="ig-pill" href="${esc(item.instagram_url)}" target="_blank" rel="noopener">IG ↗</a>` : ""}
        </div>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-pin-idx]").forEach((btn) => {
    btn.addEventListener("click", () => onPin(data.results[Number(btn.dataset.pinIdx)]));
  });
}

export function showToast(title, body) {
  const stack = document.getElementById("toastStack");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<strong>${esc(title)}</strong><span>${esc(body)}</span>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(20px)";
    el.style.transition = "all 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 4600);
}

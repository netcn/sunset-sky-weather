/* 光污染地图页：城市 / 坐标查询 + Leaflet 城市级 Bortle 分布地图
   - 数据来自 cities.js 的城市级粗估（557 城），不是连续光污染栅格
   - 地图底图按需懒加载；瓦片失败时城市圆点仍可点击查询
   - 查询结果给出 Bortle 等级、观星建议、以及根据城市库估算的「较暗方向」 */
import { CITIES, nearestCity } from "./cities.js?v=23";

const $ = (s, r = document) => r.querySelector(s);

const ESRI_LIGHT = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const ESRI_DARK = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";

function lang() {
  try {
    const m = (document.cookie || "").match(/(?:^|; )ncn_lang=(zh|en)/);
    if (m) return m[1];
    const ls = localStorage.getItem("lang");
    if (ls === "zh" || ls === "en") return ls;
  } catch (e) {}
  return (navigator.language || "zh").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function bortleOf(c) {
  const b = Number(c && c.bortle);
  return Number.isFinite(b) ? b : 6;
}

function bortleColor(b) {
  if (b <= 3) return "#2b8a6e";
  if (b <= 5) return "#c49a28";
  if (b <= 7) return "#d9772b";
  return "#b8453b";
}

function tip(b, en) {
  if (b <= 3) return en ? "Excellent dark sky — Milky Way visible, go stargazing." : "暗夜条件极好——银河可见，适合观星。";
  if (b <= 5) return en ? "Decent — Milky Way at zenith, head to open ground for full views." : "条件尚可——银河天顶可见，往开阔地走看得更完整。";
  if (b <= 7) return en ? "Moderate — bright stars and planets only; drive out for the Milky Way." : "中等——只能看亮星与行星；看银河要出城。";
  return en ? "Heavy — city sky; use the moon and planets, or travel to a dark site." : "重——城市天空；看月亮行星，或去暗夜点。";
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearingDeg(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function dirName(deg, en) {
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return en ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][idx] : ["北", "东北", "东", "东南", "南", "西南", "西", "西北"][idx];
}

/* 从城市库里找更暗的参考点：优先「更暗一档且距离适中」的城市 */
function darkerNearby(city) {
  const b0 = bortleOf(city);
  if (b0 <= 3) return null;
  let best = null;
  let bestScore = Infinity;
  for (const c of CITIES) {
    if (c.id === city.id) continue;
    const b = bortleOf(c);
    if (b >= b0) continue;
    const km = haversineKm(city.lat, city.lon, c.lat, c.lon);
    if (km < 25 || km > 900) continue;
    const drop = b0 - b;
    const score = km / (drop + 0.5);
    if (score < bestScore) {
      bestScore = score;
      best = { city: c, km, bearing: bearingDeg(city.lat, city.lon, c.lat, c.lon) };
    }
  }
  return best;
}

function directionText(city, en) {
  const b = bortleOf(city);
  if (b <= 3) {
    return en
      ? "Already near dark-sky conditions — avoid local streetlights and face an open horizon."
      : "这里已接近暗夜条件：注意避开局部路灯，面向开阔地平线。";
  }
  const near = darkerNearby(city);
  if (!near) {
    return en
      ? "No darker reference city within 900 km in the city list — check a local light-pollution map before travelling."
      : "城市库 900 km 内没有更暗的参考城市，出行前请再核对本地光污染地图。";
  }
  const name = en ? near.city.en : near.city.zh;
  const dir = dirName(near.bearing, en);
  const km = Math.max(1, Math.round(near.km / 5) * 5);
  return en
    ? `Darker direction: ${dir} about ${km} km — ${name} (Bortle ${bortleOf(near.city)}). City-level estimate; verify on site.`
    : `较暗方向：${dir}约 ${km} km · ${name}（Bortle ${bortleOf(near.city)}）。基于城市级估算，出行前请实测。`;
}

function parseCoords(q) {
  const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function findCity(q) {
  const raw = q.trim();
  if (!raw) return null;
  const cleanedZh = raw.replace(/市$/, "");
  const lower = raw.toLowerCase();
  const lowerZh = cleanedZh.toLowerCase();
  const hit =
    CITIES.find((c) => c.zh === raw || c.zh === cleanedZh || c.en.toLowerCase() === lower || c.id === lower) ||
    CITIES.find((c) => c.zh.startsWith(cleanedZh) || c.en.toLowerCase().startsWith(lower) || (c.province || "").toLowerCase() === lower);
  return hit || null;
}

/* ---------- 状态 ---------- */
let currentCity = null;
let currentOrigin = null;
let map = null;
let selectLayer = null;
let clickLayer = null;
let pendingFly = null;

function updateUrl(city) {
  try {
    if (!window.history || !window.history.replaceState) return;
    const url = new URL(window.location.href);
    if (city) url.searchParams.set("city", city.id);
    else url.searchParams.delete("city");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch (e) {}
}

function emptyResult(messageZh, messageEn) {
  const el = $("#lpResult");
  if (!el) return;
  const en = lang() === "en";
  const msg = en ? messageEn : messageZh;
  currentCity = null;
  currentOrigin = null;
  if (map && selectLayer) selectLayer.clearLayers();
  el.innerHTML =
    `<div class="lp-card"><p class="lp-tip" data-zh="${esc(messageZh)}" data-en="${esc(messageEn)}">${esc(msg)}</p></div>`;
  el.hidden = false;
}

function renderCity(city, opts = {}) {
  const el = $("#lpResult");
  if (!el || !city) return;
  const en = lang() === "en";
  const b = bortleOf(city);
  const name = en ? city.en : city.zh;
  const nameAlt = en ? city.zh : city.en;
  const tipText = tip(b, en);
  const tipAlt = tip(b, !en);
  let coordZh = `坐标：${city.lat.toFixed(2)}°，${city.lon.toFixed(2)}°`;
  let coordEn = `Coordinates: ${city.lat.toFixed(2)}°, ${city.lon.toFixed(2)}°`;
  if (opts.origin) {
    const km = Math.max(1, Math.round(haversineKm(opts.origin.lat, opts.origin.lon, city.lat, city.lon)));
    coordZh += ` · 距所选位置约 ${km} km`;
    coordEn += ` · about ${km} km from the selected point`;
  }
  const dirZh = directionText(city, false);
  const dirEn = directionText(city, true);
  el.innerHTML =
    `<div class="lp-card">` +
    `<b data-zh="${esc(city.zh)}" data-en="${esc(city.en)}" title="${esc(nameAlt)}">${esc(name)}</b>` +
    `<div class="lp-bortle">Bortle <strong>${b}</strong></div>` +
    `<p class="lp-tip" data-zh="${esc(tipText)}" data-en="${esc(tipAlt)}">${esc(tipText)}</p>` +
    `<p class="lp-coord" data-zh="${esc(coordZh)}" data-en="${esc(coordEn)}">${esc(en ? coordEn : coordZh)}</p>` +
    `<p class="lp-direction" data-zh="${esc(dirZh)}" data-en="${esc(dirEn)}">${esc(en ? dirEn : dirZh)}</p>` +
    `<a class="event-btn" href="/city/${esc(city.id)}/" data-zh="打开${esc(city.zh)}页面 →" data-en="Open ${esc(city.en)} page →">${en ? `Open ${esc(city.en)} page →` : `打开${esc(city.zh)}页面 →`}</a>` +
    `</div>`;
  el.hidden = false;
  currentCity = city;
  currentOrigin = opts.origin || null;
  updateUrl(city);
  if (opts.fly !== false) focusMap(city);
  highlightCity(city);
}

function focusMap(city) {
  if (!map) {
    pendingFly = city;
    return;
  }
  const z = Math.min(5, Math.max(map.getZoom() || 2, 4));
  if (typeof map.flyTo === "function") map.flyTo([city.lat, city.lon], z, { duration: 0.45 });
  else map.setView([city.lat, city.lon], z);
  pendingFly = null;
}

function highlightCity(city) {
  if (!map || !selectLayer || !window.L) return;
  selectLayer.clearLayers();
  if (!city) return;
  L.circleMarker([city.lat, city.lon], {
    radius: 9, color: "#ffffff", weight: 2, opacity: 0.95, fillColor: bortleColor(bortleOf(city)), fillOpacity: 0.95, interactive: false
  }).addTo(selectLayer);
}

/* ---------- 地图 ---------- */
function initMap() {
  if (map) return map;
  const L = window.L;
  const box = $("#lpMap");
  if (!L || !box) return null;
  const dark =
    document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark";
  map = L.map(box, {
    preferCanvas: false,
    minZoom: 2,
    maxZoom: 6,
    worldCopyJump: true,
    zoomControl: true,
    attributionControl: true
  }).setView([24, 16], 2);
  try { map.setMaxBounds([[-85, -220], [85, 220]]); } catch (e) {}
  const tiles = L.tileLayer(dark ? ESRI_DARK : ESRI_LIGHT, {
    maxZoom: 16,
    attribution: "Tiles &copy; Esri"
  });
  let tileErrors = 0;
  tiles.on("tileerror", () => {
    tileErrors += 1;
    const note = $("#lpMapNote");
    if (note && tileErrors >= 3) note.hidden = false;
  });
  tiles.addTo(map);

  const markers = L.layerGroup().addTo(map);
  for (const c of CITIES) {
    const b = bortleOf(c);
    const m = L.circleMarker([c.lat, c.lon], {
      radius: b <= 3 ? 4.5 : 4,
      color: "#ffffff",
      weight: 1.2,
      opacity: 0.85,
      fillColor: bortleColor(b),
      fillOpacity: 0.9
    });
    m.bindTooltip(`${c.zh} ${c.en} · Bortle ${b}`, { direction: "top", offset: [0, -5], opacity: 0.96 });
    m.on("click", (ev) => {
      if (ev && ev.originalEvent) L.DomEvent.stopPropagation(ev.originalEvent);
      const input = $("#lpInput");
      if (input) input.value = lang() === "en" ? c.en : c.zh;
      renderCity(c, { fly: false });
    });
    m.addTo(markers);
  }
  selectLayer = L.layerGroup().addTo(map);
  clickLayer = L.layerGroup().addTo(map);

  map.on("click", (ev) => {
    const lat = Math.max(-85, Math.min(85, ev.latlng.lat));
    let lon = ((ev.latlng.lng + 540) % 360) - 180;
    const hit = nearestCity(lat, lon);
    if (!hit) return;
    clickLayer.clearLayers();
    L.circleMarker([lat, lon], {
      radius: 7, color: "#ffffff", weight: 2.5, opacity: 0.95, fill: false, interactive: false
    }).addTo(clickLayer);
    L.circleMarker([lat, lon], {
      radius: 2.5, color: "#ffffff", weight: 0, fillColor: "#ffffff", fillOpacity: 0.95, interactive: false
    }).addTo(clickLayer);
    renderCity(hit, { origin: { lat, lon }, fly: false });
  });

  if (pendingFly) {
    const c = pendingFly;
    pendingFly = null;
    focusMap(c);
  }
  if (currentCity) highlightCity(currentCity);
  return map;
}

function ensureMap() {
  if (map) return;
  if (window.L) {
    initMap();
    return;
  }
  /* Leaflet 脚本可能因网络延迟尚未就绪，稍后重试一次 */
  window.setTimeout(() => { if (!map && window.L) initMap(); }, 600);
}

function setupMapLazy() {
  const box = $("#lpMap");
  if (!box) return;
  if (!("IntersectionObserver" in window)) { ensureMap(); return; }
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      ensureMap();
    }
  }, { rootMargin: "240px 0px" });
  io.observe(box);
}

/* ---------- 查询入口 ---------- */
function submitQuery() {
  const input = $("#lpInput");
  if (!input) return;
  const raw = input.value.trim();
  if (!raw) {
    const el = $("#lpResult");
    if (el) el.hidden = true;
    return;
  }
  ensureMap();
  const coords = parseCoords(raw);
  if (coords) {
    const hit = nearestCity(coords.lat, coords.lon);
    if (hit) renderCity(hit, { origin: coords, fly: true });
    return;
  }
  const hit = findCity(raw);
  if (hit) {
    renderCity(hit, { fly: true });
    return;
  }
  updateUrl(null);
  emptyResult(
    `没找到「${raw}」——试试城市名（如 上海 / London / 东京）或经纬度（如 31.23, 121.47）。`,
    `No match for “${raw}” — try a city name (e.g. Shanghai, London, Tokyo) or coordinates (e.g. 31.23, 121.47).`
  );
}

const input = $("#lpInput");
const go = $("#lpGo");
if (go && input) {
  go.addEventListener("click", submitQuery);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") submitQuery(); });
}

document.querySelectorAll("[data-lp-city]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const id = btn.getAttribute("data-lp-city");
    const hit = CITIES.find((c) => c.id === id);
    if (!hit) return;
    if (input) input.value = lang() === "en" ? hit.en : hit.zh;
    ensureMap();
    renderCity(hit, { fly: true });
  });
});

document.addEventListener("ncn:lang", () => {
  if (!currentCity) return;
  renderCity(currentCity, { fly: false, origin: currentOrigin });
});

/* 初始：支持 ?city=id 或 ?q=城市名/坐标 */
const params = new URLSearchParams(window.location.search);
const initialCity = params.get("city") ? CITIES.find((c) => c.id === params.get("city")) : null;
if (initialCity) {
  if (input) input.value = lang() === "en" ? initialCity.en : initialCity.zh;
  renderCity(initialCity, { fly: false });
} else if (params.get("q")) {
  if (input) input.value = params.get("q");
  submitQuery();
}
setupMapLazy();
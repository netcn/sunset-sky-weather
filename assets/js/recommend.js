/* 火烧云 · 首页智能推荐（位置优先，语言其次）
   位置：navigator.geolocation → 最近邻匹配 CITIES（含全球）
   语言：ncn_lang / navigator.language → zh/en/其他
   策略：位置城市 3-4 + 同区域景区 3-4 + 语言相关热门 3-4；失败静默降级为语言推荐。
   纯浏览器端，无后端、无追踪、不存坐标。
*/
import { CITIES, nearestCity, cityLabel } from "./cities.js?v=23";

const $ = (s, r = document) => r.querySelector(s);

function getLang() {
  try {
    const m = (document.cookie || "").match(/(?:^|; )ncn_lang=(zh|en)/);
    if (m) return m[1];
    const ls = localStorage.getItem("lang");
    if (ls === "zh" || ls === "en") return ls;
  } catch (e) {}
  const nav = (navigator.language || "zh").toLowerCase();
  return nav.startsWith("zh") ? "zh" : nav.startsWith("en") ? "en" : "other";
}

/* 区域分组（按 region 字段或中国省份） */
function regionOf(c) {
  if (c.region) return c.region;
  if (c.province) return "china:" + c.province;
  return "other";
}

/* 热门城市清单（语言相关） */
const HOT = {
  zh: ["shanghai", "beijing", "chengdu", "xian", "hangzhou", "guilin", "zhangjiajie", "jiuzhaigou", "huangshan", "tibet"],
  en: ["london", "paris", "new-york", "tokyo", "sydney", "zermatt", "atacama", "mauna-kea", "la-palma", "jokk"],
  other: ["london", "paris", "new-york", "tokyo", "shanghai", "beijing", "singapore", "dubai", "sydney", "rio-de-janeiro"],
};

/* 语言 → 区域映射（位置失败时用） */
const LANG_REGION = {
  zh: ["china"],
  en: ["oceanic", "med", "continental", "alpine", "nordic", "na-east", "na-west", "na-south", "oce"],
  ja: ["asia-east"],
  ko: ["asia-east"],
  fr: ["oceanic", "med", "continental", "alpine"],
  de: ["oceanic", "continental", "alpine"],
  es: ["med", "oceanic"],
  ru: ["continental", "nordic"],
  ar: ["me-desert", "afr-north"],
  hi: ["asia-south"],
  pt: ["sa-east", "sa-west"],
  th: ["asia-se"],
  vi: ["asia-se"],
  id: ["asia-se"],
};

function regionPrefixes(lang) {
  const l = (navigator.language || "zh").toLowerCase().slice(0, 2);
  return LANG_REGION[l] || LANG_REGION[lang] || ["other"];
}

function pickRegionCities(prefixes, exclude, count) {
  const out = [];
  for (const c of CITIES) {
    if (exclude.has(c.id)) continue;
    const r = regionOf(c);
    if (prefixes.some((p) => r.startsWith(p) || r === p)) {
      out.push(c);
      if (out.length >= count) break;
    }
  }
  return out;
}

function pickNearbyScenic(lat, lon, exclude, count) {
  // 同区域景区：先按 region 分组找景区，再按距离排序
  const scenic = CITIES.filter((c) => c.scenic && !exclude.has(c.id));
  if (!scenic.length) return [];
  return scenic
    .map((c) => ({ c, d: (c.lat - lat) ** 2 + ((c.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((x) => x.c);
}

function pickHot(lang, exclude, count) {
  const list = HOT[lang] || HOT.other;
  const out = [];
  for (const id of list) {
    if (exclude.has(id)) continue;
    const c = CITIES.find((x) => x.id === id);
    if (c) { out.push(c); if (out.length >= count) break; }
  }
  return out;
}

function render(container, cities, lang, source) {
  if (!container || !cities.length) return;
  const label = lang === "en" ? "Recommended for you" : "为你推荐";
  const note = source === "geo"
    ? (lang === "en" ? "Based on your location" : "基于你的位置")
    : (lang === "en" ? "Based on your language" : "基于你的语言");
  container.innerHTML =
    `<div class="sky-recommend-head"><span class="sky-recommend-label">${label}</span><span class="sky-recommend-note">${note}</span></div>` +
    '<div class="sky-city-links sky-link-row">' +
    cities.map((c) => `<a href="/city/${c.id}/" data-zh="${c.zh}" data-en="${c.en}">${lang === "en" ? c.en : c.zh}</a>`).join("") +
    '</div>';
  container.hidden = false;
}

function seasonBoost() {
  /* 季节权重：夏季推极光/高纬暗夜（jokk/abisko/reykjavik 等），冬季推晚霞/流星雨城市 */
  const m = new Date().getMonth() + 1;
  if (m >= 6 && m <= 8) return ["jokk", "abisko", "reykjavik", "inverness", "kluane"];
  if (m === 12 || m === 1 || m === 2) return ["london", "paris", "berlin", "tokyo", "new-york"];
  return [];
}

function recommend() {
  const container = $("#skyRecommend");
  if (!container) return;
  const lang = getLang();
  const prefixes = regionPrefixes(lang);
  const boost = seasonBoost();

  const tryGeo = () => {
    if (!navigator.geolocation) { fallback(); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude, lon = pos.coords.longitude;
        const near = nearestCity(lat, lon);
        if (!near) { fallback(); return; }
        const exclude = new Set([near.id]);
        const regionCities = pickRegionCities(prefixes, exclude, 3);
        const scenic = pickNearbyScenic(lat, lon, new Set([...exclude, ...regionCities.map((c) => c.id)]), 4);
        const hot = pickHot(lang, new Set([...exclude, ...regionCities.map((c) => c.id), ...scenic.map((c) => c.id)]), 3);
        const boostCities = boost.map((id) => CITIES.find((c) => c.id === id)).filter(Boolean);
        render(container, [near, ...regionCities, ...boostCities, ...scenic, ...hot].slice(0, 12), lang, "geo");
      },
      () => fallback(),
      { timeout: 5000, maximumAge: 600000 }
    );
  };

  const fallback = () => {
    const exclude = new Set();
    const regionCities = pickRegionCities(prefixes, exclude, 6);
    const scenic = CITIES.filter((c) => c.scenic).slice(0, 3);
    const hot = pickHot(lang, new Set([...regionCities.map((c) => c.id), ...scenic.map((c) => c.id)]), 3);
    const boostCities = boost.map((id) => CITIES.find((c) => c.id === id)).filter(Boolean);
    render(container, [...regionCities, ...boostCities, ...scenic, ...hot].slice(0, 12), lang, "lang");
  };

  tryGeo();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", recommend);
} else {
  recommend();
}
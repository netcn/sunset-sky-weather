/* 首页「今日天象与月相」：月相 + 今日特殊天象提示 */
import { moonIllumination, phaseName, sunTimes, moonTimes, fmtHM } from "./astro.js?v=24";
import { EVENTS } from "./events-feed.js?v=27";

const $ = (s, r = document) => r.querySelector(s);

function lang() {
  try {
    const m = (document.cookie || "").match(/(?:^|; )ncn_lang=(zh|en)/);
    if (m) return m[1];
    const ls = localStorage.getItem("lang");
    if (ls === "zh" || ls === "en") return ls;
  } catch (e) {}
  return (navigator.language || "zh").toLowerCase().startsWith("zh") ? "zh" : "en";
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function render() {
  const el = $("#todaySky");
  if (!el) return;
  const L = lang();
  const now = new Date();
  const today = todayKey();

  // 月相
  const illum = moonIllumination(now);
  const phase = phaseName(illum.phase);
  const pct = Math.round(illum.fraction * 100);

  // 未来 3 天天象预告（EVENTS 里 date 在今天起 3 天内）
  const soon = [];
  for (let i = 0; i < 3; i++) {
    const d = new Date(now.getTime() + i * 86400e3);
    const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    for (const e of EVENTS) {
      if (e.date === dk) { soon.push({ e, day: i }); break; }
    }
  }

  // 月出月落（默认上海）
  let moonInfo = "";
  try {
    const mt = moonTimes(now, 31.23, 121.47);
    if (mt && mt.rise) moonInfo = L === "en" ? `Moonrise ${fmtHM(mt.rise)}` : `月出 ${fmtHM(mt.rise)}`;
    if (mt && mt.set) moonInfo += L === "en" ? ` · Moonset ${fmtHM(mt.set)}` : ` · 月落 ${fmtHM(mt.set)}`;
  } catch (e) {}

  el.innerHTML =
    `<div class="sky-today-moon"><b${L === "en" ? ' data-en="Moon phase"' : ' data-zh="月相"'}>${L === "en" ? "Moon phase" : "月相"}</b>` +
    `<span${L === "en" ? ` data-en="${phase.en} · ${pct}% illuminated${moonInfo ? " · " + moonInfo : ""}"` : ` data-zh="${phase.zh} · 亮度 ${pct}%${moonInfo ? " · " + moonInfo : ""}"`}>${L === "en" ? `${phase.en} · ${pct}% illuminated${moonInfo ? " · " + moonInfo : ""}` : `${phase.zh} · 亮度 ${pct}%${moonInfo ? " · " + moonInfo : ""}`}</span></div>` +
    (soon.length
      ? `<div class="sky-today-events"><b${L === "en" ? ' data-en="Next 3 days"' : ' data-zh="未来三天"'}>${L === "en" ? "Next 3 days" : "未来三天"}</b>` +
        soon.map(({ e, day }) => `<a href="/events/${e.slug}/"${L === "en" ? ` data-en="${day === 0 ? "Today: " : ""}${e.name_en}"` : ` data-zh="${day === 0 ? "今日：" : ""}${e.name_zh}"`}>${L === "en" ? (day === 0 ? "Today: " : "") + e.name_en : (day === 0 ? "今日：" : "") + e.name_zh}</a>`).join("") +
        `</div>`
      : "");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", render);
} else {
  render();
}
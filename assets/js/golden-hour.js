/* 黄金时刻页：日出日落时刻 + 黄金时刻窗口（太阳高度 -4°~+6°，浏览器端计算） */
import { CITIES } from "./cities.js?v=23";
import { sunTimes, sunPosition, fmtHM, addDays } from "./astro.js?v=24";

const $ = (s) => document.querySelector(s);
const SHOWCASE = ["shanghai", "beijing", "guangzhou", "chengdu", "kunming", "lhasa", "urumqi", "harbin", "xian", "wuhan", "dunhuang", "sanya"];
const CITY_LIST = SHOWCASE.map((id) => CITIES.find((c) => c.id === id)).filter(Boolean);

function lang() {
  const m = (document.cookie || "").match(/(?:^|; )ncn_lang=(zh|en)/);
  return m && m[1] === "en" ? "en" : "zh";
}

let selected = CITY_LIST[0] ? CITY_LIST[0].id : "shanghai";

/* 太阳高度达到 alt 目标的时刻（相对锚点 time，方向 dir=-1 向前/上午，+1 向后/下午） */
function findAltTime(ymd, lat, lon, altTarget, anchor, dir) {
  const step = 2 * 60000;
  let prev = sunPosition(anchor, lat, lon).alt;
  for (let t = step; t <= 3 * 3600e3; t += step) {
    const d = new Date(anchor.getTime() + dir * t);
    const alt = sunPosition(d, lat, lon).alt;
    if ((prev - altTarget) * (alt - altTarget) <= 0 && prev !== alt) {
      const k = (altTarget - prev) / (alt - prev);
      return new Date(anchor.getTime() + dir * (t - step) + dir * k * step);
    }
    prev = alt;
  }
  return null;
}

function render() {
  const now = new Date();
  const zh = lang() === "zh";
  const city = CITY_LIST.find((c) => c.id === selected) || CITY_LIST[0];
  const ymd = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const times = sunTimes(ymd, city.lat, city.lon, 8);
  const sr = times.sunrise, ss = times.sunset;

  $("#ghDate").textContent = now.toLocaleDateString(zh ? "zh-CN" : "en-US", { month: "long", day: "numeric" });
  $("#ghSunrise").textContent = fmtHM(sr, 8);
  $("#ghSunset").textContent = fmtHM(ss, 8);

  let am = null, pm = null;
  if (sr && ss) {
    am = { start: findAltTime(ymd, city.lat, city.lon, -4, sr, -1), end: findAltTime(ymd, city.lat, city.lon, 6, sr, 1) };
    pm = { start: findAltTime(ymd, city.lat, city.lon, 6, ss, -1), end: findAltTime(ymd, city.lat, city.lon, -4, ss, 1) };
  }
  const fmtRange = (a, b) => (a && b ? `${fmtHM(a, 8)}–${fmtHM(b, 8)}` : "—");
  $("#ghAm").textContent = fmtRange(am && am.start, am && am.end);
  $("#ghPm").textContent = fmtRange(pm && pm.start, pm && pm.end);

  const note = $("#ghNote");
  if (note) {
    if (!sr || !ss || times.polar) {
      note.textContent = zh ? "该城市今天有极昼/极夜或数据异常，无法计算黄金时刻。" : "This city has polar day/night or missing data today; the golden hour cannot be computed.";
    } else {
      const amMin = am.start && am.end ? Math.round((am.end - am.start) / 60000) : null;
      note.textContent = zh
        ? `今天${city.zh}的黄金时刻：早晨 ${fmtRange(am.start, am.end)}（约 ${amMin ?? "—"} 分钟），傍晚 ${fmtRange(pm.start, pm.end)}。`
        : `Golden hour in ${city.en} today: morning ${fmtRange(am.start, am.end)} (about ${amMin ?? "—"} min), evening ${fmtRange(pm.start, pm.end)}.`;
    }
  }
}

function buildSelect() {
  const select = $("#ghCity");
  if (!select) return;
  const zh = lang() === "zh";
  select.innerHTML = CITY_LIST.map((c) => `<option value="${c.id}">${zh ? c.zh : c.en}</option>`).join("");
  if (CITY_LIST.some((c) => c.id === selected)) select.value = selected;
  select.onchange = () => { selected = select.value; render(); };
}

buildSelect();
render();
document.addEventListener("ncn:lang", () => { buildSelect(); render(); });
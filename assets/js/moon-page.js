/* 月相页：月相、月龄、照亮比例、月出月落（浏览器端天文计算） */
import { CITIES } from "./cities.js?v=23";
import { moonIllumination, moonPosition, moonTimes, phaseName, fmtHM, startOfLocalDay } from "./astro.js?v=24";

const $ = (s) => document.querySelector(s);
const SHOWCASE = ["shanghai", "beijing", "guangzhou", "chengdu", "kunming", "lhasa", "urumqi", "harbin", "xian", "wuhan", "dunhuang", "sanya"];
const CITY_LIST = SHOWCASE.map((id) => CITIES.find((c) => c.id === id)).filter(Boolean);

function lang() {
  const m = (document.cookie || "").match(/(?:^|; )ncn_lang=(zh|en)/);
  return m && m[1] === "en" ? "en" : "zh";
}

let selected = CITY_LIST[0] ? CITY_LIST[0].id : "shanghai";

function fmtTime(d) {
  if (!d) return "—";
  return fmtHM(d, 8);
}

function render() {
  const now = new Date();
  const zh = lang() === "zh";
  const city = CITY_LIST.find((c) => c.id === selected) || CITY_LIST[0];
  const info = moonIllumination(now);
  const phase = phaseName(info.phase);
  const pos = moonPosition(now, city.lat, city.lon);
  const times = moonTimes(now, city.lat, city.lon, 8);

  $("#moonDate").textContent = now.toLocaleDateString(zh ? "zh-CN" : "en-US", { month: "long", day: "numeric" });
  $("#moonPhase").textContent = zh ? phase.zh : phase.en;
  $("#moonIllum").textContent = Math.round(info.fraction * 100) + "%";
  const age = info.phase * 29.53;
  $("#moonAge").textContent = age.toFixed(1) + (zh ? " 天" : " d");
  $("#moonTimes").textContent = `${fmtTime(times.rise)} / ${fmtTime(times.set)}`;

  const note = $("#moonNote");
  if (note) {
    if (times.allUp) {
      note.textContent = zh ? `月亮今晚整夜都在地平线上，${Math.round(info.fraction * 100)}% 照亮——整夜适合看月亮。` : `The Moon stays above the horizon all night, ${Math.round(info.fraction * 100)}% lit — good for all-night observation.`;
    } else if (times.allDown) {
      note.textContent = zh ? `月亮今晚整夜都在地平线下，今晚看不到月亮。` : `The Moon stays below the horizon all night tonight — no moon to see.`;
    } else {
      const up = pos.alt > 0;
      note.textContent = zh
        ? `此刻月亮高度约 ${Math.max(0, pos.alt).toFixed(0)}°，${up ? "已升起" : "尚未升起"}；月出 ${fmtTime(times.rise)}，月落 ${fmtTime(times.set)}。`
        : `The Moon is about ${Math.max(0, pos.alt).toFixed(0)}° high now, ${up ? "already up" : "not yet up"}; moonrise ${fmtTime(times.rise)}, moonset ${fmtTime(times.set)}.`;
    }
  }
}

function buildSelect() {
  const select = $("#moonCity");
  if (!select) return;
  const zh = lang() === "zh";
  select.innerHTML = CITY_LIST.map((c) => `<option value="${c.id}">${zh ? c.zh : c.en}</option>`).join("");
  if (CITY_LIST.some((c) => c.id === selected)) select.value = selected;
  select.onchange = () => { selected = select.value; render(); };
}

buildSelect();
render();
document.addEventListener("ncn:lang", () => { buildSelect(); render(); });
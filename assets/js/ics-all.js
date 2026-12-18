/* 批量 ICS 订阅：把全年天象事件生成 .ics 下载 */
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

function fmt(d) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\..+/, "Z");
}

function buildIcs(kinds) {
  const stamp = new Date();
  const L = lang();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//sky.netcn.org//events-all//CN",
    "CALSCALE:GREGORIAN",
  ];
  for (const e of EVENTS) {
    if (!e.peak_utc) continue; // 无具体时间的跳过（日食区域事件）
    if (kinds && !kinds.includes(e.kind)) continue; // 按类型过滤
    const start = new Date(e.peak_utc);
    const end = new Date(start.getTime() + 4 * 3600e3);
    const name = L === "en" ? e.name_en : e.name_zh;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${e.slug}@sky.netcn.org`);
    lines.push(`DTSTAMP:${fmt(stamp)}`);
    lines.push(`DTSTART:${fmt(start)}`);
    lines.push(`DTEND:${fmt(end)}`);
    lines.push(`SUMMARY:${name}`);
    lines.push(`DESCRIPTION:${e.summary_zh || ""} | ${e.summary_en || ""}`);
    lines.push(`URL:https://sky.netcn.org/events/${e.slug}/`);
    lines.push("BEGIN:VALARM");
    lines.push("TRIGGER:-P1D");
    lines.push("ACTION:DISPLAY");
    lines.push(`DESCRIPTION:${L === "en" ? name + " tomorrow night" : name + " 明晚"}`);
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function downloadIcsAll() {
  const kinds = (new URLSearchParams(location.search).get("kinds") || "").split(",").filter(Boolean);
  const blob = new Blob([buildIcs(kinds.length ? kinds : null)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sky-events-2026-2030.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const btn = $("#icsAllBtn");
if (btn) btn.addEventListener("click", downloadIcsAll);
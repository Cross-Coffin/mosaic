// Mosaic 日期与事件字段工具（纯函数，无状态）
'use strict';

function pad2(n) {
  return String(n).padStart(2, '0');
}

// 本地日期字符串 "YYYY-MM-DD"（事件 start/end 存 "YYYY-MM-DDTHH:mm" 本地时间，同格式字符串比较即时间比较）
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 本地 "HH:mm"
function localTimeStr(d = new Date()) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// 从 ISO 时间戳取本地 "HH:mm"（兼容旧数据无 time 字段）
function timeFromIso(iso) {
  if (!iso) return '00:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00';
  return localTimeStr(d);
}

// 距今 (days-1) 天的日期串（days=1 即今天），用于「近 N 天」过滤
function dateStrDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 情绪按日期 → 时间 → 创建时间升序（一天多条稳定排序），返回新数组
function sortMoods(list) {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ta = a.time || timeFromIso(a.createdAt);
    const tb = b.time || timeFromIso(b.createdAt);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1;
  });
}

// 事件请求体校验：标题非空字符串 + start/end 为字符串
function isValidEventBody(b) {
  return !!b && typeof b.title === 'string' && b.title.trim() !== '' &&
    typeof b.start === 'string' && typeof b.end === 'string';
}

function eventStartDay(ev) {
  return String((ev && ev.start) || '').slice(0, 10);
}

function eventEndDay(ev) {
  return String((ev && (ev.end || ev.start)) || '').slice(0, 10);
}

// 跨天（多日）判定：结束日期在第二天及以后
function isMultiDaySpan(start, end) {
  const s = String(start || '').slice(0, 10);
  const e = String(end || '').slice(0, 10);
  return !!s && !!e && e > s;
}

// 事件覆盖日期 ds（按本地日期闭区间）
function eventOnDate(ev, ds) {
  return eventStartDay(ev) <= ds && eventEndDay(ev) >= ds;
}

// 某日在「今日」被延期隐藏（仅当日生效，次日自动恢复）
function isDeferredOnDate(ev, ds) {
  return Array.isArray(ev.deferredDates) && ev.deferredDates.includes(ds);
}

module.exports = {
  pad2, todayStr, localTimeStr, timeFromIso, dateStrDaysAgo, sortMoods,
  isValidEventBody, eventStartDay, eventEndDay, isMultiDaySpan, eventOnDate, isDeferredOnDate,
};

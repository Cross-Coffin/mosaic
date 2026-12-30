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

// 本地 "YYYY-MM-DD"
function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 从 ISO 时间戳取本地 "HH:mm"（兼容旧数据无 time 字段）
function timeFromIso(iso) {
  if (!iso) return '00:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00';
  return localTimeStr(d);
}

// 统一时间锚点：日程 = 完成时刻 completedAt；心情 = 记录时刻 createdAt。
// 旧数据或导入数据缺 createdAt 时，回退由 date + time 推算，保留原有语义。
function moodMoment(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.createdAt) {
    const d = new Date(m.createdAt);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (isValidDateStr(m.date)) {
    const [y, mo, da] = m.date.split('-').map(Number);
    const time = isValidTimeStr(m.time) ? m.time : '12:00';
    const [h, mi] = time.split(':').map(Number);
    const d = new Date(y, mo - 1, da, h, mi, 0, 0);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

// 心情规范锚点：date/time 一律以 createdAt（记录时刻）为准，缺省回退 date + time
function moodAnchor(m) {
  const d = moodMoment(m);
  if (d) return { date: localDateStr(d), time: localTimeStr(d) };
  return {
    date: isValidDateStr(m && m.date) ? m.date : todayStr(),
    time: isValidTimeStr(m && m.time) ? m.time : '12:00',
  };
}

// 事件锚点：完成时刻优先，回退更新/创建时刻
function eventMoment(ev) {
  if (!ev || typeof ev !== 'object') return null;
  for (const key of ['completedAt', 'updatedAt', 'createdAt']) {
    if (!ev[key]) continue;
    const d = new Date(ev[key]);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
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
    const aa = moodAnchor(a), bb = moodAnchor(b);
    if (aa.date !== bb.date) return aa.date < bb.date ? -1 : 1;
    if (aa.time !== bb.time) return aa.time < bb.time ? -1 : 1;
    return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1;
  });
}

// 与前端保持一致的枚举 / 长度上限（public/js/shared/util.js 的 TYPE_LABEL、core.js 的 MOODS / EXTRA_MOODS）
const EVENT_TYPES = ['work', 'study', 'life', 'health', 'other'];
const MOOD_IDS = ['happy', 'calm', 'neutral', 'sad', 'angry', 'anxious', 'excited', 'proud', 'loved', 'wronged', 'tired', 'healed', 'other'];
const EXTRA_MOOD_IDS = ['excited', 'proud', 'loved', 'wronged', 'tired', 'healed'];
const LIMITS = { eventTitle: 120, eventDescription: 2000, eventLocation: 120, moodNote: 1000, moodExtra: 24, userName: 40 };

// 严格日期：YYYY-MM-DD 且必须是真实存在的日历日期（拒绝 2026-02-30 这类）
function isValidDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// HH:mm（24 小时制）
function isValidTimeStr(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

// 事件 start/end 存本地时间 "YYYY-MM-DDTHH:mm"（兼容旧数据的 ":ss"）；非法返回 NaN
function parseLocalDateTime(s) {
  if (typeof s !== 'string') return NaN;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return NaN;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), h = Number(m[4]), mi = Number(m[5]), sec = m[6] ? Number(m[6]) : 0;
  if (h > 23 || mi > 59 || sec > 59) return NaN;
  const dt = new Date(y, mo - 1, d, h, mi, sec, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || dt.getHours() !== h || dt.getMinutes() !== mi) return NaN;
  return dt.getTime();
}

// 事件请求体校验：合法返回 null，否则返回中文错误说明
function validateEventBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '请求体格式不正确';
  if (typeof b.title !== 'string' || b.title.trim() === '') return '标题不能为空';
  if (b.title.trim().length > LIMITS.eventTitle) return `标题不能超过 ${LIMITS.eventTitle} 字`;
  const startMs = parseLocalDateTime(b.start);
  if (Number.isNaN(startMs)) return '开始时间格式不正确';
  const endMs = parseLocalDateTime(b.end);
  if (Number.isNaN(endMs)) return '结束时间格式不正确';
  if (endMs <= startMs) return '结束时间需晚于开始时间';
  if (b.type !== undefined && b.type !== null && b.type !== '' && !EVENT_TYPES.includes(b.type)) return '日程类型不合法';
  for (const [key, label, max] of [['description', '描述', LIMITS.eventDescription], ['location', '地点', LIMITS.eventLocation]]) {
    const v = b[key];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string') return `${label}格式不正确`;
    if (v.trim().length > max) return `${label}不能超过 ${max} 字`;
  }
  return null;
}

function isValidEventBody(b) {
  return validateEventBody(b) === null;
}

// 情绪请求体校验：合法返回 null，否则返回中文错误说明
function validateMoodBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '请求体格式不正确';
  if (b.date !== undefined && b.date !== null && b.date !== '' && !isValidDateStr(b.date)) return '日期格式不正确';
  if (typeof b.mood !== 'string' || !MOOD_IDS.includes(b.mood)) return '情绪不合法';
  if (b.note !== undefined && b.note !== null && typeof b.note !== 'string') return '便签格式不正确';
  if (typeof b.note === 'string' && b.note.trim().length > LIMITS.moodNote) return `便签不能超过 ${LIMITS.moodNote} 字`;
  if (b.mood === 'other' && b.extra !== undefined && b.extra !== null && b.extra !== '') {
    if (typeof b.extra !== 'string' || !EXTRA_MOOD_IDS.includes(b.extra.trim())) return '心情标签不合法';
  }
  return null;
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
  pad2, todayStr, localDateStr, localTimeStr, timeFromIso, moodMoment, moodAnchor, eventMoment, dateStrDaysAgo, sortMoods,
  EVENT_TYPES, MOOD_IDS, EXTRA_MOOD_IDS, LIMITS,
  isValidDateStr, isValidTimeStr, parseLocalDateTime,
  validateEventBody, isValidEventBody, validateMoodBody,
  eventStartDay, eventEndDay, isMultiDaySpan, eventOnDate, isDeferredOnDate,
};

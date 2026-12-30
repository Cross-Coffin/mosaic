// Mosaic · 重复日程：简单预设（每天 / 每周几 / 每月同日）+ 截止日 + 单次跳过 / 顺延
// 只做规则展开（纯函数），不直接读写数据层；路由、提醒、统计、搜索共用同一份展开结果。
// 约定：
//   - 重复日程只支持单日事件（开始与结束在同一天），开始日期即重复的锚点，时间/时长取自 start/end。
//   - 展开后的「这一次」id = 主记录 id + '~' + 原始日期(occurrenceDate)，如 "abc~2026-12-31"。
//   - 单次状态都存在主记录上：completedOccurrences / completedAtOccurrences / skippedOccurrences / occurrenceMoves / occurrenceReminders。
'use strict';

const {
  isValidDateStr, pad2, parseLocalDateTime, todayStr, eventStartDay, eventEndDay,
} = require('./dates');

const REPEAT_FREQS = ['daily', 'weekly', 'monthly'];

function dayToDate(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function dateToDay(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function addDays(ds, n) {
  const d = dayToDate(ds);
  d.setDate(d.getDate() + n);
  return dateToDay(d);
}

function weekdayOf(ds) { return dayToDate(ds).getDay(); }

function formatLocalDateTime(ms) {
  const d = new Date(ms);
  return `${dateToDay(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// 校验并规范化请求里的 repeat 字段；无重复返回 { repeat: null }，不合法返回 { error }
function normalizeRepeat(input, start, end) {
  if (input === undefined || input === null) return { repeat: null };
  if (typeof input !== 'object' || Array.isArray(input)) return { error: '重复设置格式不正确' };
  const freq = input.freq;
  if (!REPEAT_FREQS.includes(freq)) return { error: '重复频率不合法（仅支持每天 / 每周 / 每月）' };
  const startDay = String(start || '').slice(0, 10);
  const endDay = String(end || '').slice(0, 10);
  if (!isValidDateStr(startDay)) return { error: '开始时间格式不正确' };
  if (endDay !== startDay) return { error: '重复日程暂只支持单日事件（开始与结束需在同一天）' };
  let weekdays = null;
  if (freq === 'weekly') {
    if (!Array.isArray(input.weekdays) || input.weekdays.length === 0) return { error: '每周重复请至少选择一天' };
    const set = new Set();
    for (const w of input.weekdays) {
      if (!Number.isInteger(w) || w < 0 || w > 6) return { error: '星期设置不合法' };
      set.add(w);
    }
    weekdays = Array.from(set).sort((a, b) => a - b);
  }
  let until = input.until === undefined || input.until === null || input.until === '' ? null : input.until;
  if (until !== null) {
    if (!isValidDateStr(until)) return { error: '重复截止日格式不正确' };
    if (until < startDay) return { error: '重复截止日不能早于开始日期' };
  }
  return { repeat: { freq, weekdays, until } };
}

// 生成 [startDay, maxDay] 内符合重复规则的「原始日期」（未跳过、未顺延）
function patternDates(repeat, startDay, maxDay) {
  const out = [];
  const until = repeat.until && repeat.until < maxDay ? repeat.until : maxDay;
  if (until < startDay) return out;
  if (repeat.freq === 'daily') {
    for (let d = startDay; d <= until; d = addDays(d, 1)) out.push(d);
  } else if (repeat.freq === 'weekly') {
    const set = new Set(Array.isArray(repeat.weekdays) ? repeat.weekdays : []);
    for (let d = startDay; d <= until; d = addDays(d, 1)) if (set.has(weekdayOf(d))) out.push(d);
  } else if (repeat.freq === 'monthly') {
    const anchor = dayToDate(startDay);
    const dom = anchor.getDate();
    const [uy, um] = until.split('-').map(Number);
    let y = anchor.getFullYear(), m = anchor.getMonth();
    while (y < uy || (y === uy && m <= um - 1)) {
      const cand = new Date(y, m, dom);
      if (cand.getMonth() === m) { // 当月没有这一天（如 2 月 31 日）就跳过
        const ds = dateToDay(cand);
        if (ds >= startDay && ds <= until) out.push(ds);
      }
      m += 1;
      if (m > 11) { m = 0; y += 1; }
    }
  }
  return out;
}

// 由主记录 + 原始日期生成「这一次」的展开对象（纯函数，不修改主记录）
function buildOccurrence(ev, origin) {
  if (!ev || !ev.repeat || !isValidDateStr(origin)) return null;
  const moves = ev.occurrenceMoves && typeof ev.occurrenceMoves === 'object' ? ev.occurrenceMoves : {};
  const targetDay = isValidDateStr(moves[origin]) ? moves[origin] : origin;
  const startMs = parseLocalDateTime(targetDay + String(ev.start).slice(10, 16));
  const endMs = parseLocalDateTime(targetDay + String(ev.end).slice(10, 16));
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  const durMs = endMs - startMs;
  if (durMs <= 0) return null;
  const completedDates = Array.isArray(ev.completedOccurrences) ? ev.completedOccurrences : [];
  const completed = completedDates.includes(origin);
  const atMap = ev.completedAtOccurrences && typeof ev.completedAtOccurrences === 'object' ? ev.completedAtOccurrences : {};
  return Object.assign({}, ev, {
    id: ev.id + '~' + origin,
    seriesId: ev.id,
    occurrenceDate: origin,
    start: formatLocalDateTime(startMs),
    end: formatLocalDateTime(startMs + durMs),
    completed,
    completedAt: completed ? (atMap[origin] || ev.completedAt || null) : null,
    seriesStart: ev.start,
    seriesEnd: ev.end,
    reminderTracks: null,
    // 主记录自己的单次提醒状态不用于展开结果；徽标只按主记录的开关/提前量显示
    reminderStatus: ev.reminderEnabled ? 'scheduled' : 'off',
    reminderNextAt: null,
    reminderLastFiredAt: null,
    reminderCount: 0,
  });
}

// 展开事件列表：非重复事件原样按区间过滤；重复事件按规则生成区间内的每一次
// from / to 为 "YYYY-MM-DD" 闭区间，可省略；省略 to 时重复事件最多展开到今天 + 90 天
function expandEvents(events, from, to) {
  const fromDay = from && isValidDateStr(from) ? from : null;
  const toDay = to && isValidDateStr(to) ? to : null;
  const out = [];
  for (const ev of events) {
    if (!ev) continue;
    if (!ev.repeat) {
      if (fromDay && eventEndDay(ev) < fromDay) continue;
      if (toDay && eventStartDay(ev) > toDay) continue;
      out.push(ev);
      continue;
    }
    const startDay = String(ev.start || '').slice(0, 10);
    if (!isValidDateStr(startDay)) continue;
    const maxDay = toDay || addDays(todayStr(), 90);
    const skipped = new Set(Array.isArray(ev.skippedOccurrences) ? ev.skippedOccurrences : []);
    for (const origin of patternDates(ev.repeat, startDay, maxDay)) {
      if (skipped.has(origin)) continue;
      const occ = buildOccurrence(ev, origin);
      if (!occ) continue;
      if (fromDay && eventEndDay(occ) < fromDay) continue;
      if (toDay && eventStartDay(occ) > toDay) continue;
      out.push(occ);
    }
  }
  return out;
}

// 解析事件 id：可能是主记录 id，也可能是展开后的 "主记录id~原始日期"
function splitOccurrenceId(id) {
  const s = String(id || '');
  const i = s.lastIndexOf('~');
  if (i < 0) return { masterId: s, occurrenceDate: null };
  return { masterId: s.slice(0, i), occurrenceDate: s.slice(i + 1) };
}

function resolveEvent(events, id) {
  const { masterId, occurrenceDate } = splitOccurrenceId(id);
  const master = events.find((e) => e.id === masterId) || null;
  if (!master) return null;
  if (occurrenceDate) {
    if (!master.repeat || !isValidDateStr(occurrenceDate)) return null;
    const occurrence = buildOccurrence(master, occurrenceDate);
    if (!occurrence) return null;
    return { master, occurrenceDate, occurrence };
  }
  return { master, occurrenceDate: null, occurrence: master.repeat ? null : master };
}

// 重复规则的人话摘要（搜索副标题等处使用）
function repeatText(ev) {
  const r = ev && ev.repeat;
  if (!r) return '';
  let s;
  if (r.freq === 'daily') s = '每天';
  else if (r.freq === 'weekly') {
    const days = Array.from(new Set(Array.isArray(r.weekdays) ? r.weekdays : [])).sort((a, b) => a - b);
    s = '每周' + days.map((w) => '日一二三四五六'[w]).join('、');
  } else s = `每月${Number(String(ev.start || '').slice(8, 10))}日`;
  if (r.until) s += `，至 ${r.until}`;
  return s;
}

module.exports = {
  REPEAT_FREQS, addDays, formatLocalDateTime, normalizeRepeat, patternDates,
  buildOccurrence, expandEvents, splitOccurrenceId, resolveEvent, repeatText,
};

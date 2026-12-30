// Mosaic 闹钟提醒：排程字段计算 + 到点推进（ringing）+ 提醒队列收集
// 时间单位：分钟。提前量 0（准时）~ 72 小时（4320）；稍后提醒默认 10、上限 24 小时（1440）。
'use strict';

const { store, persist } = require('./store');
const { todayStr, eventOnDate, eventStartDay, isDeferredOnDate, isMultiDaySpan } = require('./dates');
const { expandEvents, addDays } = require('./recurrence');

// 重复日程：每次提前生成未来多少天的排程/即将到来列表
const OCCURRENCE_HORIZON_DAYS = 14;

const REMINDER_LEAD_MAX_MIN = 72 * 60;
const REMINDER_LEAD_DEFAULT_MIN = 10;
const SNOOZE_DEFAULT_MIN = 10;
const SNOOZE_MAX_MIN = 24 * 60;
// 到点超过这个窗口仍未响（电脑休眠、应用关闭后重开）的提醒记为 missed，不补弹轰炸
const REMINDER_MISS_GRACE_MIN = 10;
const REMINDER_MISS_GRACE_MS = REMINDER_MISS_GRACE_MIN * 60 * 1000;

function clampReminderLead(v, fallback) {
  const fb = Number.isFinite(Number(fallback)) ? Math.min(REMINDER_LEAD_MAX_MIN, Math.max(0, Math.round(Number(fallback)))) : REMINDER_LEAD_DEFAULT_MIN;
  if (v === undefined || v === null || v === '') return fb;
  const n = Number(v);
  if (!Number.isFinite(n)) return fb;
  return Math.min(REMINDER_LEAD_MAX_MIN, Math.max(0, Math.round(n)));
}

function normalizeSnoozePref(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= SNOOZE_MAX_MIN ? n : SNOOZE_DEFAULT_MIN;
}

// 独立提醒轨道（跨天事件的 start=开始前 / due=截止前）
function initialTrackFields(enabled, leadMin, baseTime, completed, snoozePref, nowMs) {
  const nowTs = nowMs || Date.now();
  const lead = clampReminderLead(leadMin, REMINDER_LEAD_DEFAULT_MIN);
  const base = {
    enabled: !!enabled,
    minutes: lead,
    lastFiredAt: null,
    count: 0,
    snoozeMin: normalizeSnoozePref(snoozePref),
  };
  if (!enabled || completed) return Object.assign(base, { status: 'off', nextAt: null });
  const baseMs = new Date(baseTime).getTime();
  if (!Number.isFinite(baseMs) || baseMs <= nowTs) {
    return Object.assign(base, { status: 'expired', nextAt: null });
  }
  return Object.assign(base, { status: 'scheduled', nextAt: Math.max(nowTs, baseMs - lead * 60000) });
}

const TRACK_DEFAULT_LEAD = { start: REMINDER_LEAD_DEFAULT_MIN, due: 60 };

// 根据请求体 + 旧事件计算两条轨道的排程：配置/时间变了就重算，否则保留原排程（只同步启用与完成态）
function buildReminderTracks(b, prevEv, start, end, completed) {
  const inTracks = (b && b.reminderTracks) || {};
  const prevTracks = (prevEv && prevEv.reminderTracks) || {};
  const out = {};
  for (const key of ['start', 'due']) {
    const inT = inTracks[key] || {};
    let prevT = prevTracks[key] || null;
    // 旧版跨天事件只有单一 reminderEnabled：迁入 start 轨道
    if (!prevT && prevEv && prevEv.reminderEnabled && key === 'start') {
      prevT = {
        enabled: true, minutes: prevEv.reminderMinutes, status: prevEv.reminderStatus,
        nextAt: prevEv.reminderNextAt, lastFiredAt: prevEv.reminderLastFiredAt,
        count: prevEv.reminderCount || 0, snoozeMin: prevEv.reminderSnoozeMin,
      };
    }
    const fallbackMin = TRACK_DEFAULT_LEAD[key];
    const enabled = inT.enabled !== undefined ? !!inT.enabled : (prevT ? !!prevT.enabled : false);
    const minutes = clampReminderLead(inT.minutes !== undefined ? inT.minutes : (prevT ? prevT.minutes : fallbackMin), fallbackMin);
    const baseTime = key === 'start' ? start : end;
    const timeChanged = !prevT || (key === 'start' ? prevEv.start !== start : prevEv.end !== end);
    const configChanged = !prevT || enabled !== !!prevT.enabled ||
      (enabled && minutes !== clampReminderLead(prevT.minutes, fallbackMin)) ||
      timeChanged || !prevT.status;
    if (configChanged) {
      out[key] = initialTrackFields(enabled, minutes, baseTime, completed, (prevT && prevT.snoozeMin) || (prevEv && prevEv.reminderSnoozeMin));
    } else {
      out[key] = Object.assign({}, prevT, {
        enabled,
        minutes,
        status: completed ? 'stopped' : prevT.status,
        nextAt: completed ? null : prevT.nextAt,
      });
    }
  }
  return out;
}

function trackPayload(ev, key, t) {
  return {
    id: ev.id,
    reminderKey: ev.id + ':' + key,
    track: key,
    title: ev.title,
    start: ev.start,
    end: ev.end,
    allDay: !!ev.allDay,
    location: ev.location || '',
    type: ev.type || 'other',
    important: !!ev.important,
    urgent: !!ev.urgent,
    reminderMinutes: clampReminderLead(t.minutes, REMINDER_LEAD_DEFAULT_MIN),
    reminderNextAt: t.nextAt == null ? null : Number(t.nextAt),
    reminderLastFiredAt: t.lastFiredAt == null ? null : Number(t.lastFiredAt),
    reminderSnoozeMin: normalizeSnoozePref(t.snoozeMin),
    reminderCount: t.count || 1,
  };
}

// 初次创建或提醒配置变化时重算排程：
// - 未开启/已完成 → off；开始时间已过 → expired（事后绝不突然弹出打扰）；
// - 事件尚未开始 → scheduled；若提前量时刻已过，则 nextAt = now，保存后立刻轻提醒一次。
function initialReminderFields(enabled, leadMin, start, completed, snoozePref, nowMs) {
  const nowTs = nowMs || Date.now();
  const lead = clampReminderLead(leadMin, REMINDER_LEAD_DEFAULT_MIN);
  const snoozeMin = normalizeSnoozePref(snoozePref);
  const base = {
    reminderEnabled: !!enabled,
    reminderMinutes: lead,
    reminderLastFiredAt: null,
    reminderCount: 0,
    reminderSnoozeMin: snoozeMin,
  };
  if (!enabled || completed) return Object.assign(base, { reminderStatus: 'off', reminderNextAt: null });
  const startMs = new Date(start).getTime();
  if (!Number.isFinite(startMs) || startMs <= nowTs) {
    return Object.assign(base, { reminderStatus: 'expired', reminderNextAt: null });
  }
  return Object.assign(base, { reminderStatus: 'scheduled', reminderNextAt: Math.max(nowTs, startMs - lead * 60000) });
}

function reminderPayload(ev) {
  return {
    id: ev.id,
    reminderKey: ev.id,
    track: null,
    title: ev.title,
    start: ev.start,
    end: ev.end,
    allDay: !!ev.allDay,
    location: ev.location || '',
    type: ev.type || 'other',
    important: !!ev.important,
    urgent: !!ev.urgent,
    reminderMinutes: clampReminderLead(ev.reminderMinutes, REMINDER_LEAD_DEFAULT_MIN),
    reminderNextAt: ev.reminderNextAt == null ? null : Number(ev.reminderNextAt),
    reminderLastFiredAt: ev.reminderLastFiredAt == null ? null : Number(ev.reminderLastFiredAt),
    reminderSnoozeMin: normalizeSnoozePref(ev.reminderSnoozeMin),
    reminderCount: ev.reminderCount || 1,
  };
}

// 把到点的 scheduled 提醒推进为 ringing（持久化，刷新页面也不会丢），返回当前在响与即将到来的提醒。
function collectReminders(nowMs = Date.now()) {
  const graceMs = REMINDER_MISS_GRACE_MS;
  let changed = false;
  const active = [];
  const upcoming = [];
  const todayKey = todayStr();
  for (const ev of store.events) {
    if (ev.achievementKind) continue; // 成就事件永不提醒
    if (ev.repeat) {
      // 重复日程：展开今天起 14 天内的每一次；单次提醒状态存在主记录的 occurrenceReminders[原始日期] 上
      if (!ev.occurrenceReminders || typeof ev.occurrenceReminders !== 'object' || Array.isArray(ev.occurrenceReminders)) ev.occurrenceReminders = {};
      const states = ev.occurrenceReminders;
      const staleBefore = addDays(todayKey, -60);
      for (const k of Object.keys(states)) if (k < staleBefore) { delete states[k]; changed = true; }
      const lead = clampReminderLead(ev.reminderMinutes, REMINDER_LEAD_DEFAULT_MIN);
      // 从昨天开始展开：昨天顺延到今天的那一次也要排上提醒；再滤掉实际日期在今天的之前
      const occurrences = expandEvents([ev], addDays(todayKey, -1), addDays(todayKey, OCCURRENCE_HORIZON_DAYS))
        .filter((occ) => eventStartDay(occ) >= todayKey);
      for (const occ of occurrences) {
        const key = occ.occurrenceDate;
        const st = states[key] || null;
        if (!ev.reminderEnabled) {
          if (st && (st.status === 'scheduled' || st.status === 'ringing')) { delete states[key]; changed = true; }
          continue;
        }
        if (occ.completed) {
          if (st && (st.status === 'scheduled' || st.status === 'ringing')) { st.status = 'stopped'; st.nextAt = null; changed = true; }
          continue;
        }
        const startMs = new Date(occ.start).getTime();
        let status = st ? st.status : null;
        let nextAt = st ? st.nextAt : null;
        if (!st) {
          if (!Number.isFinite(startMs) || startMs <= nowMs) status = 'expired';
          else { status = 'scheduled'; nextAt = Math.max(nowMs, startMs - lead * 60000); }
        }
        if (status === 'scheduled' && nextAt != null && Number(nextAt) <= nowMs) {
          if (nowMs - Number(nextAt) > graceMs) {
            if (st) { st.status = 'missed'; st.nextAt = null; changed = true; }
            status = 'missed';
          } else {
            if (!st) {
              states[key] = { status: 'scheduled', nextAt, lastFiredAt: null, count: 0, snoozeMin: normalizeSnoozePref(ev.reminderSnoozeMin) };
            }
            const cur = states[key];
            cur.status = 'ringing';
            cur.lastFiredAt = nowMs;
            cur.count = (cur.count || 0) + 1;
            changed = true;
            status = 'ringing';
          }
        }
        const cur = states[key] || null;
        if (cur && cur.status === 'ringing') {
          active.push(Object.assign(reminderPayload(occ), {
            reminderLastFiredAt: cur.lastFiredAt == null ? null : Number(cur.lastFiredAt),
            reminderSnoozeMin: normalizeSnoozePref(cur.snoozeMin != null ? cur.snoozeMin : ev.reminderSnoozeMin),
            reminderCount: cur.count || 1,
            reminderNextAt: null,
          }));
        } else if (cur ? cur.status === 'scheduled' : status === 'scheduled') {
          upcoming.push({ id: occ.id, reminderKey: occ.id, track: null, reminderNextAt: Number(cur ? cur.nextAt : nextAt), start: occ.start });
        }
      }
      continue;
    }
    const deferredToday = isDeferredOnDate(ev, todayKey);
    if (isMultiDaySpan(ev.start, ev.end) && ev.reminderTracks) {
      for (const key of ['start', 'due']) {
        const t = ev.reminderTracks[key];
        if (!t) continue;
        if (ev.completed && (t.status === 'scheduled' || t.status === 'ringing')) {
          t.status = 'stopped';
          t.nextAt = null;
          changed = true;
          continue;
        }
        // 轨道关闭后不应残留可触发状态（如外部改数据 / 旧版本遗留）：统一归为 off
        if (!t.enabled) {
          if (t.status === 'scheduled' || t.status === 'ringing' || t.status === 'missed') {
            t.status = 'off';
            t.nextAt = null;
            changed = true;
          }
          continue;
        }
        if (deferredToday) {
          // 今日延期 = 今天不提醒：不响铃、不进队列；已响的停掉，未来排程保留到明天
          if (t.status === 'ringing') { t.status = 'stopped'; t.nextAt = null; changed = true; }
          continue;
        }
        if (t.enabled && !ev.completed && (t.status === 'scheduled' || !t.status) &&
            t.nextAt != null && Number(t.nextAt) <= nowMs) {
          if (nowMs - Number(t.nextAt) > graceMs) {
            t.status = 'missed';
            t.nextAt = null;
            changed = true;
            continue;
          }
          t.status = 'ringing';
          t.lastFiredAt = nowMs;
          t.count = (t.count || 0) + 1;
          changed = true;
        }
        if (t.enabled && !ev.completed && t.status === 'ringing') active.push(trackPayload(ev, key, t));
        if (t.enabled && !ev.completed && t.status === 'scheduled' && t.nextAt != null) {
          upcoming.push({ id: ev.id, reminderKey: ev.id + ':' + key, track: key, reminderNextAt: Number(t.nextAt), start: ev.start });
        }
      }
    } else {
      if (ev.completed && (ev.reminderStatus === 'scheduled' || ev.reminderStatus === 'ringing')) {
          ev.reminderStatus = 'stopped';
          ev.reminderNextAt = null;
          changed = true;
          continue;
        }
        if (!ev.reminderEnabled) {
          if (ev.reminderStatus === 'scheduled' || ev.reminderStatus === 'ringing' || ev.reminderStatus === 'missed') {
            ev.reminderStatus = 'off';
            ev.reminderNextAt = null;
            changed = true;
          }
          continue;
        }
        if (deferredToday) {
          if (ev.reminderStatus === 'ringing') { ev.reminderStatus = 'stopped'; ev.reminderNextAt = null; changed = true; }
          continue;
        }
        if (ev.reminderEnabled && !ev.completed && (ev.reminderStatus === 'scheduled' || !ev.reminderStatus) &&
          ev.reminderNextAt != null && Number(ev.reminderNextAt) <= nowMs) {
        if (nowMs - Number(ev.reminderNextAt) > graceMs) {
          ev.reminderStatus = 'missed';
          ev.reminderNextAt = null;
          changed = true;
          continue;
        }
        ev.reminderStatus = 'ringing';
        ev.reminderLastFiredAt = nowMs;
        ev.reminderCount = (ev.reminderCount || 0) + 1;
        changed = true;
      }
      if (ev.reminderEnabled && !ev.completed && ev.reminderStatus === 'ringing') active.push(reminderPayload(ev));
      if (ev.reminderEnabled && !ev.completed && ev.reminderStatus === 'scheduled' && ev.reminderNextAt != null) {
        upcoming.push({ id: ev.id, reminderKey: ev.id, track: null, reminderNextAt: Number(ev.reminderNextAt), start: ev.start });
      }
    }
  }
  if (changed) persist('events');
  active.sort((a, b) => (Number(a.reminderLastFiredAt || 0) - Number(b.reminderLastFiredAt || 0)) || String(a.start).localeCompare(String(b.start)));
  const upcomingTop = upcoming.sort((a, b) => a.reminderNextAt - b.reminderNextAt).slice(0, 30);
  let todayTotal = 0, todayDone = 0;
  // 与「今日」视图共用展开结果：重复日程按今天实际落到的那一次计数（跳过的不算、顺延到明天的不算今天）
  // 从昨天开始展开：昨天顺延到今天的那一次也要算进今天；eventOnDate 再按实际日期过滤
  for (const ev of expandEvents(store.events, addDays(todayKey, -1), todayKey)) {
    if (ev.achievementKind) continue; // 成就事件只在日历与拼图里出现，不计入今日进度
    if (eventOnDate(ev, todayKey) && !isDeferredOnDate(ev, todayKey)) {
      todayTotal += 1;
      if (ev.completed) todayDone += 1;
    }
  }
  return {
    now: nowMs,
    config: {
      leadMin: 0,
      leadMax: REMINDER_LEAD_MAX_MIN,
      defaultLead: REMINDER_LEAD_DEFAULT_MIN,
      snoozeDefault: SNOOZE_DEFAULT_MIN,
      snoozeMax: SNOOZE_MAX_MIN,
      missGraceMin: REMINDER_MISS_GRACE_MIN,
    },
    active,
    upcoming: upcomingTop,
    todayQuest: { done: todayDone, total: todayTotal },
  };
}

module.exports = {
  REMINDER_LEAD_MAX_MIN, REMINDER_LEAD_DEFAULT_MIN, SNOOZE_DEFAULT_MIN, SNOOZE_MAX_MIN, TRACK_DEFAULT_LEAD, REMINDER_MISS_GRACE_MIN,
  clampReminderLead, normalizeSnoozePref, initialTrackFields, buildReminderTracks, trackPayload,
  initialReminderFields, reminderPayload, collectReminders,
};

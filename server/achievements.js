// 成就痕迹：里程碑完成 / 目标达成时派生的已完成事件（存在 events 里，只读）
// 纯函数 reconcileAchievements(events, goals, opts) 供迁移/备份用；syncAchievements() 作用于运行时 store 并落盘。
'use strict';

const crypto = require('crypto');
const { pad2 } = require('./dates');

const ACHIEVEMENT_ERROR = '成就记录由目标自动生成，不能直接修改';
const KINDS = ['milestone', 'goal'];
const ONE_HOUR_MS = 60 * 60 * 1000;
// 成就事件「无提醒」：不写提醒字段（若旧数据带 reminder* 字段，对账时一并清除）
// 不在模块顶层 require('./reminders')，避免 store → achievements → reminders → store 的循环依赖。
const REMINDER_KEYS = [
  'reminderEnabled', 'reminderMinutes', 'reminderLastFiredAt', 'reminderCount',
  'reminderSnoozeMin', 'reminderStatus', 'reminderNextAt', 'reminderTracks',
];

function uid() {
  return crypto.randomUUID();
}

function pickTime(...candidates) {
  for (const c of candidates) {
    if (c == null || c === '') continue;
    const d = new Date(c);
    if (!Number.isNaN(d.getTime())) return typeof c === 'string' ? c : d.toISOString();
  }
  return null;
}

// 本地日期 YYYY-MM-DD
function localDayOf(iso) {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 本地 "YYYY-MM-DDTHH:mm"（与普通事件 start/end 存储格式一致）
function formatLocalDateTime(d) {
  return `${localDayOf(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function achievementRefFor(kind, goalId, milestoneId) {
  return kind === 'milestone' ? `ms:${goalId}:${milestoneId}` : `goal:${goalId}`;
}

function achievementTitle(kind, title) {
  const prefix = kind === 'milestone' ? '完成里程碑' : '达成目标';
  return `${prefix} · ${title == null ? '' : String(title)}`;
}

// 普通事件的完成日：completedAt 的本地日期；旧数据回退 updatedAt || createdAt
function completedDayOf(ev) {
  if (!ev || ev.achievementKind) return null;
  const t = pickTime(ev.completedAt, ev.updatedAt, ev.createdAt);
  return t ? localDayOf(t) : null;
}

function isAchievement(ev) {
  return !!(ev && ev.achievementKind);
}

function buildMilestoneGoalMap(goals) {
  const map = new Map();
  for (const g of Array.isArray(goals) ? goals : []) {
    if (!g || typeof g !== 'object') continue;
    for (const m of Array.isArray(g.milestones) ? g.milestones : []) {
      if (m && m.id && !map.has(String(m.id))) map.set(String(m.id), String(g.id));
    }
  }
  return map;
}

// 兼容 v3 旧数据：旧 achievementRefId（目标 gid / 里程碑裸 mid）归一化为新的 achievementRef
function refOfEvent(ev, goals, msGoalMap) {
  if (!isAchievement(ev) || !KINDS.includes(ev.achievementKind)) return null;
  if (typeof ev.achievementRef === 'string' && ev.achievementRef) return ev.achievementRef;
  if (ev.achievementRefId == null || ev.achievementRefId === '') return null;
  const legacyId = String(ev.achievementRefId);
  if (ev.achievementKind === 'goal') return achievementRefFor('goal', legacyId);
  const gid = (msGoalMap || buildMilestoneGoalMap(goals)).get(legacyId);
  return gid ? achievementRefFor('milestone', gid, legacyId) : null;
}

// 根据 goals 计算期望存在的成就（保持遍历顺序：先目标下的里程碑，再目标本身）
function expectedAchievements(goals) {
  const out = [];
  for (const g of Array.isArray(goals) ? goals : []) {
    if (!g || typeof g !== 'object' || !g.id) continue;
    for (const m of Array.isArray(g.milestones) ? g.milestones : []) {
      if (!m || !m.id || !m.done) continue;
      out.push({
        kind: 'milestone',
        ref: achievementRefFor('milestone', String(g.id), String(m.id)),
        title: achievementTitle('milestone', m.title),
        time: pickTime(m.doneAt, g.achievedAt, g.updatedAt, g.createdAt),
      });
    }
    if (g.done) {
      out.push({
        kind: 'goal',
        ref: achievementRefFor('goal', String(g.id)),
        title: achievementTitle('goal', g.title),
        time: pickTime(g.achievedAt, g.updatedAt, g.createdAt),
      });
    }
  }
  return out;
}

function spanOf(time) {
  const endDate = new Date(time);
  const t = Number.isNaN(endDate.getTime()) ? new Date() : endDate;
  return {
    start: formatLocalDateTime(new Date(t.getTime() - ONE_HOUR_MS)),
    end: formatLocalDateTime(t),
  };
}

function buildAchievementEvent(exp, time, nowIso) {
  const { start, end } = spanOf(time);
  return {
    id: uid(),
    title: exp.title,
    description: '',
    start,
    end,
    allDay: false,
    location: '',
    type: 'other',
    important: false,
    urgent: false,
    completed: true,
    deferredDates: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    achievementKind: exp.kind,
    achievementRef: exp.ref,
    completedAt: time,
  };
}

// 纯函数对账：就地修改 events 数组（按 achievementRef 幂等：有→更新、无→新建、多出/孤儿→删）
// opts.now 供迁移/测试固定时间。
function reconcileAchievements(events, goals, opts) {
  const options = opts || {};
  const nowIso = pickTime(options.now) || new Date().toISOString();
  if (!Array.isArray(events)) events = [];
  const expected = expectedAchievements(goals);
  const expectedByRef = new Map();
  for (const exp of expected) expectedByRef.set(exp.ref, exp);
  const msGoalMap = buildMilestoneGoalMap(goals);

  let removed = 0;
  const firstIndexByRef = new Map();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!isAchievement(ev)) continue;
    const ref = refOfEvent(ev, goals, msGoalMap);
    if (!ref || !expectedByRef.has(ref) || firstIndexByRef.has(ref)) continue;
    firstIndexByRef.set(ref, i);
  }
  const keep = new Set(firstIndexByRef.values());
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    if (!isAchievement(ev)) continue;
    if (keep.has(i)) continue;
    events.splice(i, 1);
    removed++;
  }

  let updated = 0;
  let added = 0;
  const existingByRef = new Map();
  for (const ev of events) {
    if (!isAchievement(ev)) continue;
    const ref = refOfEvent(ev, goals, msGoalMap);
    if (ref && !existingByRef.has(ref)) existingByRef.set(ref, ev);
  }
  for (const [ref, exp] of expectedByRef) {
    const ev = existingByRef.get(ref);
    if (!ev) {
      events.push(buildAchievementEvent(exp, exp.time || nowIso, nowIso));
      added++;
      continue;
    }
    // 来源缺时间时沿用已有成就时间，保证重复对账结果稳定
    const time = exp.time || pickTime(ev.completedAt) || nowIso;
    const { start, end } = spanOf(time);
    const next = {
      title: exp.title,
      start,
      end,
      allDay: false,
      completed: true,
      achievementKind: exp.kind,
      achievementRef: ref,
      completedAt: time,
    };
    let dirty = false;
    for (const k of Object.keys(next)) {
      if (ev[k] !== next[k]) { ev[k] = next[k]; dirty = true; }
    }
    if ('achievementRefId' in ev) { delete ev.achievementRefId; dirty = true; }
    for (const k of REMINDER_KEYS) {
      if (k in ev) { delete ev[k]; dirty = true; }
    }
    if (dirty) { ev.updatedAt = nowIso; updated++; }
  }
  return { added, updated, removed, changed: added + updated + removed > 0 };
}

// 运行时对账：作用于 store，有变化才 persist('events')
function syncAchievements(opts) {
  const { store, persist } = require('./store');
  const res = reconcileAchievements(store.events, store.goals, opts);
  if (res.changed) persist('events');
  return res;
}

module.exports = {
  ACHIEVEMENT_ERROR,
  KINDS,
  ONE_HOUR_MS,
  pickTime,
  localDayOf,
  formatLocalDateTime,
  achievementRefFor,
  achievementTitle,
  refOfEvent,
  completedDayOf,
  isAchievement,
  expectedAchievements,
  reconcileAchievements,
  syncAchievements,
};

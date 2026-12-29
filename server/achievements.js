// 成就痕迹：根据目标里的已完成里程碑与已达成目标，派生只读的成就事件（存在 events 里）
// 纯函数 reconcileAchievements({events, goals}) 供迁移/备份用；syncAchievements() 作用于运行时 store 并落盘。
'use strict';

const crypto = require('crypto');
const { pad2 } = require('./dates');

// 成就不提醒：等价于 reminders.initialReminderFields(false, 默认提前量, start, true) 的结果。
// 这里直接写字面量而不 require('./reminders')，避免 store → achievements → reminders → store 的循环依赖
// （迁移在 store 模块加载期间运行，循环会让 reminders 拿到未完成的 store 导出）。改提醒字段默认值时需同步。
function inertReminderFields() {
  return {
    reminderEnabled: false,
    reminderMinutes: 10,
    reminderLastFiredAt: null,
    reminderCount: 0,
    reminderSnoozeMin: 10,
    reminderStatus: 'off',
    reminderNextAt: null,
  };
}

const ACHIEVEMENT_ERROR = '成就记录由目标自动生成，不能直接修改';
const KINDS = ['milestone', 'goal'];
const KIND_LABEL = { milestone: '里程碑', goal: '目标' };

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

// ISO 时间戳 → 本地日期 YYYY-MM-DD（按本地日取日，不能用字符串截前 10 位）
function localDayOf(iso) {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function achievementTitle(kind, title) {
  return `${KIND_LABEL[kind] || '成就'}达成 · ${title == null ? '' : String(title)}`;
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

function achievementKey(kind, refId) {
  return `${kind}\u0000${refId}`;
}

// 根据 goals 计算期望存在的成就（保持遍历顺序：先目标下的里程碑，再目标本身，按目标顺序逐个）
function expectedAchievements(goals, fallbackNow) {
  const out = [];
  for (const g of Array.isArray(goals) ? goals : []) {
    if (!g || typeof g !== 'object') continue;
    const goalTime = pickTime(g.achievedAt, g.updatedAt, g.createdAt);
    for (const m of Array.isArray(g.milestones) ? g.milestones : []) {
      if (!m || !m.id || !m.done) continue;
      out.push({
        kind: 'milestone',
        refId: String(m.id),
        title: achievementTitle('milestone', m.title),
        time: pickTime(m.doneAt, goalTime),
      });
    }
    if (g.done && g.id) {
      out.push({
        kind: 'goal',
        refId: String(g.id),
        title: achievementTitle('goal', g.title),
        time: pickTime(g.achievedAt, g.updatedAt, g.createdAt),
      });
    }
  }
  return out;
}

function buildAchievementEvent(exp, time, nowIso) {
  const day = localDayOf(time) || localDayOf(nowIso);
  const start = `${day}T00:00`;
  const end = `${day}T23:59`;
  const ev = {
    id: uid(),
    title: exp.title,
    description: '',
    start,
    end,
    allDay: true,
    location: '',
    type: 'other',
    important: false,
    urgent: false,
    completed: true,
    deferredDates: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    achievementKind: exp.kind,
    achievementRefId: exp.refId,
    completedAt: time,
    reminderTracks: null,
  };
  Object.assign(ev, inertReminderFields());
  return ev;
}

// 纯函数对账：就地修改 events 数组（期望有→建、都有→改、多出→删），返回 {added, updated, removed, changed}
// opts.now 供迁移/测试固定时间；explicitTimeOnly 不对外暴露。
function reconcileAchievements(events, goals, opts) {
  const options = opts || {};
  const nowIso = pickTime(options.now) || new Date().toISOString();
  if (!Array.isArray(events)) events = [];
  const expected = expectedAchievements(goals, nowIso);
  const expectedByKey = new Map();
  for (const exp of expected) expectedByKey.set(achievementKey(exp.kind, exp.refId), exp);

  let removed = 0;
  // 同一来源只保留数组里最靠前的那条；非法、来源已不存在、重复的派生记录都清掉
  const firstIndexByKey = new Map();
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!isAchievement(ev)) continue;
    const kind = ev.achievementKind;
    const key = achievementKey(kind, String(ev.achievementRefId == null ? '' : ev.achievementRefId));
    if (!KINDS.includes(kind) || !expectedByKey.has(key) || firstIndexByKey.has(key)) continue;
    firstIndexByKey.set(key, i);
  }
  const keep = new Set(firstIndexByKey.values());
  // 倒序删除，避免改变前面元素的下标
  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i];
    if (!isAchievement(ev)) continue;
    if (keep.has(i)) continue;
    events.splice(i, 1);
    removed++;
  }
  let updated = 0;
  let added = 0;
  const existingByKey = new Map();
  for (const ev of events) {
    if (!isAchievement(ev) || !KINDS.includes(ev.achievementKind)) continue;
    const key = achievementKey(ev.achievementKind, String(ev.achievementRefId == null ? '' : ev.achievementRefId));
    if (!existingByKey.has(key)) existingByKey.set(key, ev);
  }
  for (const [key, exp] of expectedByKey) {
    const ev = existingByKey.get(key);
    if (!ev) {
      const time = exp.time || nowIso;
      events.push(buildAchievementEvent(exp, time, nowIso));
      added++;
      continue;
    }
    // 来源缺时间时沿用已有成就的时间，保证重复对账结果稳定
    const time = exp.time || pickTime(ev.completedAt) || nowIso;
    const day = localDayOf(time) || localDayOf(nowIso);
    const start = `${day}T00:00`;
    const end = `${day}T23:59`;
    const next = {
      title: exp.title,
      start,
      end,
      completedAt: time,
      completed: true,
      achievementRefId: exp.refId,
      // 派生记录永远不带提醒
      reminderEnabled: false,
      reminderStatus: 'off',
      reminderNextAt: null,
    };
    let dirty = false;
    for (const k of Object.keys(next)) {
      if (ev[k] !== next[k]) { ev[k] = next[k]; dirty = true; }
    }
    if (dirty) { ev.updatedAt = nowIso; updated++; }
  }
  return { added, updated, removed, changed: added + updated + removed > 0 };
}

// 运行时对账：作用于 store，有变化才 persist('events')
function syncAchievements(opts) {
  // 延迟 require 避免与 store.js 的启动迁移形成循环依赖
  const { store, persist } = require('./store');
  const res = reconcileAchievements(store.events, store.goals, opts);
  if (res.changed) persist('events');
  return res;
}

module.exports = {
  ACHIEVEMENT_ERROR,
  KINDS,
  pickTime,
  localDayOf,
  achievementTitle,
  completedDayOf,
  isAchievement,
  expectedAchievements,
  reconcileAchievements,
  syncAchievements,
};

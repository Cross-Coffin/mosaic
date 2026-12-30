// 成就事件：里程碑 / 目标达成派生规则、achievementRef 幂等、v4 迁移与各处过滤/只读保护
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-ach-test-'));
process.env.MOSAIC_DATA_DIR = dataDir;

const { startServer } = require('../server.js');
const store = require('../server/store');
const ach = require('../server/achievements');
const { collectReminders } = require('../server/reminders');

let server;
let base;

async function api(method, p, body) {
  const res = await fetch(base + '/api' + p, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch (_) { /* ignore */ }
  return { status: res.status, data };
}

const pad2 = (n) => String(n).padStart(2, '0');
function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function assertNoReminderFields(ev) {
  for (const k of Object.keys(ev)) assert.ok(!k.startsWith('reminder'), `不应含提醒字段 ${k}`);
  assert.equal('achievementRefId' in ev, false);
}
function expectedSpan(iso) {
  const end = new Date(iso);
  return {
    start: ach.formatLocalDateTime(new Date(end.getTime() - 60 * 60 * 1000)),
    end: ach.formatLocalDateTime(end),
  };
}

const FIXED_NOW = '2026-05-01T00:00:00.000Z';

test('对账（纯函数）：生成 1h 金色已完成事件（新字段、无提醒），按 ref 幂等，改名/取消/重勾/删除同步', () => {
  const goals = [{
    id: 'g1', title: '跑完半马', done: true, achievedAt: '2026-04-01T12:00:00.000Z',
    milestones: [
      { id: 'm1', title: '跑进 10 公里', done: true, doneAt: '2026-03-01T10:00:00.000Z' },
      { id: 'm2', title: '还没完成', done: false, doneAt: '2026-03-02T10:00:00.000Z' },
    ],
  }, {
    id: 'g2', title: '未达成目标', done: false,
    milestones: [{ id: 'm3', title: '进行中', done: false }],
  }];
  const events = [];
  const r1 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(r1.added, 2);
  assert.equal(r1.changed, true);
  assert.deepEqual(events.map((e) => e.achievementKind), ['milestone', 'goal']);
  const milestoneEv = events.find((e) => e.achievementRef === 'ms:g1:m1');
  const goalEv = events.find((e) => e.achievementRef === 'goal:g1');
  assert.ok(milestoneEv && goalEv);
  assert.equal(milestoneEv.title, '完成里程碑 · 跑进 10 公里');
  assert.equal(goalEv.title, '达成目标 · 跑完半马');
  for (const ev of events) {
    assert.equal(ev.completed, true);
    assert.ok(['milestone', 'goal'].includes(ev.achievementKind));
    assert.equal(ev.allDay, false);
    assertNoReminderFields(ev);
  }
  assert.equal(milestoneEv.completedAt, '2026-03-01T10:00:00.000Z');
  assert.deepEqual({ start: milestoneEv.start, end: milestoneEv.end }, expectedSpan('2026-03-01T10:00:00.000Z'));
  assert.equal(goalEv.completedAt, '2026-04-01T12:00:00.000Z');
  assert.deepEqual({ start: goalEv.start, end: goalEv.end }, expectedSpan('2026-04-01T12:00:00.000Z'));

  // 再次对账：不新增、不修改（幂等）
  const ids = events.map((e) => e.id);
  const r2 = ach.reconcileAchievements(events, goals, { now: '2026-05-02T00:00:00.000Z' });
  assert.equal(r2.changed, false);
  assert.equal(r2.added + r2.updated + r2.removed, 0);
  assert.deepEqual(events.map((e) => e.id), ids);

  // 改名：同一条记录只更新标题，不换 id
  goals[0].milestones[0].title = '跑进 10 公里（改）';
  const r3 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(r3.updated, 1);
  assert.equal(events.find((e) => e.achievementRef === 'ms:g1:m1').id, ids[0]);
  assert.equal(events.find((e) => e.achievementRef === 'ms:g1:m1').title, '完成里程碑 · 跑进 10 公里（改）');

  // 取消完成：按 achievementRef 移除；再次勾选带新 doneAt 时 completedAt 跟随新值
  goals[0].milestones[0].done = false;
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.some((e) => e.achievementRef === 'ms:g1:m1'), false);
  assert.equal(events.length, 1);
  goals[0].milestones[0].done = true;
  goals[0].milestones[0].doneAt = '2026-04-20T18:30:00.000Z';
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.find((e) => e.achievementRef === 'ms:g1:m1').completedAt, '2026-04-20T18:30:00.000Z');

  // 目标取消达成 + 删除整个目标：对应成就消失
  goals[0].done = false;
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.some((e) => e.achievementRef === 'goal:g1'), false);
  goals.shift();
  const r4 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.length, 0);
  assert.equal(r4.removed, 1);
});

test('对账：跨午夜 1h 区间正确落到前一天；v3 旧 achievementRefId 归一化并去重；缺时间沿用旧值', () => {
  const goals = [{
    id: 'g', title: 'T', done: true, achievedAt: '2026-01-02T16:15:00.000Z',
    milestones: [{ id: 'm-old', title: '旧里程碑', done: true, doneAt: '2026-01-01T00:30:00.000Z' }],
  }];
  const msTime = '2026-01-01T00:30:00.000Z'; // UTC 00:30（本地 08:30）或测试下仅验证差 1h
  const stale = [
    { id: 'ms-legacy', title: '旧里程碑达成 · 旧里程碑', achievementKind: 'milestone', achievementRefId: 'm-old', completed: true, completedAt: msTime, start: '2026-01-01T00:00', end: '2026-01-01T23:59', reminderEnabled: false, reminderStatus: 'off', allDay: true },
    { id: 'ms-dup', title: '重复', achievementKind: 'milestone', achievementRef: 'ms:g:m-old', completed: true, completedAt: msTime, start: '2026-01-01T00:00', end: '2026-01-01T23:59' },
    { id: 'dup1', title: '重复', achievementKind: 'goal', achievementRef: 'goal:g', completed: true, completedAt: '2026-01-02T03:00:00.000Z', start: '2026-01-02T00:00', end: '2026-01-02T23:59' },
    { id: 'dup2', title: '重复2', achievementKind: 'goal', achievementRefId: 'g', completed: true, completedAt: '2026-01-03T03:00:00.000Z', start: '2026-01-03T00:00', end: '2026-01-03T23:59' },
    { id: 'bad', title: '非法', achievementKind: 'weird', achievementRef: 'weird:x', completed: true },
  ];
  const events = stale.slice();
  const r = ach.reconcileAchievements(events, goals, { now: '2026-06-01T00:00:00.000Z' });
  assert.equal(r.removed, 3); // ms-dup、dup2、bad
  assert.equal(r.added, 0);
  assert.equal(events.length, 2);

  const msEv = events.find((e) => e.achievementRef === 'ms:g:m-old');
  assert.equal(msEv.id, 'ms-legacy');
  assert.equal(msEv.title, '完成里程碑 · 旧里程碑');
  assert.equal(msEv.allDay, false);
  assertNoReminderFields(msEv);
  const sMs = new Date(msEv.start.replace('T', ' ').replace(/-/g, '/'));
  const eMs = new Date(msEv.end.replace('T', ' ').replace(/-/g, '/'));
  assert.equal(eMs.getTime() - sMs.getTime(), 60 * 60 * 1000);

  // 跨午夜（本地时间 00:15 完成）：start 落在前一天 23:15，end 在当天 00:15
  const localMidnightIso = new Date(2026, 0, 3, 0, 15, 0).toISOString();
  goals[0].milestones[0].doneAt = localMidnightIso;
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  const msCross = events.find((e) => e.achievementRef === 'ms:g:m-old');
  assert.equal(msCross.start, '2026-01-02T23:15');
  assert.equal(msCross.end, '2026-01-03T00:15');
  assert.equal(ach.localDayOf(msCross.completedAt), '2026-01-03');

  // 目标来源无时间（另测无时间目标）→ 沿用已有 completedAt，不跳到 now
  const noTimeGoals = [{ id: 'nt', title: '无时间', done: true, milestones: [] }];
  const ntEvents = [{ id: 'keep-t', title: '旧', achievementKind: 'goal', achievementRefId: 'nt', completed: true, completedAt: '2026-01-02T03:00:00.000Z' }];
  ach.reconcileAchievements(ntEvents, noTimeGoals, { now: '2026-06-01T00:00:00.000Z' });
  const kept = ntEvents[0];
  assert.equal(kept.completedAt, '2026-01-02T03:00:00.000Z');
  assert.equal(kept.achievementRef, 'goal:nt');
  const r2 = ach.reconcileAchievements(ntEvents, noTimeGoals, { now: '2026-07-01T00:00:00.000Z' });
  assert.equal(r2.changed, false);
  assert.equal(r.updated >= 2, true);
});

test('迁移 v3→v4：旧全天成就转为 1h achievementRef 且去提醒字段；普通已完成事件不受影响；幂等', () => {
  const legacy = {
    events: [
      { id: 'old-done', title: '旧已完成', start: '2026-12-29T09:00', end: '2026-12-29T10:00', completed: true, createdAt: '2026-12-28T01:00:00.000Z', updatedAt: '2026-12-29T02:00:00.000Z' },
      { id: 'a1', title: '里程碑达成 · 老里程碑', achievementKind: 'milestone', achievementRefId: 'm1', completed: true, allDay: true, start: '2026-09-01T00:00', end: '2026-09-01T23:59', completedAt: '2026-09-01T08:00:00.000Z', reminderEnabled: false, reminderStatus: 'off', reminderTracks: null },
      { id: 'a2', title: '目标达成 · 老目标', achievementKind: 'goal', achievementRefId: 'g1', completed: true, allDay: true, start: '2026-10-01T00:00', end: '2026-10-01T23:59', completedAt: '2026-10-01T08:00:00.000Z', reminderEnabled: false },
    ],
    goals: [{
      id: 'g1', title: '老目标', done: true, achievedAt: '2026-10-01T08:00:00.000Z',
      milestones: [{ id: 'm1', title: '老里程碑', done: true, doneAt: '2026-09-01T08:00:00.000Z' }],
    }],
    moods: [],
    settings: {},
  };
  const out = store.migrateData(legacy, 3);
  const byId = Object.fromEntries(out.events.map((e) => [e.id, e]));
  assert.equal(byId['old-done'].completedAt, '2026-12-29T02:00:00.000Z');
  const msEv = byId['a1'];
  const gEv = byId['a2'];
  assert.ok(msEv && gEv);
  assert.equal(msEv.achievementRef, 'ms:g1:m1');
  assert.equal(gEv.achievementRef, 'goal:g1');
  assert.equal(msEv.title, '完成里程碑 · 老里程碑');
  assert.equal(gEv.title, '达成目标 · 老目标');
  assert.equal(msEv.completedAt, '2026-09-01T08:00:00.000Z');
  assert.equal(gEv.completedAt, '2026-10-01T08:00:00.000Z');
  assert.deepEqual({ start: msEv.start, end: msEv.end }, expectedSpan(msEv.completedAt));
  assertNoReminderFields(msEv);
  assertNoReminderFields(gEv);

  const again = store.migrateData(JSON.parse(JSON.stringify(out)), 4);
  assert.deepEqual(again.events, out.events);
});

test('迁移 v2→v4：旧已完成事件补 completedAt；已达成目标生成成就；再次迁移幂等', () => {
  const data = {
    events: [
      { id: 'old-done', title: '旧已完成', start: '2026-12-29T09:00', end: '2026-12-29T10:00', completed: true, createdAt: '2026-12-28T01:00:00.000Z', updatedAt: '2026-12-29T02:00:00.000Z' },
      { id: 'old-done-created-only', title: '只有创建时间', start: '2026-12-29T09:00', end: '2026-12-29T10:00', completed: true, createdAt: '2026-12-27T01:00:00.000Z' },
      { id: 'old-open', title: '未完成', start: '2026-12-29T09:00', end: '2026-12-29T10:00', completed: false, createdAt: '2026-12-27T01:00:00.000Z' },
      { id: 'done-with-time', title: '已有时间', start: '2026-12-29T09:00', end: '2026-12-29T10:00', completed: true, completedAt: '2026-12-20T00:00:00.000Z', createdAt: '2026-12-27T01:00:00.000Z' },
    ],
    goals: [{
      id: 'g1', title: '老目标', done: true, achievedAt: '2026-10-01T08:00:00.000Z',
      milestones: [{ id: 'm1', title: '老里程碑', done: true, doneAt: '2026-09-01T08:00:00.000Z' }],
    }],
    moods: [],
    settings: {},
  };
  const out = store.migrateData(data, 2);
  const byId = Object.fromEntries(out.events.map((e) => [e.id, e]));
  assert.equal(byId['old-done'].completedAt, '2026-12-29T02:00:00.000Z');
  assert.equal(byId['old-done-created-only'].completedAt, '2026-12-27T01:00:00.000Z');
  assert.equal(byId['done-with-time'].completedAt, '2026-12-20T00:00:00.000Z');
  assert.equal('completedAt' in byId['old-open'], false);

  const achievements = out.events.filter((e) => e.achievementKind);
  assert.equal(achievements.length, 2);
  assert.equal(achievements.find((e) => e.achievementKind === 'milestone').completedAt, '2026-09-01T08:00:00.000Z');
  assert.equal(achievements.find((e) => e.achievementKind === 'goal').completedAt, '2026-10-01T08:00:00.000Z');

  const ids = out.events.map((e) => e.id);
  const r = ach.reconcileAchievements(out.events, out.goals, { now: FIXED_NOW });
  assert.equal(r.changed, false);
  assert.deepEqual(out.events.map((e) => e.id), ids);
});

test('HTTP：成就派生/只读/过滤（今日/提醒/搜索/统计）、取消重勾刷新时间、回收站还原与备份 v4', async () => {
  server = await startServer(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await api('GET', '/stats?days=30')).data.total, 0);
    assert.equal((await api('GET', '/reminders')).data.todayQuest.total, 0);

    const g0 = await api('POST', '/goals', { title: '目标A', milestones: [{ title: '里程碑A' }] });
    assert.equal(g0.status, 201);
    const gid = g0.data.id;
    const mid = g0.data.milestones[0].id;
    assert.equal((await api('GET', '/events')).data.some((e) => e.achievementKind), false);

    // 勾选里程碑 → 生成金色成就事件
    const mDone = await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A', done: true });
    assert.equal(mDone.status, 200);
    assert.ok(mDone.data.doneAt);
    let events = (await api('GET', '/events')).data;
    let list = events.filter((e) => e.achievementKind);
    assert.equal(list.length, 1);
    const mEv = list[0];
    assert.equal(mEv.achievementKind, 'milestone');
    assert.equal(mEv.achievementRef, `ms:${gid}:${mid}`);
    assert.equal('achievementRefId' in mEv, false);
    assert.equal(mEv.title, '完成里程碑 · 里程碑A');
    assert.equal(mEv.completed, true);
    assert.equal(mEv.allDay, false);
    assert.equal(mEv.completedAt, mDone.data.doneAt);
    assert.deepEqual({ start: mEv.start, end: mEv.end }, expectedSpan(mEv.completedAt));
    assertNoReminderFields(mEv);

    // 再次 PUT done:true（非 false→true）：doneAt 与成就 id/completedAt 均不变
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A', done: true });
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    assert.equal(events.find((e) => e.achievementKind === 'milestone').id, mEv.id);
    assert.equal(events.find((e) => e.achievementKind === 'milestone').completedAt, mEv.completedAt);

    // 改名同步标题
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: true });
    events = (await api('GET', '/events')).data;
    assert.equal(events.find((e) => e.achievementKind === 'milestone').title, '完成里程碑 · 里程碑A2');

    // 只读保护：改/完成/删除/延期/提醒 一律 400
    const editBody = { title: '篡改', start: mEv.start, end: mEv.end, allDay: false };
    for (const [method, p, body] of [
      ['PUT', `/events/${mEv.id}`, editBody],
      ['PATCH', `/events/${mEv.id}/complete`, { completed: false }],
      ['POST', `/events/${mEv.id}/defer`, { date: todayStr() }],
      ['POST', `/events/${mEv.id}/reminder`, { action: 'snooze', minutes: 10 }],
      ['DELETE', `/events/${mEv.id}`, undefined],
    ]) {
      const r = await api(method, p, body);
      assert.equal(r.status, 400, `${method} ${p}`);
      assert.equal(r.data.error, ach.ACHIEVEMENT_ERROR);
    }
    assert.equal((await api('GET', '/trash')).data.items.some((it) => it.data && it.data.id === mEv.id), false);

    // 搜索、统计、今日进度与提醒队列都不计入成就
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('完成里程碑'))).data.total, 0);
    assert.equal((await api('GET', '/stats?days=30')).data.total, 0);
    const rem0 = (await api('GET', '/reminders')).data;
    assert.equal(rem0.todayQuest.total, 0);
    assert.equal([...(rem0.upcoming || []), ...(rem0.active || [])].some((e) => e.achievementKind), false);

    // 即便脏数据给成就塞了提醒字段，collectReminders 也显式跳过
    store.store.events.push({ id: 'fake-ach-rem', title: '脏成就', achievementKind: 'goal', completed: true, start: new Date(Date.now() - 3600e3).toISOString(), end: new Date().toISOString(), reminderEnabled: true, reminderStatus: 'scheduled', reminderNextAt: Date.now() - 1000 });
    const collected = collectReminders(Date.now());
    assert.equal([...(collected.upcoming || []), ...(collected.active || [])].some((e) => e.id === 'fake-ach-rem'), false);
    store.store.events = store.store.events.filter((e) => e.id !== 'fake-ach-rem');

    // 取消勾选 → 成就删除；再次勾选 → 重新生成（completedAt = 新 doneAt）
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: false });
    events = (await api('GET', '/events')).data;
    assert.equal(events.some((e) => e.achievementKind), false);
    await new Promise((r) => setTimeout(r, 15));
    const mRe = await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: true });
    assert.ok(new Date(mRe.data.doneAt).getTime() > new Date(mEv.completedAt).getTime());
    events = (await api('GET', '/events')).data;
    const mReEv = events.find((e) => e.achievementRef === `ms:${gid}:${mid}`);
    assert.ok(mReEv);
    assert.equal(mReEv.completedAt, mRe.data.doneAt);

    // 达成目标 → 生成目标成就（重复 POST /achieve 不重复生成、不刷新 achievedAt）
    const achieved = await api('POST', `/goals/${gid}/achieve`);
    assert.equal(achieved.status, 200);
    const achievedAgain = await api('POST', `/goals/${gid}/achieve`);
    assert.equal(achievedAgain.data.achievedAt, achieved.data.achievedAt);
    events = (await api('GET', '/events')).data;
    list = events.filter((e) => e.achievementKind);
    assert.equal(list.length, 2);
    const gEv = list.find((e) => e.achievementKind === 'goal');
    assert.equal(gEv.title, '达成目标 · 目标A');
    assert.equal(gEv.achievementRef, `goal:${gid}`);
    assert.equal(gEv.completedAt, achieved.data.achievedAt);
    assert.deepEqual({ start: gEv.start, end: gEv.end }, expectedSpan(gEv.completedAt));

    // 归档到陈列馆仍保留成就
    await api('POST', `/goals/${gid}/archive`, { archived: true });
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 2);

    // 备份导出包含 v4 与 achievementRef，导入往返保留
    const backup = await api('GET', '/backup');
    assert.equal(backup.data.schemaVersion, 4);
    assert.equal(backup.data.data.events.filter((e) => e.achievementKind).length, 2);
    assert.ok(backup.data.data.events.filter((e) => e.achievementKind).every((e) => typeof e.achievementRef === 'string'));
    const reimp = await api('POST', '/backup', backup.data);
    assert.equal(reimp.status, 200);
    assert.equal((await api('GET', '/events')).data.filter((e) => e.achievementKind).length, 2);

    // 删除里程碑 → 只剩目标成就
    await api('DELETE', `/goals/${gid}/milestones/${mid}`);
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    assert.equal(events.find((e) => e.achievementKind).achievementKind, 'goal');

    // 删除目标 → 级联删除全部成就；从回收站还原目标 → 按原 doneAt/achievedAt 重建（不残留双份）
    const del = await api('DELETE', `/goals/${gid}`);
    assert.equal(del.status, 200);
    assert.equal((await api('GET', '/events')).data.some((e) => e.achievementKind), false);
    const restored = await api('POST', `/trash/${del.data.trashId}/restore`);
    assert.equal(restored.status, 200);
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    const gBack = events.find((e) => e.achievementKind === 'goal');
    assert.equal(gBack.achievementRef, `goal:${gid}`);
    assert.equal(gBack.completedAt, achieved.data.achievedAt);

    // 普通事件的 completedAt：完成写入、取消删除、再次完成刷新
    const today = todayStr();
    const created = await api('POST', '/events', { title: '写周报', start: `${today}T09:00`, end: `${today}T10:00` });
    assert.equal(created.status, 201);
    const eid = created.data.event.id;
    assert.equal('completedAt' in created.data.event, false);
    const c1 = await api('PATCH', `/events/${eid}/complete`, { completed: true });
    assert.equal(c1.status, 200);
    assert.ok(!Number.isNaN(new Date(c1.data.event.completedAt).getTime()));
    const st = (await api('GET', '/stats?days=30')).data;
    assert.equal(st.total, 1);
    assert.equal(st.completed, 1);
    assert.equal((await api('GET', '/reminders')).data.todayQuest.total, 1);
    const c2 = await api('PATCH', `/events/${eid}/complete`, { completed: false });
    assert.equal('completedAt' in c2.data.event, false);
    const c3 = await api('PATCH', `/events/${eid}/complete`, { completed: true });
    assert.ok(c3.data.event.completedAt);
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('写周报'))).data.total, 1);
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('达成目标'))).data.total, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test.after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

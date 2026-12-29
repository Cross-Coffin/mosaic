// v1.4.0 成就拼图：派生成就对账、completedAt、v3 迁移与各处过滤/只读保护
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

const FIXED_NOW = '2026-05-01T00:00:00.000Z';

test('对账（纯函数）：已达成里程碑/目标生成只读金色事件，重复对账幂等，改名/取消/删除同步', () => {
  const goals = [{
    id: 'g1', title: '跑完半马', done: true, achievedAt: '2026-04-01T12:00:00',
    milestones: [
      { id: 'm1', title: '跑进 10 公里', done: true, doneAt: '2026-03-01T10:00:00' },
      { id: 'm2', title: '还没完成', done: false, doneAt: '2026-03-02T10:00:00' },
    ],
  }, {
    id: 'g2', title: '未达成目标', done: false,
    milestones: [{ id: 'm3', title: '进行中', done: false }],
  }];
  const events = [];
  const r1 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(r1.added, 2);
  assert.equal(r1.changed, true);
  // 未完成的目标和里程碑不生成成就；done=false 的 m2 即使带 doneAt 也不算
  assert.deepEqual(events.map((e) => e.achievementKind), ['milestone', 'goal']);
  const milestoneEv = events.find((e) => e.achievementRefId === 'm1');
  const goalEv = events.find((e) => e.achievementRefId === 'g1');
  assert.ok(milestoneEv && goalEv);
  assert.equal(milestoneEv.title, '里程碑达成 · 跑进 10 公里');
  assert.equal(goalEv.title, '目标达成 · 跑完半马');
  for (const ev of events) {
    assert.equal(ev.completed, true);
    assert.ok(['milestone', 'goal'].includes(ev.achievementKind));
    assert.equal(ev.allDay, true);
    assert.equal(ev.reminderEnabled, false);
    assert.equal(ev.reminderStatus, 'off');
    assert.equal(ev.reminderNextAt, null);
    assert.equal(ev.reminderTracks, null);
    assert.equal(ev.achievementRefId, ev.achievementKind === 'goal' ? 'g1' : 'm1');
  }
  assert.equal(milestoneEv.completedAt, '2026-03-01T10:00:00');
  assert.equal(milestoneEv.start, `${ach.localDayOf('2026-03-01T10:00:00')}T00:00`);
  assert.equal(milestoneEv.end, `${ach.localDayOf('2026-03-01T10:00:00')}T23:59`);
  assert.equal(goalEv.completedAt, '2026-04-01T12:00:00');

  // 再次对账：不新增、不修改
  const ids = events.map((e) => e.id);
  const r2 = ach.reconcileAchievements(events, goals, { now: '2026-05-02T00:00:00.000Z' });
  assert.equal(r2.changed, false);
  assert.equal(r2.added + r2.updated + r2.removed, 0);
  assert.deepEqual(events.map((e) => e.id), ids);

  // 改名：同一条记录只更新标题，不换 id
  goals[0].milestones[0].title = '跑进 10 公里（改）';
  const r3 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(r3.updated, 1);
  assert.equal(events.find((e) => e.achievementRefId === 'm1').id, ids[0]);
  assert.equal(events.find((e) => e.achievementRefId === 'm1').title, '里程碑达成 · 跑进 10 公里（改）');

  // 取消完成：成就事件消失
  goals[0].milestones[0].done = false;
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.some((e) => e.achievementRefId === 'm1'), false);
  assert.equal(events.length, 1);

  // 目标取消达成 + 删除整个目标：对应成就消失
  goals[0].done = false;
  ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.length, 0);
  goals.shift();
  const r4 = ach.reconcileAchievements(events, goals, { now: FIXED_NOW });
  assert.equal(events.length, 0);
  assert.equal(r4.changed, false);
});

test('对账：重复/非法的派生记录被清理，来源时间缺失时沿用已有成就时间保持稳定', () => {
  const goals = [{ id: 'g', title: 'T', done: true }]; // 无任何时间字段
  const stale = [
    { id: 'dup1', title: '重复', achievementKind: 'goal', achievementRefId: 'g', completed: true, completedAt: '2026-01-02T03:00:00.000Z', start: '2026-01-02T00:00', end: '2026-01-02T23:59' },
    { id: 'dup2', title: '重复2', achievementKind: 'goal', achievementRefId: 'g', completed: true, completedAt: '2026-01-03T03:00:00.000Z', start: '2026-01-03T00:00', end: '2026-01-03T23:59' },
    { id: 'bad', title: '非法', achievementKind: 'weird', achievementRefId: 'x', completed: true },
  ];
  const events = stale.slice();
  const r = ach.reconcileAchievements(events, goals, { now: '2026-06-01T00:00:00.000Z' });
  assert.equal(r.removed, 2);
  assert.equal(r.added, 0);
  assert.equal(r.updated, 1);
  const kept = events.find((e) => e.id === 'dup1');
  assert.ok(kept);
  assert.equal(events.length, 1);
  assert.equal(kept.title, '目标达成 · T');
  // 来源没有时间 → 沿用已有 completedAt，不跳到 now
  assert.equal(kept.completedAt, '2026-01-02T03:00:00.000Z');
  const r2 = ach.reconcileAchievements(events, goals, { now: '2026-07-01T00:00:00.000Z' });
  assert.equal(r2.changed, false);
  assert.equal(kept.completedAt, '2026-01-02T03:00:00.000Z');
});

test('迁移 v2→v3：旧已完成事件补 completedAt；已达成目标生成成就；再次迁移幂等', () => {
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

  // 完成日取 updatedAt（缺失时回退 createdAt）；已有 completedAt 不覆盖；未完成不补
  assert.equal(byId['old-done'].completedAt, '2026-12-29T02:00:00.000Z');
  assert.equal(byId['old-done-created-only'].completedAt, '2026-12-27T01:00:00.000Z');
  assert.equal(byId['done-with-time'].completedAt, '2026-12-20T00:00:00.000Z');
  assert.equal('completedAt' in byId['old-open'], false);
  assert.equal(byId['old-done'].updatedAt, '2026-12-29T02:00:00.000Z');

  // 已达成目标派生成就（带来源时间）
  const achievements = out.events.filter((e) => e.achievementKind);
  assert.equal(achievements.length, 2);
  assert.equal(achievements.find((e) => e.achievementKind === 'milestone').completedAt, '2026-09-01T08:00:00.000Z');
  assert.equal(achievements.find((e) => e.achievementKind === 'goal').completedAt, '2026-10-01T08:00:00.000Z');

  // 再次对账：幂等
  const ids = out.events.map((e) => e.id);
  const r = ach.reconcileAchievements(out.events, out.goals, { now: FIXED_NOW });
  assert.equal(r.changed, false);
  assert.deepEqual(out.events.map((e) => e.id), ids);
  assert.equal(out.events.filter((e) => e.achievementKind).length, 2);
});

test('HTTP：目标/里程碑操作派生、过滤与只读保护、回收站恢复与备份', async () => {
  server = await startServer(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
  try {
    // 初始为空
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
    assert.equal(mEv.achievementRefId, mid);
    assert.equal(mEv.title, '里程碑达成 · 里程碑A');
    assert.equal(mEv.completed, true);
    assert.equal(mEv.completedAt, mDone.data.doneAt);
    assert.equal(mEv.reminderEnabled, false);

    // 再次勾选（幂等）不换 id；改名同步标题
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A', done: true });
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    assert.equal(events.find((e) => e.achievementKind === 'milestone').id, mEv.id);
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: true });
    events = (await api('GET', '/events')).data;
    const renamed = events.find((e) => e.achievementKind === 'milestone');
    assert.equal(renamed.id, mEv.id);
    assert.equal(renamed.title, '里程碑达成 · 里程碑A2');

    // 只读保护：改/完成/删除/延期/提醒 一律 400 + 固定文案
    const editBody = { title: '篡改', start: mEv.start, end: mEv.end, allDay: true };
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
    // 原记录原封不动，也没进回收站
    const afterAttempts = (await api('GET', '/events')).data.find((e) => e.id === mEv.id);
    assert.equal(afterAttempts.title, '里程碑达成 · 里程碑A2');
    assert.equal(afterAttempts.completed, true);
    assert.equal((await api('GET', '/trash')).data.items.some((it) => it.data && it.data.id === mEv.id), false);

    // 搜索、统计、今日/提醒进度都不计入成就
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('里程碑达成'))).data.total, 0);
    assert.equal((await api('GET', '/stats?days=30')).data.total, 0);
    assert.equal((await api('GET', '/reminders')).data.todayQuest.total, 0);

    // 取消勾选 → 成就消失
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: false });
    events = (await api('GET', '/events')).data;
    assert.equal(events.some((e) => e.achievementKind), false);

    // 再次勾选，再达成目标 → 两条成就
    await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '里程碑A2', done: true });
    const achieved = await api('POST', `/goals/${gid}/achieve`);
    assert.equal(achieved.status, 200);
    events = (await api('GET', '/events')).data;
    list = events.filter((e) => e.achievementKind);
    assert.equal(list.length, 2);
    const gEv = list.find((e) => e.achievementKind === 'goal');
    assert.equal(gEv.title, '目标达成 · 目标A');
    assert.equal(gEv.completedAt, achieved.data.achievedAt);
    assert.equal(gEv.achievementRefId, gid);

    // 归档到陈列馆仍保留成就
    await api('POST', `/goals/${gid}/archive`, { archived: true });
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 2);

    // 备份导出包含 v3 与派生成就（可再次导入）
    const backup = await api('GET', '/backup');
    assert.equal(backup.data.schemaVersion, 3);
    assert.equal(backup.data.data.events.filter((e) => e.achievementKind).length, 2);

    // 删除里程碑 → 只剩目标成就
    await api('DELETE', `/goals/${gid}/milestones/${mid}`);
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    assert.equal(events.find((e) => e.achievementKind).achievementKind, 'goal');

    // 删除目标 → 全部成就消失；从回收站恢复目标 → 按当前目标状态重新派生
    const del = await api('DELETE', `/goals/${gid}`);
    assert.equal(del.status, 200);
    events = (await api('GET', '/events')).data;
    assert.equal(events.some((e) => e.achievementKind), false);
    const restored = await api('POST', `/trash/${del.data.trashId}/restore`);
    assert.equal(restored.status, 200);
    events = (await api('GET', '/events')).data;
    assert.equal(events.filter((e) => e.achievementKind).length, 1);
    assert.equal(events.find((e) => e.achievementKind).achievementKind, 'goal');

    // 普通事件的 completedAt：完成写入、取消删除、再次完成刷新
    const today = todayStr();
    const created = await api('POST', '/events', { title: '写周报', start: `${today}T09:00`, end: `${today}T10:00` });
    assert.equal(created.status, 201);
    const eid = created.data.event.id;
    assert.equal('completedAt' in created.data.event, false);
    const c1 = await api('PATCH', `/events/${eid}/complete`, { completed: true });
    assert.equal(c1.status, 200);
    assert.equal(typeof c1.data.event.completedAt, 'string');
    assert.ok(!Number.isNaN(new Date(c1.data.event.completedAt).getTime()));
    // 统计/提醒恢复正常计数：目标成就仍不计入
    const st = (await api('GET', '/stats?days=30')).data;
    assert.equal(st.total, 1);
    assert.equal(st.completed, 1);
    const rem = (await api('GET', '/reminders')).data.todayQuest;
    assert.equal(rem.total, 1);
    assert.equal(rem.done, 1);
    const c2 = await api('PATCH', `/events/${eid}/complete`, { completed: false });
    assert.equal('completedAt' in c2.data.event, false);
    const c3 = await api('PATCH', `/events/${eid}/complete`, { completed: true });
    assert.ok(c3.data.event.completedAt);
    // 搜索能搜到普通事件但仍搜不到成就
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('写周报'))).data.total, 1);
    assert.equal((await api('GET', '/search?q=' + encodeURIComponent('目标达成'))).data.total, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test.after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

// v1.2.0 端到端测试：回收站、搜索、统计范围/时长/情绪关联、设置界面偏好、提醒 missed 窗口
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-feat-test-'));
process.env.MOSAIC_DATA_DIR = dataDir;
const { startServer } = require('../server.js');
const store = require('../server/store');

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

const pad = (n) => String(n).padStart(2, '0');
function dayStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test.before(async () => {
  server = await startServer(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('回收站：删除日程进入回收站 → 恢复 → 再删彻底清除', async () => {
  const created = await api('POST', '/events', { title: '待删日程', start: `${dayStr(1)}T09:00`, end: `${dayStr(1)}T10:00` });
  assert.equal(created.status, 201);
  const id = created.data.event.id;

  const del = await api('DELETE', `/events/${id}`);
  assert.equal(del.status, 200);
  assert.ok(del.data.trashId);
  assert.equal((await api('GET', '/events')).data.some((e) => e.id === id), false);

  let trash = await api('GET', '/trash');
  assert.equal(trash.status, 200);
  assert.equal(trash.data.retentionDays, 30);
  const item = trash.data.items.find((it) => it.id === del.data.trashId);
  assert.ok(item);
  assert.equal(item.type, 'event');
  assert.equal(item.label, '待删日程');
  assert.equal(item.data.id, id);

  const restored = await api('POST', `/trash/${del.data.trashId}/restore`);
  assert.equal(restored.status, 200);
  assert.equal(restored.data.ok, true);
  assert.equal(restored.data.type, 'event');
  assert.equal(restored.data.item.id, id);
  assert.equal((await api('GET', '/events')).data.some((e) => e.id === id), true);
  trash = await api('GET', '/trash');
  assert.equal(trash.data.items.some((it) => it.id === del.data.trashId), false);

  // 已恢复的条目不能重复恢复
  assert.equal((await api('POST', `/trash/${del.data.trashId}/restore`)).status, 404);

  // 再删一次，然后彻底清除
  const del2 = await api('DELETE', `/events/${id}`);
  assert.equal(del2.status, 200);
  const purge = await api('DELETE', `/trash/${del2.data.trashId}`);
  assert.equal(purge.status, 200);
  assert.equal((await api('DELETE', `/trash/${del2.data.trashId}`)).status, 404);
  assert.equal((await api('GET', '/events')).data.some((e) => e.id === id), false);
});

test('回收站：目标与情绪同样可恢复；清空回收站', async () => {
  const g = await api('POST', '/goals', { title: '待删目标', milestones: [{ title: '第一步' }] });
  const goalId = g.data.id;
  const gd = await api('DELETE', `/goals/${goalId}`);
  assert.equal(gd.status, 200);
  assert.equal((await api('GET', '/goals')).data.some((x) => x.id === goalId), false);

  const m = await api('POST', '/moods', { mood: 'happy', note: '待删情绪', date: dayStr(-3), time: '10:00' });
  const moodId = m.data.id;
  const md = await api('DELETE', `/moods/${moodId}`);
  assert.equal(md.status, 200);
  assert.equal((await api('GET', '/moods')).data.some((x) => x.id === moodId), false);

  let trash = await api('GET', '/trash');
  const gItem = trash.data.items.find((it) => it.id === gd.data.trashId);
  const mItem = trash.data.items.find((it) => it.id === md.data.trashId);
  assert.equal(gItem.type, 'goal');
  assert.equal(gItem.label, '待删目标');
  assert.equal(mItem.type, 'mood');
  assert.equal(mItem.label, '待删情绪');

  // 目标恢复后里程碑保留
  const restoreG = await api('POST', `/trash/${gd.data.trashId}/restore`);
  assert.equal(restoreG.status, 200);
  const goalBack = (await api('GET', '/goals')).data.find((x) => x.id === goalId);
  assert.ok(goalBack);
  assert.equal(goalBack.milestones[0].title, '第一步');

  // 恢复情绪
  const restoreM = await api('POST', `/trash/${md.data.trashId}/restore`);
  assert.equal(restoreM.status, 200);
  assert.equal((await api('GET', '/moods')).data.some((x) => x.id === moodId), true);

  // 清空
  await api('DELETE', `/moods/${moodId}`);
  const cleared = await api('DELETE', '/trash');
  assert.equal(cleared.status, 200);
  assert.ok(cleared.data.cleared >= 1);
  trash = await api('GET', '/trash');
  assert.equal(trash.data.items.length, 0);
});

test('回收站：超过 30 天保留期的条目在读取时自动清理', async () => {
  const created = await api('POST', '/events', { title: '会过期的条目', start: `${dayStr(1)}T11:00`, end: `${dayStr(1)}T12:00` });
  const del = await api('DELETE', `/events/${created.data.event.id}`);
  assert.ok(del.data.trashId);
  // 直接改写内存里的过期时间（等价于放置了 30 天）
  const t = store.store.trash.find((it) => it.id === del.data.trashId);
  assert.ok(t);
  t.expiresAt = '2000-01-01T00:00:00.000Z';
  const trash = await api('GET', '/trash');
  assert.equal(trash.data.items.some((it) => it.id === del.data.trashId), false);
  // 清理已落盘
  const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, 'trash.json'), 'utf8'));
  assert.equal(onDisk.some((it) => it.id === del.data.trashId), false);
});

test('全局搜索：跨日程 / 目标 / 里程碑 / 情绪，忽略大小写，limit 生效', async () => {
  await api('POST', '/events', { title: 'Alpha 项目周会', location: '会议室 A', start: `${dayStr(-1)}T09:00`, end: `${dayStr(-1)}T10:00` });
  await api('POST', '/goals', { title: 'Alpha 发布', milestones: [{ title: '整理文档' }] });
  await api('POST', '/goals', { title: '无关目标', milestones: [{ title: 'Alpha 里程碑' }] });
  await api('POST', '/moods', { mood: 'happy', note: 'alpha 心情不错', date: dayStr(-1), time: '21:00' });

  const r = await api('GET', '/search?q=alpha');
  assert.equal(r.status, 200);
  assert.equal(r.data.query, 'alpha');
  const types = new Set(r.data.items.map((it) => it.type));
  assert.equal(types.has('event'), true);
  assert.equal(types.has('goal'), true);
  assert.equal(types.has('mood'), true);
  assert.ok(r.data.total >= 4);
  const evItem = r.data.items.find((it) => it.type === 'event');
  assert.equal(evItem.title, 'Alpha 项目周会');
  assert.match(evItem.subtitle, /会议室 A/);
  // 里程碑命中时返回所属目标
  assert.ok(r.data.items.some((it) => it.type === 'goal' && it.title === '无关目标'));

  // 按地点也能搜到
  const byLoc = await api('GET', '/search?q=' + encodeURIComponent('会议室'));
  assert.ok(byLoc.data.items.some((it) => it.title === 'Alpha 项目周会'));

  // limit
  const lim = await api('GET', '/search?q=alpha&limit=2');
  assert.equal(lim.data.items.length, 2);
  assert.ok(lim.data.total >= 4);

  // 空查询 / 无结果
  const empty = await api('GET', '/search?q=');
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.data.items, []);
  const none = await api('GET', '/search?q=' + encodeURIComponent('肯定搜不到的词xyz'));
  assert.equal(none.data.total, 0);
});

test('统计：时间范围过滤、每日趋势、类型完成时长、情绪关联', async () => {
  const before7 = (await api('GET', '/stats?days=7')).data;
  const beforeAll = (await api('GET', '/stats?days=0')).data;
  assert.equal(before7.daily.length, 7);
  assert.equal(before7.daily[6].date, dayStr(0));
  assert.equal(beforeAll.daily.length, 30);

  const today = dayStr(0);
  const todayEv = await api('POST', '/events', {
    title: '今日深度工作', type: 'work', important: true, urgent: true,
    start: `${today}T09:00`, end: `${today}T10:00`,
  });
  await api('PATCH', `/events/${todayEv.data.event.id}/complete`, { completed: true });

  const oldDay = dayStr(-10);
  await api('POST', '/events', {
    title: '十天前的学习', type: 'study', start: `${oldDay}T09:00`, end: `${oldDay}T10:30`,
  });

  const s7 = (await api('GET', '/stats?days=7')).data;
  assert.equal(s7.days, 7);
  assert.equal(s7.total, before7.total + 1);
  assert.equal(s7.completed, before7.completed + 1);
  assert.equal(s7.plannedMinutes, before7.plannedMinutes + 60);
  assert.equal(s7.completedMinutes, before7.completedMinutes + 60);
  assert.equal(s7.typeCompletedDuration.work, (before7.typeCompletedDuration.work || 0) + 60);
  assert.equal(s7.byQuadrant.q1, before7.byQuadrant.q1 + 1);
  assert.equal(s7.daily[6].total, before7.daily[6].total + 1);
  assert.equal(s7.daily[6].completed, before7.daily[6].completed + 1);
  assert.equal(s7.byType.study, before7.byType.study);

  const sAll = (await api('GET', '/stats?days=0')).data;
  assert.equal(sAll.days, 0);
  assert.equal(sAll.from, null);
  assert.equal(sAll.total, beforeAll.total + 2);
  assert.equal(sAll.byType.study, (beforeAll.byType.study || 0) + 1);
  assert.equal(sAll.daily.length, 30);

  // 情绪与完成率：今天打卡 calm，今天 1 个日程且已完成 → 100%
  await api('POST', '/moods', { mood: 'calm', note: '统计用心情', date: today, time: '20:00' });
  const sMood = (await api('GET', '/stats?days=7')).data;
  assert.equal(sMood.moodCounts.calm, 1);
  const g = sMood.moodCompletion.find((x) => x.mood === 'calm');
  assert.ok(g);
  assert.equal(g.days, 1);
  assert.ok(g.events >= 1);
  assert.equal(g.completionRate, 100);
  assert.equal(g.score, 4);
  assert.equal(sMood.moodTrend.some((x) => x.date === today && x.mood === 'calm'), true);
});

test('设置界面偏好：ui 持久化、部分更新合并、非法值被清洗', async () => {
  let r = await api('PUT', '/settings', { ui: { sidebarWidth: 300, alarmVolume: 40 } });
  assert.equal(r.status, 200);
  assert.equal(r.data.ui.sidebarWidth, 300);
  assert.equal(r.data.ui.alarmVolume, 40);
  assert.equal(r.data.ui.achievementVolume, null);

  // 只传一个字段，其它字段保留
  r = await api('PUT', '/settings', { ui: { lastEventType: 'work' } });
  assert.equal(r.data.ui.sidebarWidth, 300);
  assert.equal(r.data.ui.alarmVolume, 40);
  assert.equal(r.data.ui.lastEventType, 'work');

  // 非法值被忽略，保留原值；未知字段被丢弃
  r = await api('PUT', '/settings', { ui: { alarmVolume: 900, sidebarWidth: 'wide', evil: true } });
  assert.equal(r.data.ui.alarmVolume, 40);
  assert.equal(r.data.ui.sidebarWidth, 300);
  assert.equal(r.data.ui.evil, undefined);

  // 不传 ui 时保持原值；其它设置更新不影响 ui
  r = await api('PUT', '/settings', { userName: '界面测试' });
  assert.equal(r.data.ui.sidebarWidth, 300);
  assert.equal(r.data.userName, '界面测试');

  // 落盘并在 GET 中返回
  const g = await api('GET', '/settings');
  assert.equal(g.data.ui.sidebarWidth, 300);
  assert.equal(g.data.ui.lastEventType, 'work');
  const disk = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8'));
  assert.equal(disk.ui.sidebarWidth, 300);
});

test('提醒：错过窗口（>10 分钟）标记 missed 不再响铃，窗口内仍正常触发', async () => {
  const reminders = require('../server/reminders');
  const NOW = Date.now();
  const baseEv = {
    completed: false, allDay: false, type: 'other', important: false, urgent: false,
    reminderEnabled: true, reminderMinutes: 10, reminderTracks: null,
    start: `${dayStr(-1)}T09:00`, end: `${dayStr(-1)}T10:00`,
  };
  store.store.events.push(
    Object.assign({}, baseEv, { id: 'miss-1', title: '错过的提醒', reminderStatus: 'scheduled', reminderNextAt: NOW - 11 * 60000 }),
    Object.assign({}, baseEv, { id: 'ring-1', title: '窗口内的提醒', reminderStatus: 'scheduled', reminderNextAt: NOW - 5 * 60000 })
  );
  const out = reminders.collectReminders(NOW);
  const missed = store.store.events.find((e) => e.id === 'miss-1');
  assert.equal(missed.reminderStatus, 'missed');
  assert.equal(missed.reminderNextAt, null);
  assert.equal(out.active.some((a) => a.id === 'miss-1'), false);
  assert.equal(out.upcoming.some((u) => u.id === 'miss-1'), false);
  const ringing = store.store.events.find((e) => e.id === 'ring-1');
  assert.equal(ringing.reminderStatus, 'ringing');
  assert.equal(out.active.some((a) => a.id === 'ring-1'), true);
  assert.equal(out.config.missGraceMin, 10);
  // 清理，避免影响其它测试
  store.store.events = store.store.events.filter((e) => e.id !== 'miss-1' && e.id !== 'ring-1');
  store.persist('events');
});

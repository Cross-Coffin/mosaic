// v1.7 回归测试：P1/P2 修复（提醒复活、目标整表原子保存、情绪分值、健康摘要）
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-v17-test-'));
process.env.MOSAIC_DATA_DIR = dataDir;
const { startServer } = require('../server.js');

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

function dayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test.before(async () => {
  server = await startServer(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('P1 提醒复活：取消完成后按原提前量重新排程；再次完成仍会停止', async () => {
  const day = dayStr(1);
  const created = await api('POST', '/events', {
    title: '复活的提醒', start: `${day}T09:00`, end: `${day}T10:00`,
    reminderEnabled: true, reminderMinutes: 10,
  });
  assert.equal(created.status, 201);
  const id = created.data.event.id;
  assert.equal(created.data.event.reminderStatus, 'scheduled');

  const done = await api('PATCH', `/events/${id}/complete`, { completed: true });
  assert.equal(done.status, 200);
  assert.equal(done.data.event.reminderStatus, 'stopped');
  assert.equal(done.data.event.reminderNextAt, null);

  const undone = await api('PATCH', `/events/${id}/complete`, { completed: false });
  assert.equal(undone.status, 200);
  assert.equal(undone.data.event.completed, false);
  assert.equal(undone.data.event.completedAt, undefined);
  assert.equal(undone.data.event.reminderStatus, 'scheduled');
  assert.equal(undone.data.event.reminderNextAt, new Date(`${day}T09:00`).getTime() - 10 * 60000);

  // 落盘检查：再完成一次并重新读取，状态仍是 stopped
  await api('PATCH', `/events/${id}/complete`, { completed: true });
  const list = await api('GET', '/events');
  const saved = list.data.find((e) => e.id === id);
  assert.equal(saved.reminderStatus, 'stopped');
  assert.equal(saved.reminderNextAt, null);
});

test('P1 提醒复活：跨天事件两条轨道分别恢复，关闭的轨道保持 off', async () => {
  const day = dayStr(1);
  const day2 = dayStr(2);
  const created = await api('POST', '/events', {
    title: '跨天双轨', start: `${day}T09:00`, end: `${day2}T10:00`,
    reminderTracks: { start: { enabled: true, minutes: 10 }, due: { enabled: true, minutes: 60 } },
  });
  assert.equal(created.status, 201);
  const id = created.data.event.id;
  assert.equal(created.data.event.reminderTracks.start.status, 'scheduled');
  assert.equal(created.data.event.reminderTracks.due.status, 'scheduled');

  const done = await api('PATCH', `/events/${id}/complete`, { completed: true });
  assert.equal(done.data.event.reminderTracks.start.status, 'stopped');
  assert.equal(done.data.event.reminderTracks.due.status, 'stopped');

  const undone = await api('PATCH', `/events/${id}/complete`, { completed: false });
  assert.equal(undone.data.event.reminderTracks.start.status, 'scheduled');
  assert.equal(undone.data.event.reminderTracks.due.status, 'scheduled');
  assert.equal(undone.data.event.reminderTracks.start.nextAt, new Date(`${day}T09:00`).getTime() - 10 * 60000);
  assert.equal(undone.data.event.reminderTracks.due.nextAt, new Date(`${day2}T10:00`).getTime() - 60 * 60000);

  // 关闭一条轨后重新完成 → 取消完成：关闭的轨道不能复活
  const offDue = await api('PUT', `/events/${id}`, {
    title: '跨天双轨', start: `${day}T09:00`, end: `${day2}T10:00`,
    reminderTracks: { start: { enabled: true, minutes: 10 }, due: { enabled: false, minutes: 60 } },
  });
  assert.equal(offDue.status, 200);
  assert.equal(offDue.data.event.reminderTracks.due.status, 'off');
  await api('PATCH', `/events/${id}/complete`, { completed: true });
  const undone2 = await api('PATCH', `/events/${id}/complete`, { completed: false });
  assert.equal(undone2.data.event.reminderTracks.start.status, 'scheduled');
  assert.equal(undone2.data.event.reminderTracks.due.status, 'off');
});

test('P1 目标整表保存：一次 PUT 完成改名 / 新增 / 删除里程碑，保留完成态与 due', async () => {
  const created = await api('POST', '/goals', {
    title: '原子保存', milestones: [{ title: 'A', due: '2026-12-31' }, { title: 'B' }],
  });
  assert.equal(created.status, 201);
  const goal = created.data.goal || created.data;
  const [a, b] = goal.milestones;
  const done = await api('PUT', `/goals/${goal.id}/milestones/${a.id}`, { done: true });
  assert.equal(done.status, 200);

  const put = await api('PUT', `/goals/${goal.id}`, {
    title: '原子保存 · 改', description: '整表提交', deadline: '2027-01-31', type: 'short',
    milestones: [{ id: a.id, title: 'A 改名' }, { title: 'C 新增' }],
  });
  assert.equal(put.status, 200);
  const g = put.data.goal || put.data;
  assert.equal(g.title, '原子保存 · 改');
  assert.equal(g.description, '整表提交');
  assert.equal(g.deadline, '2027-01-31');
  assert.equal(g.type, 'short');
  assert.deepEqual(g.milestones.map((m) => m.title), ['A 改名', 'C 新增']);
  assert.equal(g.milestones[0].id, a.id);
  assert.equal(g.milestones[0].done, true);
  assert.equal(g.milestones[0].due, '2026-12-31');
  assert.equal(g.milestones[0].doneAt, done.data.doneAt);
  assert.equal(g.milestones[1].done, false);
  assert.ok(!g.milestones.some((m) => m.id === b.id));
});

test('P1 目标整表保存：任一里程碑非法 / 重复时整个请求 400，目标与里程碑都不变', async () => {
  const created = await api('POST', '/goals', { title: '原目标', milestones: [{ title: 'M1' }] });
  const goal = created.data.goal || created.data;
  const m1 = goal.milestones[0];

  const bad = await api('PUT', `/goals/${goal.id}`, {
    title: '不该生效的新标题', milestones: [{ id: m1.id, title: 'M1 改' }, { title: '   ' }],
  });
  assert.equal(bad.status, 400);

  const dup = await api('PUT', `/goals/${goal.id}`, {
    title: '不该生效的新标题 2', milestones: [{ id: m1.id, title: 'X' }, { id: m1.id, title: 'Y' }],
  });
  assert.equal(dup.status, 400);

  const list = await api('GET', '/goals');
  const g = (list.data.goals || list.data).find((x) => x.id === goal.id);
  assert.equal(g.title, '原目标');
  assert.deepEqual(g.milestones.map((m) => m.title), ['M1']);
  assert.equal(g.milestones[0].id, m1.id);
});

test('P2 情绪分值：other 记 null（不计 0 分），已知情绪仍按分值表', async () => {
  const today = dayStr(0);
  const ev = await api('POST', '/events', { title: '今日日程', start: `${today}T00:00`, end: `${today}T00:30`, type: 'work' });
  assert.equal(ev.status, 201);
  const m2 = await api('POST', '/moods', { date: today, mood: 'other', extra: 'excited', note: '' });
  assert.equal(m2.status, 201);

  const stats = await api('GET', '/stats?days=7');
  assert.equal(stats.status, 200);
  const list = stats.data.moodCompletion || [];
  // 当天只有 other → other 组存在，且分值必须是 null
  const other = list.find((x) => x.mood === 'other');
  assert.ok(other, 'other 情绪应出现在情绪关联里');
  assert.equal(other.score, null);
  assert.equal(other.days, 1);

  // 只记 happy 的一天：score 仍为 5
  const day2 = dayStr(-1);
  await api('POST', '/events', { title: '昨日日程', start: `${day2}T00:00`, end: `${day2}T00:30`, type: 'work' });
  await api('POST', '/moods', { date: day2, mood: 'happy', note: '' });
  const stats2 = await api('GET', '/stats?days=7');
  const happy = (stats2.data.moodCompletion || []).find((x) => x.mood === 'happy');
  assert.ok(happy);
  assert.equal(happy.score, 5);
});

test('P2 健康摘要：/api/health 带 dataHealth，正常时无锁定、非只读', async () => {
  const res = await api('GET', '/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.readOnly, false);
  assert.equal(res.data.readOnlyReason, null);
  assert.equal(res.data.dataHealth.schemaVersion, res.data.schemaVersion);
  assert.deepEqual(res.data.dataHealth.locked, []);
});

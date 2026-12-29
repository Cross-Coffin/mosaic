// 端到端 API 测试：起真实 HTTP 服务（临时数据目录），验证 CRUD 基线 + 导出/导入恢复
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-api-test-'));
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

test.before(async () => {
  server = await startServer(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('基线：事件 / 目标 / 情绪 / 设置 CRUD 正常，数据落到临时目录', async () => {
  const created = await api('POST', '/events', {
    title: '周会', start: '2026-12-30T09:00', end: '2026-12-30T10:00',
    important: true, urgent: false, reminderEnabled: true, reminderMinutes: 10,
  });
  assert.equal(created.status, 201);
  const evId = created.data.event.id;
  assert.equal(created.data.event.reminderEnabled, true);
  assert.equal(created.data.event.reminderStatus, 'scheduled');

  const patched = await api('PATCH', `/events/${evId}/complete`, { completed: true });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.event.completed, true);

  const goal = await api('POST', '/goals', { title: '完成迁移', milestones: [{ title: '写测试' }] });
  assert.equal(goal.status, 201);
  const goalId = goal.data.goal ? goal.data.goal.id : goal.data.id;
  assert.ok(goalId);

  const mood = await api('POST', '/moods', { mood: 'happy', note: '顺利', date: '2026-12-29', time: '21:00' });
  assert.equal(mood.status, 201);

  const settings = await api('PUT', '/settings', { userName: '测试者' });
  assert.equal(settings.status, 200);
  assert.equal(settings.data.userName, '测试者');

  // 数据确实写进了临时目录，而不是项目 data/
  const eventsOnDisk = JSON.parse(fs.readFileSync(path.join(dataDir, 'events.json'), 'utf8'));
  assert.equal(eventsOnDisk.length, 1);
  assert.ok(fs.existsSync(path.join(dataDir, 'meta.json')));
  assert.ok(fs.existsSync(path.join(dataDir, 'events.json.bak')));
});

test('导出：GET /api/backup 返回完整备份包，含 format / schemaVersion / data', async () => {
  const res = await api('GET', '/backup');
  assert.equal(res.status, 200);
  assert.equal(res.data.format, 'mosaic-backup');
  assert.equal(res.data.schemaVersion, 2);
  assert.equal(typeof res.data.exportedAt, 'string');
  assert.ok(!Number.isNaN(Date.parse(res.data.exportedAt)));
  assert.deepEqual(res.data.warnings, []);
  assert.equal(res.data.data.events.length, 1);
  assert.equal(res.data.data.goals.length, 1);
  assert.equal(res.data.data.moods.length, 1);
  assert.equal(res.data.data.settings.userName, '测试者');
});

test('导入恢复：校验失败不改数据；合法备份整库替换并保留导入前快照', async () => {
  // 先记下当前状态
  const before = (await api('GET', '/backup')).data;
  const eventCountBefore = before.data.events.length;

  // 1) 非备份文件 → 400
  let r = await api('POST', '/backup', { hello: 'world' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /不是 Mosaic 备份文件/);

  // 2) 未来版本 → 400
  r = await api('POST', '/backup', Object.assign({}, before, { schemaVersion: 99 }));
  assert.equal(r.status, 400);
  assert.match(r.data.error, /更高版本/);

  // 3) 缺列表 → 400
  r = await api('POST', '/backup', { format: 'mosaic-backup', schemaVersion: 1, data: { events: [], goals: [], settings: {} } });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /moods/);

  // 4) 事件记录不完整 → 400
  r = await api('POST', '/backup', {
    format: 'mosaic-backup', schemaVersion: 1,
    data: { events: [{ id: 'x' }], goals: [], moods: [], settings: {} },
  });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /事件记录不完整/);

  // 以上失败都不能改动当前数据
  assert.equal((await api('GET', '/backup')).data.data.events.length, eventCountBefore);

  // 5) 合法导入：把备份里的日程清空后导入，数据回到备份时的状态
  const changed = JSON.parse(JSON.stringify(before.data));
  changed.events = [];
  changed.goals = [];
  changed.settings.userName = '被改过';
  r = await api('POST', '/backup', { format: 'mosaic-backup', schemaVersion: 1, data: changed });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.deepEqual(r.data.imported, { events: 0, goals: 0, moods: 1, trash: 0 });
  assert.equal((await api('GET', '/events')).data.length, 0);
  assert.equal((await api('GET', '/settings')).data.userName, '被改过');

  // 再导入最初导出的那份 → 全部回来
  r = await api('POST', '/backup', before);
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  const after = (await api('GET', '/backup')).data;
  assert.equal(after.data.events.length, eventCountBefore);
  assert.equal(after.data.goals.length, 1);
  assert.equal(after.data.settings.userName, '测试者');
  assert.equal(after.data.events[0].completed, true);
  assert.ok(typeof r.data.preImportBackup === 'string' && /^pre-import-/.test(r.data.preImportBackup));
  const snap = JSON.parse(fs.readFileSync(path.join(dataDir, 'backups', r.data.preImportBackup), 'utf8'));
  assert.equal(snap.data.events.length, 0); // 快照记录的是导入前的状态

  // 6) 旧版本备份（无 schemaVersion）也能导入并补齐字段
  r = await api('POST', '/backup', {
    format: 'mosaic-backup',
    data: {
      events: [{ id: 'legacy-1', title: '旧事件', start: '2026-12-31T09:00', end: '2026-12-31T10:00' }],
      goals: [], moods: [], settings: { userName: '旧用户' },
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.schemaVersion, 2);
  const evs = (await api('GET', '/events')).data;
  assert.equal(evs.length, 1);
  assert.equal(evs[0].completed, false);
  assert.deepEqual(evs[0].deferredDates, []);
});

test('导入时的错误请求体（非 JSON）返回 400', async () => {
  const res = await fetch(base + '/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.match(data.error, /不是有效的 JSON/);
});

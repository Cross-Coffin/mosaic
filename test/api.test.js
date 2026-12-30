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
  // 用明天的日期，避免硬编码时间随真实时钟流逝变成过去时间导致 reminderStatus 为 expired
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const day = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  const created = await api('POST', '/events', {
    title: '周会', start: `${day}T09:00`, end: `${day}T10:00`,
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
  assert.equal(res.data.schemaVersion, 5);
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
  assert.equal(r.data.schemaVersion, 5);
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

const http = require('node:http');

function rawRequest(method, rawPath) {
  return new Promise((resolve, reject) => {
    const u = new URL(base);
    const req = http.request({ host: u.hostname, port: u.port, method, path: rawPath }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('GET /api/health：返回服务身份 / 版本 / 实例 token；响应带安全头', async () => {
  const res = await fetch(base + '/api/health');
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.appId, 'mosaic');
  assert.equal(data.service, 'mosaic-local-api');
  assert.equal(data.schemaVersion, 5);
  assert.equal(typeof data.version, 'string');
  assert.ok(data.version.length > 0);
  assert.equal(typeof data.instanceId, 'string');
  assert.ok(data.instanceId.length > 10);
  assert.equal(res.headers.get('x-mosaic-instance'), data.instanceId);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  // 未知 API 路径同样带安全头
  const miss = await fetch(base + '/api/no-such-endpoint');
  assert.equal(miss.status, 404);
  assert.equal(miss.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(miss.headers.get('x-mosaic-instance'), data.instanceId);
});

test('静态资源：带 CSP 等安全头；HEAD 无响应体但有 Content-Length', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const html = await page.text();
  assert.match(html, /<title>MOSAIC<\/title>/i);

  const js = await fetch(base + '/js/app/main.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.match(js.headers.get('content-security-policy'), /script-src 'self'/);
  await js.text();

  const head = await rawRequest('HEAD', '/');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.ok(Number(head.headers['content-length']) > 0);
  assert.equal(head.headers['x-content-type-options'], 'nosniff');
});

test('样式隔离：主样式不引入悬浮窗专用样式，alarm.html 单独引入', async () => {
  const css = await (await fetch(base + '/style.css')).text();
  assert.equal(css.includes('alarm-popup.css'), false);

  const alarmHtml = await (await fetch(base + '/alarm.html')).text();
  assert.match(alarmHtml, /<link rel="stylesheet" href="\/css\/alarm-popup\.css">/);

  const popupCss = await fetch(base + '/css/alarm-popup.css');
  assert.equal(popupCss.status, 200);
  assert.match(await popupCss.text(), /overflow:\s*hidden/);
});

test('畸形 URL 编码 / NUL 路径返回 400 且服务不崩溃', async () => {
  const bad = await rawRequest('GET', '/%E0%A4%A');
  assert.equal(bad.status, 400);
  assert.equal(bad.body, 'Bad Request');

  const nul = await rawRequest('GET', '/%00');
  assert.equal(nul.status, 400);

  // 服务仍然正常
  const ok = await fetch(base + '/api/health');
  assert.equal(ok.status, 200);
});

test('POST / PUT /api/events：非法日期 / 倒挂时间 / 超长文本 / 未知类型一律 400 且不落盘', async () => {
  const before = JSON.parse(fs.readFileSync(path.join(dataDir, 'events.json'), 'utf8')).length;
  const baseEv = { title: '校验测试', start: '2026-12-30T10:00', end: '2026-12-30T11:00' };
  const badCases = [
    [{ title: 'x', start: 'a', end: 'b' }, /开始时间格式不正确/],
    [{ ...baseEv, start: '2026-02-30T10:00', end: '2026-03-01T09:00' }, /开始时间格式不正确/],
    [{ ...baseEv, start: '2026-12-30 10:00' }, /开始时间格式不正确/],
    [{ ...baseEv, end: 'not-a-date' }, /结束时间格式不正确/],
    [{ ...baseEv, end: '2026-12-30T09:00' }, /结束时间需晚于开始时间/],
    [{ ...baseEv, end: '2026-12-30T10:00' }, /结束时间需晚于开始时间/],
    [{ ...baseEv, title: '   ' }, /标题不能为空/],
    [{ ...baseEv, title: 'x'.repeat(121) }, /标题不能超过 120 字/],
    [{ ...baseEv, type: 'evil' }, /类型不合法/],
    [{ ...baseEv, description: 'x'.repeat(2001) }, /描述不能超过 2000 字/],
    [{ ...baseEv, location: 'x'.repeat(121) }, /地点不能超过 120 字/],
  ];
  for (const [body, re] of badCases) {
    const r = await api('POST', '/events', body);
    assert.equal(r.status, 400);
    assert.match(r.data.error, re);
  }
  // 边界值合法：跨天 / 标题 120 字 / 描述 2000 字 / type 省略
  const good = await api('POST', '/events', {
    title: 'x'.repeat(120), start: '2026-12-31T23:00', end: '2027-01-01T00:30',
    description: 'y'.repeat(2000), type: 'study',
  });
  assert.equal(good.status, 201);
  const id = good.data.event.id;

  // PUT 同样校验，且失败时不改动原事件
  const putBad = await api('PUT', `/events/${id}`, { ...good.data.event, end: '2026-12-31T22:00' });
  assert.equal(putBad.status, 400);
  assert.match(putBad.data.error, /结束时间需晚于开始时间/);
  const after = (await api('GET', '/events')).data.find((e) => e.id === id);
  assert.equal(after.end, '2027-01-01T00:30');
  // 清理：让后续测试数据保持可控
  await api('DELETE', `/events/${id}`);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'events.json'), 'utf8')).length, before);
});

test('POST /api/moods：情绪枚举 / other extra / 日期 / 便签长度校验', async () => {
  const badCases = [
    [{ mood: 'ecstatic' }, /情绪不合法/],
    [{}, /情绪不合法/],
    [{ mood: 'happy', note: 'x'.repeat(1001) }, /便签不能超过 1000 字/],
    [{ mood: 'happy', note: 5 }, /便签格式不正确/],
    [{ mood: 'happy', date: '2026-02-30' }, /日期格式不正确/],
    [{ mood: 'other', extra: 'unknown' }, /心情标签不合法/],
  ];
  for (const [body, re] of badCases) {
    const r = await api('POST', '/moods', body);
    assert.equal(r.status, 400);
    assert.match(r.data.error, re);
  }
  const ok = await api('POST', '/moods', { mood: 'other', extra: 'excited', note: '不错', date: '2026-12-29' });
  assert.equal(ok.status, 201);
});

test('PUT /api/settings：白名单合并，未知键丢弃、非法值保留原值、合法值生效', async () => {
  const body = JSON.parse('{"__proto__":{"polluted":true},"userName":" 新名字 ","weekStart":0,"workStart":"08:30","workEnd":"17:45","hallFeatured":["not-exist"],"unknownKey":"evil"}');
  let r = await api('PUT', '/settings', body);
  assert.equal(r.status, 200);
  assert.equal(r.data.userName, '新名字');
  assert.equal(r.data.weekStart, 0);
  assert.equal(r.data.workStart, '08:30');
  assert.equal(r.data.workEnd, '17:45');
  assert.equal(r.data.unknownKey, undefined);
  assert.equal(r.data.polluted, undefined);
  assert.equal(r.data.hallFeatured.includes('not-exist'), false);

  // 非法值：保留原值，不报错
  r = await api('PUT', '/settings', { weekStart: 5, workStart: '25:00', workEnd: '9:00', userName: '   ', ui: 'oops', unknownKey: 1 });
  assert.equal(r.status, 200);
  assert.equal(r.data.weekStart, 0);
  assert.equal(r.data.workStart, '08:30');
  assert.equal(r.data.workEnd, '17:45');
  assert.equal(r.data.userName, '新名字');
  assert.equal(typeof r.data.ui, 'object');

  r = await api('PUT', '/settings', { userName: 'x'.repeat(41), weekStart: 1, workStart: '09:15' });
  assert.equal(r.status, 200);
  assert.equal(r.data.userName, '新名字');
  assert.equal(r.data.weekStart, 1);
  assert.equal(r.data.workStart, '09:15');

  // 非对象请求体 → 400
  r = await api('PUT', '/settings', []);
  assert.equal(r.status, 400);
  assert.equal(r.data.error, '请求体格式不正确');
});

test('startServer：端口被占用时以 EADDRINUSE 拒绝，已有服务不受影响，可另起端口', async () => {
  const blocker = http.createServer((req, res) => res.end('other app'));
  await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
  const busyPort = blocker.address().port;
  try {
    await assert.rejects(() => startServer(busyPort, '127.0.0.1'), (e) => e.code === 'EADDRINUSE');
    // 原服务仍正常
    const ok = await fetch(base + '/api/health');
    assert.equal(ok.status, 200);
    // 另起一个实例（模拟换端口）也正常
    const s2 = await startServer(0, '127.0.0.1');
    try {
      const r2 = await fetch(`http://127.0.0.1:${s2.address().port}/api/health`);
      assert.equal(r2.status, 200);
      assert.equal((await r2.json()).appId, 'mosaic');
    } finally {
      await new Promise((resolve) => s2.close(resolve));
    }
  } finally {
    await new Promise((resolve) => blocker.close(resolve));
  }
});

test('里程碑部分更新：只传 title 改名保留完成状态/doneAt/due；支持按 id 删除', async () => {
  const created = await api('POST', '/goals', {
    title: '里程碑 diff 测试', milestones: [{ title: '第一版', due: '2026-12-31' }],
  });
  assert.equal(created.status, 201);
  const goal = created.data.goal || created.data;
  const gid = goal.id;
  const mid = goal.milestones[0].id;

  const doneRes = await api('PUT', `/goals/${gid}/milestones/${mid}`, { done: true });
  assert.equal(doneRes.status, 200);
  assert.equal(doneRes.data.done, true);
  assert.ok(doneRes.data.doneAt);

  const renamed = await api('PUT', `/goals/${gid}/milestones/${mid}`, { title: '改名后' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.title, '改名后');
  assert.equal(renamed.data.done, true);
  assert.equal(renamed.data.due, '2026-12-31');
  assert.equal(renamed.data.doneAt, doneRes.data.doneAt);

  const added = await api('POST', `/goals/${gid}/milestones`, { title: '待删项' });
  assert.equal(added.status, 201);
  const del = await api('DELETE', `/goals/${gid}/milestones/${added.data.id}`);
  assert.equal(del.status, 200);
  const detail = await api('GET', '/goals');
  const g2 = (detail.data.goals || detail.data).find((g) => g.id === gid);
  assert.deepEqual(g2.milestones.map((m) => m.title), ['改名后']);
});

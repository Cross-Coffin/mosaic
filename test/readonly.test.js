// v1.7 回归测试：用旧程序打开更高 schema 的数据时必须只读保护，绝不写入或迁移
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('P2 高版本数据只读保护：health 报告只读、写请求 503、磁盘文件原样', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-readonly-test-'));
  const future = 99;
  const events = [
    { id: 'e1', title: '未来数据', start: '2026-12-30T09:00', end: '2026-12-30T10:00', type: 'work', important: false, urgent: false, completed: false },
  ];
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ schemaVersion: future, updatedAt: '2026-12-30T00:00:00.000Z' }));
  fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify(events));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ weekStart: 0, unknownFutureField: { keep: true } }));
  process.env.MOSAIC_DATA_DIR = dir;

  // 必须先写好数据文件再加载服务：store 在 require 时读取数据目录并判断 schema 版本
  const { startServer } = require('../server.js');
  const server = await startServer(0, '127.0.0.1');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.readOnly, true);
    assert.match(health.readOnlyReason, /v99/);
    assert.deepEqual(health.dataHealth.locked, []);

    // 读接口正常
    const list = await (await fetch(base + '/api/events')).json();
    assert.equal((list.events || list)[0].title, '未来数据');

    // 所有写请求在路由前被拒绝
    const writes = [
      ['POST', '/api/events', { title: 'x', start: '2026-12-30T11:00', end: '2026-12-30T12:00' }],
      ['PUT', '/api/settings', { weekStart: 1 }],
      ['POST', '/api/moods', { mood: 'happy' }],
      ['POST', '/api/goals', { title: '不该创建' }],
      ['DELETE', '/api/trash/all', undefined],
      ['POST', '/api/backup', { format: 'mosaic-backup', schemaVersion: 4, data: { events: [], goals: [], moods: [], settings: {}, trash: [] } }],
    ];
    for (const [method, p, body] of writes) {
      const res = await fetch(base + p, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      assert.equal(res.status, 503, `${method} ${p} 应被只读保护拒绝`);
      const data = await res.json();
      assert.match(data.error, /只读/);
    }

    // 磁盘原样：没有迁移、没有覆盖未知字段、没有写 meta / 备份
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8')), events);
    const settings = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
    assert.equal(settings.weekStart, 0);
    assert.deepEqual(settings.unknownFutureField, { keep: true });
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    assert.equal(meta.schemaVersion, future);
    assert.equal(fs.existsSync(path.join(dir, 'backups')), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

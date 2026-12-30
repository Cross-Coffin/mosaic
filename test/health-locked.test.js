// v1.7 回归测试：数据文件损坏被隔离后，/api/health 应持续报告锁定状态（前端据此显示横幅）
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('P2 数据隔离状态可从 /api/health 持续读取，且写入被拒绝', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-locked-test-'));
  fs.writeFileSync(path.join(dir, 'events.json'), '{ broken json');
  process.env.MOSAIC_DATA_DIR = dir;

  const { startServer } = require('../server.js');
  const server = await startServer(0, '127.0.0.1');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.readOnly, false);
    const locked = health.dataHealth.locked;
    assert.equal(locked.length, 1);
    assert.equal(locked[0].file, 'events.json');
    assert.match(locked[0].message, /events\.json/);
    assert.match(locked[0].message, /隔离/);
    // 隔离文件仍然保留，原路径被锁定标记占用
    const files = fs.readdirSync(dir);
    assert.ok(files.some((n) => n.startsWith('events.json.corrupt-')));
    assert.ok(files.includes('events.json.locked'));

    // 写 events 被拒绝（500 + 明确原因），数据不会用空数组覆盖
    const res = await fetch(base + '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '不该写入', start: '2026-12-30T09:00', end: '2026-12-30T10:00' }),
    });
    assert.equal(res.status, 500);
    const data = await res.json();
    assert.match(data.error, /events\.json/);
    assert.ok(!fs.existsSync(path.join(dir, 'events.json')));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

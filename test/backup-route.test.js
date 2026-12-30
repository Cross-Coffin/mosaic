// 备份路由单元测试：验证「损坏隔离 → 导出 → 导入恢复 → 解锁」这条恢复通道
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-route-test-'));
process.env.MOSAIC_DATA_DIR = dir;
// 先制造损坏的 events.json，再加载 store / 路由
fs.writeFileSync(path.join(dir, 'events.json'), '{ broken', 'utf8');
const storeMod = require('../server/store');
const handleBackup = require('../server/routes/backup');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

function call(method, body) {
  return new Promise((resolve) => {
    const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)]);
    const res = {
      status: 0,
      body: null,
      writeHead(code) { this.status = code; },
      end(text) { this.body = JSON.parse(text); resolve(this); },
    };
    handleBackup({ method, id: null, req, res });
  });
}

test('损坏的 events.json 在启动时被隔离锁定，persist 拒绝写入', () => {
  assert.equal(storeMod.getDataHealth().locked.length, 1);
  assert.equal(storeMod.getDataHealth().locked[0].file, 'events.json');
  assert.throws(() => storeMod.persist('events'), (e) => e.code === 'DATA_QUARANTINED');
});

test('GET /api/backup 导出当前数据，并带 warnings 说明隔离状态', async () => {
  const r = await call('GET');
  assert.equal(r.status, 200);
  assert.equal(r.body.format, 'mosaic-backup');
  assert.equal(r.body.schemaVersion, storeMod.SCHEMA_VERSION);
  assert.equal(r.body.warnings.length, 1);
  assert.match(r.body.warnings[0], /events\.json/);
  assert.deepEqual(r.body.data.events, []);
});

test('POST /api/backup 校验失败返回 400 且不解除锁定', async () => {
  const r = await call('POST', { format: 'mosaic-backup', schemaVersion: 1, data: { events: [], goals: [], settings: {} } });
  assert.equal(r.status, 400);
  assert.equal(storeMod.getDataHealth().locked.length, 1);
  assert.equal(storeMod.store.events.length, 0);
});

test('POST /api/backup 合法备份：清除锁定、恢复数据、写入磁盘并保留导入前快照', async () => {
  const bundle = {
    format: 'mosaic-backup',
    schemaVersion: 1,
    data: {
      events: [{ id: 'e-restored', title: '恢复的事件', start: '2026-12-30T09:00', end: '2026-12-30T10:00' }],
      goals: [{ id: 'g1', title: '目标', milestones: [], done: false, archived: false }],
      moods: [],
      settings: { userName: '恢复用户', weekStart: 1, workStart: '09:00', workEnd: '18:00', hallFeatured: [] },
    },
  };
  const r = await call('POST', bundle);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.deepEqual(r.body.imported, { events: 1, goals: 1, moods: 0, trash: 0 });
  assert.ok(/^pre-import-/.test(r.body.preImportBackup));

  // 锁定解除、数据恢复、落盘
  assert.equal(storeMod.getDataHealth().locked.length, 0);
  assert.equal(fs.existsSync(path.join(dir, 'events.json.locked')), false);
  assert.equal(storeMod.store.events[0].id, 'e-restored');
  assert.equal(storeMod.store.events[0].completed, false); // v1 迁移补齐
  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
  assert.equal(disk[0].title, '恢复的事件');

  // 导入前快照存在
  const snap = JSON.parse(fs.readFileSync(path.join(dir, 'backups', r.body.preImportBackup), 'utf8'));
  assert.deepEqual(snap.data.events, []);

  // 恢复后可继续正常写入（备份 .bak 生效）
  storeMod.store.events[0].title = '再改一次';
  storeMod.persist('events');
  const bak = JSON.parse(fs.readFileSync(path.join(dir, 'events.json.bak'), 'utf8'));
  assert.equal(bak[0].title, '恢复的事件');

  // 损坏文件仍被保留在隔离文件里
  const corrupt = fs.readdirSync(dir).filter((n) => n.startsWith('events.json.corrupt-'));
  assert.equal(corrupt.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, corrupt[0]), 'utf8'), '{ broken');

  // 再次导出应为恢复后的数据
  const exp = await call('GET');
  assert.equal(exp.status, 200);
  assert.deepEqual(exp.body.warnings, []);
  assert.equal(exp.body.data.events[0].id, 'e-restored');
});

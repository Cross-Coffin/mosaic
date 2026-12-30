'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeTempDataDir, freshStore, rmDir } = require('./helpers');

test('首次启动：创建数据文件与 meta.json（当前 SCHEMA_VERSION），缺省设置补齐', () => {
  const dir = makeTempDataDir();
  try {
    const s = freshStore(dir);
    assert.deepEqual(s.store.events, []);
    assert.deepEqual(s.store.goals, []);
    assert.deepEqual(s.store.moods, []);
    assert.equal(s.store.settings.weekStart, 1);
    assert.deepEqual(s.store.trash, []);
    assert.equal(s.store.settings.ui.sidebarWidth, null);
    assert.equal(s.readSchemaVersion(), s.SCHEMA_VERSION);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    assert.equal(meta.schemaVersion, s.SCHEMA_VERSION);
    assert.ok(fs.existsSync(path.join(dir, 'events.json')));
    assert.equal(s.getDataHealth().locked.length, 0);
  } finally {
    rmDir(dir);
  }
});

test('每次写入保留上一版 .bak，当天首次写入另存日备份', () => {
  const dir = makeTempDataDir();
  try {
    const s = freshStore(dir);
    s.store.events.push({ id: 'e1', title: 'A', start: '2026-12-29T09:00', end: '2026-12-29T10:00' });
    s.persist('events');
    // 上一版是启动时写入的空数组
    let bak = JSON.parse(fs.readFileSync(path.join(dir, 'events.json.bak'), 'utf8'));
    assert.deepEqual(bak, []);
    const backupsDir = path.join(dir, 'backups');
    let dailyNames = fs.readdirSync(backupsDir).filter((n) => /^events\.\d{4}-\d{2}-\d{2}\.json$/.test(n));
    assert.equal(dailyNames.length, 1);
    let daily = JSON.parse(fs.readFileSync(path.join(backupsDir, dailyNames[0]), 'utf8'));
    assert.deepEqual(daily, []); // 当天第一次写入前的状态

    s.store.events[0].title = 'B';
    s.persist('events');
    bak = JSON.parse(fs.readFileSync(path.join(dir, 'events.json.bak'), 'utf8'));
    assert.equal(bak[0].title, 'A');
    const cur = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
    assert.equal(cur[0].title, 'B');
    dailyNames = fs.readdirSync(backupsDir).filter((n) => /^events\.\d{4}-\d{2}-\d{2}\.json$/.test(n));
    assert.equal(dailyNames.length, 1); // 同一天不重复生成日备份
    daily = JSON.parse(fs.readFileSync(path.join(backupsDir, dailyNames[0]), 'utf8'));
    assert.deepEqual(daily, []);
    // 临时文件不残留
    assert.equal(fs.existsSync(path.join(dir, 'events.json.tmp')), false);
  } finally {
    rmDir(dir);
  }
});

test('损坏文件被隔离并持久锁定；重启后仍拒写；清除锁定后可恢复写入', () => {
  const dir = makeTempDataDir();
  try {
    fs.writeFileSync(path.join(dir, 'events.json'), '{ not valid json', 'utf8');
    const s = freshStore(dir);
    assert.deepEqual(s.store.events, []);
    const health = s.getDataHealth();
    assert.equal(health.locked.length, 1);
    assert.equal(health.locked[0].file, 'events.json');
    assert.throws(() => s.persist('events'), (e) => e.code === 'DATA_QUARANTINED');

    const corrupt = fs.readdirSync(dir).filter((n) => n.startsWith('events.json.corrupt-'));
    assert.equal(corrupt.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, corrupt[0]), 'utf8'), '{ not valid json');
    assert.ok(fs.existsSync(path.join(dir, 'events.json.locked')));
    assert.equal(fs.existsSync(path.join(dir, 'events.json')), false);

    // 其它资源不受影响
    s.store.moods.push({ id: 'm1', date: '2026-12-29', mood: 'happy' });
    s.persist('moods');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'moods.json'), 'utf8'))[0].id, 'm1');

    // 重启后仍保持锁定，不会因为 events.json 不在就当成空库覆盖
    const s2 = freshStore(dir);
    assert.equal(s2.getDataHealth().locked.length, 1);
    assert.throws(() => s2.persist('events'), (e) => e.code === 'DATA_QUARANTINED');
    assert.equal(fs.existsSync(path.join(dir, 'events.json')), false);

    // 清除锁定（导入恢复走这条路）后可正常写入
    s2.clearDataLocks();
    assert.equal(s2.getDataHealth().locked.length, 0);
    assert.equal(fs.existsSync(path.join(dir, 'events.json.locked')), false);
    s2.store.events.push({ id: 'e1', title: 'recovered', start: '2026-12-29T09:00', end: '2026-12-29T10:00' });
    s2.persist('events');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'))[0].title, 'recovered');
  } finally {
    rmDir(dir);
  }
});

test('旧数据（无 meta.json）启动时迁移到当前版本，原文件保留在 .bak', () => {
  const dir = makeTempDataDir();
  try {
    fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify([
      { id: 'old1', title: '旧事件', start: '2026-12-29T09:00', end: '2026-12-29T10:00' },
    ]));
    fs.writeFileSync(path.join(dir, 'goals.json'), JSON.stringify([{ id: 'g1', title: '旧目标' }]));
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ userName: '阿玛', weekStart: 0, hallFeatured: 'oops' }));
    const s = freshStore(dir);
    assert.equal(s.readSchemaVersion(), s.SCHEMA_VERSION);
    assert.deepEqual(s.store.trash, []);
    assert.equal(s.store.events[0].completed, false);
    assert.deepEqual(s.store.events[0].deferredDates, []);
    assert.equal(s.store.events[0].reminderTracks, null);
    assert.deepEqual(s.store.goals[0].milestones, []);
    assert.equal(s.store.goals[0].archived, false);
    assert.equal(s.store.settings.userName, '阿玛');
    assert.equal(s.store.settings.workEnd, '18:00');
    assert.deepEqual(s.store.settings.hallFeatured, []);
    // 迁移前的原始内容保留在 .bak（没有 completed 字段）
    const bak = JSON.parse(fs.readFileSync(path.join(dir, 'events.json.bak'), 'utf8'));
    assert.equal(bak[0].completed, undefined);
    // 磁盘上是迁移后的版本
    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
    assert.equal(disk[0].completed, false);
    // 再次启动不会重复迁移
    const s2 = freshStore(dir);
    assert.equal(s2.readSchemaVersion(), s.SCHEMA_VERSION);
    assert.equal(s2.store.events[0].title, '旧事件');
  } finally {
    rmDir(dir);
  }
});

test('migrateData：从 v0 到当前版本，补缺省并忽略非法结构', () => {
  const dir = makeTempDataDir();
  try {
    const s = freshStore(dir);
    const out = s.migrateData({ events: [{ id: 'x' }], goals: [], moods: null, settings: { userName: '我' } }, 0);
    assert.equal(out.events[0].completed, false);
    assert.deepEqual(out.moods, []);
    assert.equal(out.settings.weekStart, 1);
    assert.equal(out.settings.userName, '我');
    assert.deepEqual(out.trash, []);
    assert.deepEqual(out.settings.ui, { alarmVolume: null, achievementVolume: null, sidebarWidth: null, lastEventType: null, mosaicMode: 'art', mosaicPoster: 'classic' });
  } finally {
    rmDir(dir);
  }
});

test('结构不符（数组期望却读到对象/null、设置期望对象却读到数组）同样隔离锁定，不覆盖原文件', () => {
  const dir = makeTempDataDir();
  try {
    fs.writeFileSync(path.join(dir, 'events.json'), JSON.stringify({ not: 'an array' }), 'utf8');
    fs.writeFileSync(path.join(dir, 'goals.json'), 'null', 'utf8');
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify([1, 2]), 'utf8');
    const s = freshStore(dir);
    assert.deepEqual(s.store.events, []);
    assert.deepEqual(s.store.goals, []);
    assert.equal(s.store.settings.weekStart, 1); // 设置回退默认值

    const health = s.getDataHealth();
    assert.deepEqual(health.locked.map((x) => x.file).sort(), ['events.json', 'goals.json', 'settings.json']);

    // 原始字节保留在隔离文件里，原文件路径不再存在
    const corruptEvents = fs.readdirSync(dir).filter((n) => n.startsWith('events.json.corrupt-'));
    assert.equal(corruptEvents.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, corruptEvents[0]), 'utf8'), JSON.stringify({ not: 'an array' }));
    const corruptGoals = fs.readdirSync(dir).filter((n) => n.startsWith('goals.json.corrupt-'));
    assert.equal(corruptGoals.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, corruptGoals[0]), 'utf8'), 'null');
    const corruptSettings = fs.readdirSync(dir).filter((n) => n.startsWith('settings.json.corrupt-'));
    assert.equal(corruptSettings.length, 1);
    assert.equal(fs.existsSync(path.join(dir, 'events.json')), false);
    assert.equal(fs.existsSync(path.join(dir, 'settings.json')), false);

    // 锁定资源拒绝写入；未受影响的资源照常写
    for (const r of ['events', 'goals', 'settings']) {
      assert.throws(() => s.persist(r), (e) => e.code === 'DATA_QUARANTINED');
    }
    s.store.moods.push({ id: 'm1', date: '2026-12-29', mood: 'happy' });
    s.persist('moods');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'moods.json'), 'utf8'))[0].id, 'm1');
  } finally {
    rmDir(dir);
  }
});

test('空数组 [] 与空对象 {} 是合法结构，不会被隔离', () => {
  const dir = makeTempDataDir();
  try {
    fs.writeFileSync(path.join(dir, 'events.json'), '[]', 'utf8');
    fs.writeFileSync(path.join(dir, 'settings.json'), '{}', 'utf8');
    const s = freshStore(dir);
    assert.deepEqual(s.store.events, []);
    assert.equal(s.store.settings.weekStart, 1);
    assert.equal(s.getDataHealth().locked.length, 0);
    s.store.events.push({ id: 'e1', title: 'ok', start: '2026-12-29T09:00', end: '2026-12-29T10:00' });
    s.persist('events');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8')).length, 1);
  } finally {
    rmDir(dir);
  }
});

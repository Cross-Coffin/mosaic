// 重复日程测试：规则展开（纯函数）+ HTTP API（单次完成 / 跳过 / 顺延 / 系列编辑 / 提醒 / 统计 / 搜索）
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  normalizeRepeat, patternDates, buildOccurrence, expandEvents, resolveEvent, splitOccurrenceId, repeatText, addDays,
} = require('../server/recurrence');
const { todayStr } = require('../server/dates');

// ───────────────────────── 纯函数 ─────────────────────────

test('patternDates：每天 / 每周几 / 每月同日（当月没有这一天就跳过）', () => {
  assert.deepEqual(
    patternDates({ freq: 'daily', until: null }, '2026-01-30', '2026-02-02'),
    ['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02'],
  );
  // 2026-01-01 是周四：周一/三/五 → 1/2、1/5、1/7、1/9、1/12、1/14
  assert.deepEqual(
    patternDates({ freq: 'weekly', weekdays: [5, 1, 3], until: null }, '2026-01-01', '2026-01-15'),
    ['2026-01-02', '2026-01-05', '2026-01-07', '2026-01-09', '2026-01-12', '2026-01-14'],
  );
  // 每月 31 日：2 月、4 月没有 31 日 → 跳过
  assert.deepEqual(
    patternDates({ freq: 'monthly', until: '2026-04-30' }, '2026-01-31', '2026-12-31'),
    ['2026-01-31', '2026-03-31'],
  );
  // 截止日早于开始日 → 空
  assert.deepEqual(patternDates({ freq: 'daily', until: '2026-01-01' }, '2026-01-30', '2026-02-02'), []);
});

test('normalizeRepeat：合法规范化 + 非法拒绝', () => {
  assert.deepEqual(normalizeRepeat(null, '2026-03-02T09:00', '2026-03-02T10:00'), { repeat: null });
  assert.deepEqual(
    normalizeRepeat({ freq: 'weekly', weekdays: [5, 1, 5, 3], until: '2026-04-01' }, '2026-03-02T09:00', '2026-03-02T10:00'),
    { repeat: { freq: 'weekly', weekdays: [1, 3, 5], until: '2026-04-01' } },
  );
  assert.deepEqual(
    normalizeRepeat({ freq: 'daily' }, '2026-03-02T09:00', '2026-03-02T10:00'),
    { repeat: { freq: 'daily', weekdays: null, until: null } },
  );
  assert.match(normalizeRepeat({ freq: 'yearly' }, '2026-03-02T09:00', '2026-03-02T10:00').error, /重复频率不合法/);
  assert.match(normalizeRepeat({ freq: 'weekly' }, '2026-03-02T09:00', '2026-03-02T10:00').error, /至少选择一天/);
  assert.match(normalizeRepeat({ freq: 'weekly', weekdays: [7] }, '2026-03-02T09:00', '2026-03-02T10:00').error, /星期设置不合法/);
  assert.match(normalizeRepeat({ freq: 'daily', until: '2026-02-01' }, '2026-03-02T09:00', '2026-03-02T10:00').error, /不能早于开始日期/);
  assert.match(normalizeRepeat({ freq: 'daily', until: '2026-13-40' }, '2026-03-02T09:00', '2026-03-02T10:00').error, /截止日格式不正确/);
  // 跨天事件不支持重复
  assert.match(normalizeRepeat({ freq: 'daily' }, '2026-03-02T09:00', '2026-03-03T10:00').error, /单日事件/);
  assert.match(normalizeRepeat('daily', '2026-03-02T09:00', '2026-03-02T10:00').error, /格式不正确/);
});

test('buildOccurrence：沿用主记录的时长 / 属性，id = 主记录 id~原始日期', () => {
  const master = {
    id: 'm1', title: '晨跑', start: '2026-03-02T09:30', end: '2026-03-02T10:45',
    repeat: { freq: 'daily', weekdays: null, until: null }, completedOccurrences: [], occurrenceMoves: {},
    reminderEnabled: true, reminderStatus: 'scheduled', reminderNextAt: 123,
  };
  const occ = buildOccurrence(master, '2026-03-05');
  assert.equal(occ.id, 'm1~2026-03-05');
  assert.equal(occ.seriesId, 'm1');
  assert.equal(occ.occurrenceDate, '2026-03-05');
  assert.equal(occ.start, '2026-03-05T09:30');
  assert.equal(occ.end, '2026-03-05T10:45');
  assert.equal(occ.seriesStart, '2026-03-02T09:30');
  assert.equal(occ.completed, false);
  assert.equal(occ.reminderStatus, 'scheduled');
  assert.equal(occ.reminderNextAt, null);
  // 主记录不被修改
  assert.equal(master.start, '2026-03-02T09:30');
  assert.equal(master.completedOccurrences.length, 0);
});

test('expandEvents：按区间展开，跳过的不出现，顺延的落在目标日期', () => {
  const master = {
    id: 'm1', title: '晨跑', start: '2026-03-02T09:30', end: '2026-03-02T10:30', type: 'health',
    repeat: { freq: 'daily', weekdays: null, until: '2026-03-07' },
    skippedOccurrences: ['2026-03-04'],
    occurrenceMoves: { '2026-03-05': '2026-03-06' },
    completedOccurrences: ['2026-03-03'], completedAtOccurrences: { '2026-03-03': '2026-03-03T10:00:00.000Z' },
  };
  const out = expandEvents([master], '2026-03-02', '2026-03-07');
  assert.deepEqual(out.map((o) => [o.id, o.start]), [
    ['m1~2026-03-02', '2026-03-02T09:30'],
    ['m1~2026-03-03', '2026-03-03T09:30'],
    ['m1~2026-03-05', '2026-03-06T09:30'], // 顺延到 3/6，原始日期仍是 3/5
    ['m1~2026-03-06', '2026-03-06T09:30'],
    ['m1~2026-03-07', '2026-03-07T09:30'],
  ]);
  assert.equal(out[1].completed, true);
  assert.equal(out[1].completedAt, '2026-03-03T10:00:00.000Z');
  assert.equal(out[0].completed, false);
  // 区间只含 3/6：从昨天（3/5）顺延过来的那一次也要出现
  assert.deepEqual(expandEvents([master], '2026-03-06', '2026-03-06').map((o) => o.id), ['m1~2026-03-05', 'm1~2026-03-06']);
  // 非重复事件原样保留（按区间过滤）
  const single = { id: 's1', title: '单次', start: '2026-03-03T08:00', end: '2026-03-03T09:00' };
  assert.deepEqual(expandEvents([single], '2026-03-03', '2026-03-03').map((o) => o.id), ['s1']);
  assert.deepEqual(expandEvents([single], '2026-03-04', '2026-03-05'), []);
});

test('resolveEvent / splitOccurrenceId：主记录 id 与展开后的这一次 id 都能解析', () => {
  const master = { id: 'm1', start: '2026-03-02T09:30', end: '2026-03-02T10:30', repeat: { freq: 'daily', weekdays: null, until: null } };
  const events = [master];
  assert.deepEqual(splitOccurrenceId('m1~2026-03-05'), { masterId: 'm1', occurrenceDate: '2026-03-05' });
  assert.deepEqual(splitOccurrenceId('m1'), { masterId: 'm1', occurrenceDate: null });
  const byMaster = resolveEvent(events, 'm1');
  assert.equal(byMaster.occurrenceDate, null);
  assert.equal(byMaster.master, master);
  const byOcc = resolveEvent(events, 'm1~2026-03-05');
  assert.equal(byOcc.occurrenceDate, '2026-03-05');
  assert.equal(byOcc.occurrence.id, 'm1~2026-03-05');
  assert.equal(resolveEvent(events, 'm1~bad-date'), null);
  assert.equal(resolveEvent(events, 'nope~2026-03-05'), null);
});

test('repeatText：人话摘要', () => {
  assert.equal(repeatText({ repeat: { freq: 'daily', until: null } }), '每天');
  assert.equal(repeatText({ repeat: { freq: 'weekly', weekdays: [3, 1], until: '2026-04-01' } }), '每周一、三，至 2026-04-01');
  assert.equal(repeatText({ start: '2026-01-31T09:00', repeat: { freq: 'monthly', until: null } }), '每月31日');
  assert.equal(repeatText({}), '');
});

// ───────────────────────── HTTP API ─────────────────────────

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-repeat-test-'));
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

const D0 = addDays(todayStr(), 1); // 明天
const D = (n) => addDays(D0, n);

async function createDaily(extra = {}) {
  return api('POST', '/events', Object.assign({
    title: '每日复盘', start: `${D(0)}T09:00`, end: `${D(0)}T10:00`, type: 'study', important: true, urgent: false,
    repeat: { freq: 'daily', until: D(5) },
  }, extra));
}

test('API：创建重复日程 → 区间查询展开为每一次；scope=series 只返回主记录', async () => {
  const created = await createDaily();
  assert.equal(created.status, 201);
  const master = created.data.event;
  assert.equal(master.repeat.freq, 'daily');
  assert.equal(master.repeat.until, D(5));
  assert.deepEqual(master.skippedOccurrences, []);
  assert.equal(master.id.includes('~'), false);

  const list = await api('GET', `/events?from=${D(0)}&to=${D(5)}`);
  assert.equal(list.status, 200);
  const occs = list.data.filter((e) => e.seriesId === master.id);
  assert.equal(occs.length, 6);
  assert.deepEqual(occs.map((o) => o.occurrenceDate), [D(0), D(1), D(2), D(3), D(4), D(5)]);
  assert.equal(occs[2].id, `${master.id}~${D(2)}`);
  assert.equal(occs[2].start, `${D(2)}T09:00`);
  assert.equal(occs[2].end, `${D(2)}T10:00`);
  assert.equal(occs[2].title, '每日复盘');
  assert.equal(occs[2].seriesStart, `${D(0)}T09:00`);
  // 区间外不展开
  const later = await api('GET', `/events?from=${D(10)}&to=${D(12)}`);
  assert.equal(later.data.filter((e) => e.seriesId === master.id).length, 0);

  const series = await api('GET', '/events?scope=series');
  assert.equal(series.status, 200);
  assert.ok(series.data.some((e) => e.id === master.id && e.repeat));
  assert.ok(series.data.every((e) => !e.id.includes('~')));
});

test('API：重复日程的校验（跨天 / 每周没选星期 / 非法频率）', async () => {
  const cross = await api('POST', '/events', { title: '跨天', start: `${D(0)}T09:00`, end: `${D(1)}T10:00`, repeat: { freq: 'daily' } });
  assert.equal(cross.status, 400);
  assert.match(cross.data.error, /单日事件/);
  const weekly = await api('POST', '/events', { title: '每周', start: `${D(0)}T09:00`, end: `${D(0)}T10:00`, repeat: { freq: 'weekly' } });
  assert.equal(weekly.status, 400);
  assert.match(weekly.data.error, /至少选择一天/);
  const bad = await api('POST', '/events', { title: '乱写', start: `${D(0)}T09:00`, end: `${D(0)}T10:00`, repeat: { freq: 'hourly' } });
  assert.equal(bad.status, 400);
});

test('API：单次完成 / 跳过 / 顺延互不影响；主记录保存单次状态', async () => {
  const created = await createDaily({ title: '重复-单次状态' });
  const master = created.data.event;

  // 完成 D(1) 这一次
  const done = await api('PATCH', `/events/${master.id}~${D(1)}/complete`, { completed: true });
  assert.equal(done.status, 200);
  let list = await api('GET', `/events?from=${D(0)}&to=${D(5)}`);
  let mine = list.data.filter((e) => e.seriesId === master.id);
  assert.deepEqual(mine.map((o) => o.completed), [false, true, false, false, false, false]);
  assert.ok(mine[1].completedAt);

  // 跳过 D(2)
  const skipped = await api('POST', `/events/${master.id}~${D(2)}/skip`, { skipped: true });
  assert.equal(skipped.status, 200);
  list = await api('GET', `/events?from=${D(0)}&to=${D(5)}`);
  mine = list.data.filter((e) => e.seriesId === master.id);
  assert.equal(mine.length, 5);
  assert.ok(!mine.some((o) => o.occurrenceDate === D(2)));
  const series = await api('GET', '/events?scope=series');
  const saved = series.data.find((e) => e.id === master.id);
  assert.deepEqual(saved.skippedOccurrences, [D(2)]);
  assert.deepEqual(saved.completedOccurrences, [D(1)]);

  // 顺延 D(3) → D(4)
  const moved = await api('POST', `/events/${master.id}~${D(3)}/defer`, { deferred: true });
  assert.equal(moved.status, 200);
  list = await api('GET', `/events?from=${D(0)}&to=${D(6)}`);
  mine = list.data.filter((e) => e.seriesId === master.id);
  const movedOcc = mine.find((o) => o.occurrenceDate === D(3));
  assert.equal(movedOcc.start, `${D(4)}T09:00`);
  assert.equal(movedOcc.id, `${master.id}~${D(3)}`);
  assert.ok(mine.some((o) => o.occurrenceDate === D(4) && o.start === `${D(4)}T09:00`));

  // 撤销顺延 → 回到 D(3)
  const back = await api('POST', `/events/${master.id}~${D(3)}/defer`, { deferred: false });
  assert.equal(back.status, 200);
  list = await api('GET', `/events?from=${D(0)}&to=${D(6)}`);
  mine = list.data.filter((e) => e.seriesId === master.id);
  assert.equal(mine.find((o) => o.occurrenceDate === D(3)).start, `${D(3)}T09:00`);

  // 恢复跳过的 D(2)
  const restored = await api('POST', `/events/${master.id}~${D(2)}/skip`, { skipped: false });
  assert.equal(restored.status, 200);
  list = await api('GET', `/events?from=${D(0)}&to=${D(5)}`);
  mine = list.data.filter((e) => e.seriesId === master.id);
  assert.equal(mine.length, 6);

  // 跳过 + 顺延同时存在时，跳过会清掉该次的顺延
  await api('POST', `/events/${master.id}~${D(4)}/defer`, { deferred: true });
  await api('POST', `/events/${master.id}~${D(4)}/skip`, { skipped: true });
  const s2 = await api('GET', '/events?scope=series');
  assert.equal(s2.data.find((e) => e.id === master.id).occurrenceMoves[D(4)], undefined);
  await api('POST', `/events/${master.id}~${D(4)}/skip`, { skipped: false });

  // 主记录 id 不能直接 defer / skip（必须指定具体的一次）
  const masterSkip = await api('POST', `/events/${master.id}/skip`, { skipped: true });
  assert.equal(masterSkip.status, 400);
  const masterDefer = await api('POST', `/events/${master.id}/defer`, { deferred: true });
  assert.equal(masterDefer.status, 400);
});

test('API：编辑整条系列（PUT 主记录）影响所有次；重复设为空 → 回到单次事件', async () => {
  const created = await createDaily({ title: '系列-改前' });
  const master = created.data.event;
  const put = await api('PUT', `/events/${master.id}`, {
    title: '系列-改后', start: `${D(0)}T14:00`, end: `${D(0)}T15:30`, type: 'work', important: false, urgent: true,
    repeat: { freq: 'weekly', weekdays: [1, 3, 5], until: D(20) },
  });
  assert.equal(put.status, 200);
  assert.equal(put.data.event.repeat.freq, 'weekly');
  assert.equal(put.data.event.title, '系列-改后');
  const list = await api('GET', `/events?from=${D(0)}&to=${D(20)}`);
  const mine = list.data.filter((e) => e.seriesId === master.id);
  assert.ok(mine.length >= 6);
  for (const o of mine) {
    assert.equal(o.title, '系列-改后');
    assert.equal(o.start.slice(10), 'T14:00');
    assert.equal(o.end.slice(10), 'T15:30');
    assert.ok([1, 3, 5].includes(new Date(`${o.occurrenceDate}T00:00:00`).getDay()));
  }
  // 把重复清掉 → 只剩 D(0) 这一次单日事件（主记录本身）
  const single = await api('PUT', `/events/${master.id}`, {
    title: '不再重复', start: `${D(0)}T14:00`, end: `${D(0)}T15:30`, repeat: null,
  });
  assert.equal(single.status, 200);
  assert.ok(!single.data.event.repeat);
  const after = await api('GET', `/events?from=${D(0)}&to=${D(20)}`);
  assert.equal(after.data.filter((e) => e.seriesId === master.id).length, 0);
  assert.equal(after.data.filter((e) => e.id === master.id).length, 1);
});

test('API：重复日程参与冲突检测（跨次重叠），编辑系列时排除自己', async () => {
  // 每天 03:00–04:00（本文件其它用例没用过这个时段），D(0)~D(5)
  const a = await api('POST', '/events', {
    title: '冲突A', start: `${D(0)}T03:00`, end: `${D(0)}T04:00`, repeat: { freq: 'daily', until: D(5) },
  });
  assert.equal(a.status, 201);
  const masterA = a.data.event;
  // 在 D(3) 04:30–05:00 建单次事件，不冲突
  const single = await api('POST', '/events', { title: '单次', start: `${D(3)}T04:30`, end: `${D(3)}T05:00` });
  assert.equal(single.status, 201);
  assert.equal(single.data.conflicts.length, 0);
  // 在 D(2) 03:30–03:45 建单次事件 → 与 A 的 D(2) 这一次冲突
  const clash = await api('POST', '/events', { title: '撞车', start: `${D(2)}T03:30`, end: `${D(2)}T03:45` });
  assert.equal(clash.status, 201);
  assert.equal(clash.data.conflicts.length, 1);
  assert.equal(clash.data.conflicts[0].id, `${masterA.id}~${D(2)}`);
  // 编辑 A 自己（改成 03:10–03:50）不应报与自己的冲突
  const put = await api('PUT', `/events/${masterA.id}`, {
    title: '冲突A', start: `${D(0)}T03:10`, end: `${D(0)}T03:50`, repeat: { freq: 'daily', until: D(5) },
  });
  assert.equal(put.status, 200);
  const self = (put.data.conflicts || []).filter((c) => c.seriesId === masterA.id);
  assert.equal(self.length, 0);
  // 另一个每天 03:20–03:40 的系列 → 与 A 的多次冲突
  const b = await api('POST', '/events', {
    title: '冲突B', start: `${D(0)}T03:20`, end: `${D(0)}T03:40`, repeat: { freq: 'daily', until: D(3) },
  });
  assert.equal(b.status, 201);
  assert.equal(b.data.conflicts.filter((c) => c.seriesId === masterA.id).length, 4);
  assert.ok(b.data.conflicts.every((c) => c.seriesId === masterA.id || c.id === clash.data.event.id));
});

test('API：统计与搜索按展开后的每一次计数（跳过的不算）', async () => {
  // 统计只算「今天及以前」：用过去 3 天（前天、昨天、今天）的每天重复
  const P = addDays(todayStr(), -2);
  const before = (await api('GET', '/stats?days=30')).data;
  const created = await api('POST', '/events', {
    title: '统计专用-重复', start: `${P}T07:00`, end: `${P}T08:00`, type: 'study', repeat: { freq: 'daily', until: todayStr() },
  });
  assert.equal(created.status, 201);
  const master = created.data.event;
  const mid = (await api('GET', '/stats?days=30')).data;
  assert.equal(mid.total - before.total, 3);
  // 完成前天、跳过昨天
  await api('PATCH', `/events/${master.id}~${P}/complete`, { completed: true });
  await api('POST', `/events/${master.id}~${addDays(P, 1)}/skip`, { skipped: true });
  const after = (await api('GET', '/stats?days=30')).data;
  assert.equal(after.total - before.total, 2); // 3 次 - 跳过 1 次
  assert.equal(after.completed - before.completed, 1);
  // 搜索：主记录命中，副标题带重复摘要
  const found = await api('GET', '/search?q=' + encodeURIComponent('统计专用-重复'));
  assert.equal(found.status, 200);
  const hit = found.data.items.find((it) => it.type === 'event' && it.id === master.id);
  assert.ok(hit);
  assert.match(hit.subtitle, /每天/);
  // 回收站：删除的是整条系列（主记录），恢复后各次都回来
  const del = await api('DELETE', `/events/${master.id}`);
  assert.equal(del.status, 200);
  const afterDel = await api('GET', `/events?from=${P}&to=${todayStr()}`);
  assert.equal(afterDel.data.filter((e) => e.seriesId === master.id).length, 0);
  const restored = await api('POST', `/trash/${del.data.trashId}/restore`);
  assert.equal(restored.status, 200);
  const afterRestore = await api('GET', `/events?from=${P}&to=${todayStr()}`);
  assert.equal(afterRestore.data.filter((e) => e.seriesId === master.id).length, 2);
});

test('API：重复日程的提醒按次排程（即将到来列表带这一次的 id），跳过 / 完成后不再提醒', async () => {
  const created = await api('POST', '/events', {
    title: '提醒-重复', start: `${D(0)}T09:00`, end: `${D(0)}T10:00`, reminderEnabled: true, reminderMinutes: 15,
    repeat: { freq: 'daily', until: D(3) },
  });
  assert.equal(created.status, 201);
  const master = created.data.event;
  const r1 = await api('GET', '/reminders');
  assert.equal(r1.status, 200);
  const ups = r1.data.upcoming.filter((u) => String(u.id).startsWith(master.id + '~'));
  assert.equal(ups.length, 4);
  assert.equal(ups[0].id, `${master.id}~${D(0)}`);
  const startMs = new Date(`${D(0)}T09:00`).getTime();
  assert.equal(ups[0].reminderNextAt, startMs - 15 * 60000);
  assert.equal(ups[0].track, null);
  // 跳过 D(1) → 即将到来里少了这一次
  await api('POST', `/events/${master.id}~${D(1)}/skip`, { skipped: true });
  const r2 = await api('GET', '/reminders');
  const ups2 = r2.data.upcoming.filter((u) => String(u.id).startsWith(master.id + '~'));
  assert.equal(ups2.length, 3);
  assert.ok(!ups2.some((u) => u.id === `${master.id}~${D(1)}`));
  // 完成 D(2) → 不再提醒
  await api('PATCH', `/events/${master.id}~${D(2)}/complete`, { completed: true });
  const r3 = await api('GET', '/reminders');
  const ups3 = r3.data.upcoming.filter((u) => String(u.id).startsWith(master.id + '~'));
  assert.equal(ups3.length, 2);
  assert.ok(!ups3.some((u) => u.id === `${master.id}~${D(2)}`));
});

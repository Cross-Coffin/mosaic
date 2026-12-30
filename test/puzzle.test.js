'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// puzzle.js 为零导入纯 ESM；经 data URL 加载避免 CJS package.json 触发的 typeless-module 告警（不可改 package.json type）
const puzzleSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'puzzle.js'), 'utf8');
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(puzzleSrc, 'utf8').toString('base64');
let P = null;
async function load() {
  if (!P) P = await import(moduleUrl);
  return P;
}

// 固定「今天」为 2026-12-30 12:00 本地时间，避免跨日测试漂移
const NOW = new Date(2026, 11, 30, 12, 0, 0);

function localIso(y, m1, d, h, min) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${y}-${pad(m1)}-${pad(d)}T${pad(h)}:${pad(min)}:00`;
}

test('MOSAIC 视角：周 = 含今天最近 7 天、月 = 最近 28 天、年 = 当年 1 月 1 日至今', async () => {
  const { makeMosaicRange } = await load();
  const w = makeMosaicRange('week', NOW);
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].ds, '2026-12-24');
  assert.equal(w.endDs, '2026-12-30');
  assert.equal(w.fileBase, 'mosaic-week-2026-12-30');

  const m = makeMosaicRange('month', NOW);
  assert.equal(m.days.length, 28);
  assert.equal(m.days[0].ds, '2026-12-03');
  assert.equal(m.endDs, '2026-12-30');
  assert.equal(m.fileBase, 'mosaic-month-2026-12-30');

  const y = makeMosaicRange('year', NOW);
  assert.equal(y.days.length, 364); // 2026 非闰年，第 364 天是 12-30
  assert.equal(y.days[0].ds, '2026-01-01');
  assert.equal(y.endDs, '2026-12-30');
  assert.equal(y.fileBase, 'mosaic-2026');

  // 未知 range 回退周；跨年周窗口正确
  const bad = makeMosaicRange('nope', NOW);
  assert.equal(bad.range, 'week');
  const cross = makeMosaicRange('week', new Date(2027, 0, 2, 10, 0));
  assert.equal(cross.days[0].ds, '2026-12-27');
  assert.equal(cross.endDs, '2027-01-02');
});

test('情绪七色色温映射与「当天最后一次打卡」规则（含 other.extra、平局 createdAt、无打卡平淡灰）', async () => {
  const { moodTempKey, latestTempByDay, collectMosaicBlocks, makeMosaicRange, TEMP_MOODS, FLAT_COLOR } = await load();
  assert.deepEqual(TEMP_MOODS.map((t) => t.color), ['#c3d1c0', '#e9c79f', '#e2b5b5', '#dfa38f', '#d8d4cb', '#b9c4d0', '#cbbcd6']);
  assert.equal(moodTempKey({ mood: 'calm' }), 'calm');
  assert.equal(moodTempKey({ mood: 'healed' }), 'calm');
  assert.equal(moodTempKey({ mood: 'happy' }), 'happy');
  assert.equal(moodTempKey({ mood: 'loved' }), 'warm');
  assert.equal(moodTempKey({ mood: 'excited' }), 'bright');
  assert.equal(moodTempKey({ mood: 'angry' }), 'bright');
  assert.equal(moodTempKey({ mood: 'other', extra: 'excited' }), 'bright');
  assert.equal(moodTempKey({ mood: 'other' }), 'flat');
  assert.equal(moodTempKey({ mood: 'anxious' }), 'tired');
  assert.equal(moodTempKey({ mood: 'sad' }), 'tired');
  assert.equal(moodTempKey({ mood: 'proud' }), 'moved');
  assert.equal(moodTempKey({ mood: 'wronged' }), 'moved');
  assert.equal(moodTempKey({ mood: 'unknown-id' }), 'flat');

  const moods = [
    { date: '2026-12-30', mood: 'happy', time: '09:00', createdAt: '2026-12-30T09:00:00' },
    { date: '2026-12-30', mood: 'loved', time: '21:30', createdAt: '2026-12-30T21:30:00' },
    { date: '2026-12-30', mood: 'calm', time: '12:00', createdAt: '2026-12-30T12:00:00' },
    { date: '2026-12-29', mood: 'proud', time: '08:00' },
    { date: '2026-12-29', mood: 'calm', time: '08:00', createdAt: '2026-12-29T08:00:05' },
  ];
  const map = latestTempByDay(moods);
  assert.equal(map.get('2026-12-30'), 'warm'); // 21:30 loved
  // 同 time 08:00 时 proud(createdAt='') 排前、calm(createdAt='...08:00:05') 排后，故最后一次为 calm
  assert.equal(map.get('2026-12-29'), 'calm');

  const info = makeMosaicRange('week', NOW);
  const blocks = collectMosaicBlocks({
    events: [
      { id: 'e1', title: '无心情日完成', completed: true, completedAt: localIso(2026, 12, 28, 10, 15) },
      { id: 'e2', title: '温暖日完成', completed: true, completedAt: localIso(2026, 12, 30, 11, 0) },
    ],
    moods,
    rangeInfo: info,
  });
  const b1 = blocks.find((b) => b.id === 'e1');
  const b2 = blocks.find((b) => b.id === 'e2');
  assert.equal(b1.color, FLAT_COLOR); // 12-28 无打卡 → 平淡 #d8d4cb
  assert.equal(b2.color, '#e2b5b5'); // 12-30 最后一次打卡 loved → warm #e2b5b5
});

test('色块口径：仅 completed===true，一事件一块，[completedAt−1h, completedAt) 分钟精确，跨午夜只画当日，反复完成取新 completedAt', async () => {
  const { collectMosaicBlocks, makeMosaicRange, buildPuzzleModel, puzzleSvgMarkup } = await load();
  const info = makeMosaicRange('week', NOW);
  const events = [
    { id: 'todo', title: '未完成', completed: false, start: localIso(2026, 12, 30, 10, 0), end: localIso(2026, 12, 30, 11, 0) },
    { id: 'odd', title: '未标记 completed', completedAt: localIso(2026, 12, 30, 10, 0) },
    { id: 'a', title: '09:17 完成', completed: true, completedAt: localIso(2026, 12, 30, 9, 17), start: localIso(2026, 12, 30, 7, 0), end: localIso(2026, 12, 30, 8, 0) },
    { id: 'b', title: '00:30 跨午夜', completed: true, completedAt: localIso(2026, 12, 29, 0, 30) },
    { id: 'old', title: '窗口外', completed: true, completedAt: localIso(2026, 12, 1, 10, 0) },
  ];
  const blocks = collectMosaicBlocks({ events, moods: [], rangeInfo: info });
  assert.equal(blocks.length, 2); // 未完成与窗口外不画
  const a = blocks.find((b) => b.id === 'a');
  assert.equal(a.startMin, 8 * 60 + 17); // 08:17，不看 start/end 字段
  assert.equal(a.endMin, 9 * 60 + 17);
  assert.equal(a.endMin - a.startMin, 60);
  const b = blocks.find((id) => id.id === 'b');
  assert.equal(b.ds, '2026-12-29'); // 归属 completedAt 所在日
  assert.equal(b.startMin, 0);
  assert.equal(b.endMin, 30); // 只画当日 00:00–00:30

  // 几何：块宽恰好 = 1 小时（plotW / 24），00:30 宽 = 0.5 小时
  const model = buildPuzzleModel({ range: 'week', now: NOW, width: 960, events, moods: [] });
  const svg = puzzleSvgMarkup(model);
  const rects = model.shapes.filter((s) => s.role === 'block');
  const ra = rects.find((r) => r.id === 'a');
  const rb = rects.find((r) => r.id === 'b');
  const lane = model.shapes.find((s) => s.role === 'lane');
  assert.ok(Math.abs(ra.w - lane.w / 24) < 1e-9);
  assert.ok(Math.abs(rb.w - lane.w / 48) < 1e-9);
  const hourW = lane.w / 24;
  assert.ok(Math.abs(ra.x - (lane.x + (8 + 17 / 60) * hourW)) < 1e-9); // 08:17 完成 → 左缘在 07:17
  assert.ok(Math.abs(rb.x - lane.x) < 1e-9); // 00:30 完成 → 左缘贴当日 00:00
  assert.ok(ra.x >= lane.x && ra.x + ra.w <= lane.x + lane.w + 1e-9);
  assert.equal(ra.rx, 0);
  // 纯色块：块 rect 上无文字，且 SVG 文本只有坐标轴标签（不含任何事件标题）
  assert.ok(!svg.includes('09:17 完成'));
  assert.ok(!svg.includes('data-mosaic-block="todo"'));
  assert.ok(!svg.includes('虚线') && !model.shapes.some((s) => s.dasharray || s.strokeDasharray));
});

test('覆盖顺序：普通 < 里程碑暖金 < 目标亮金；同层按完成时刻升序，后完成盖先完成；金色不受 mood 影响', async () => {
  const { buildPuzzleModel, MILESTONE_COLOR, GOAL_COLOR } = await load();
  const events = [
    { id: 'g1', title: '达成目标 · G', completed: true, completedAt: localIso(2026, 12, 30, 9, 0), achievementKind: 'goal', achievementRef: 'goal:gg' },
    { id: 'n2', title: '后完成普通', completed: true, completedAt: localIso(2026, 12, 30, 10, 0) },
    { id: 'm1', title: '里程碑', completed: true, completedAt: localIso(2026, 12, 30, 8, 0), achievementKind: 'milestone', achievementRef: 'ms:gg:m1' },
    { id: 'n1', title: '先完成普通', completed: true, completedAt: localIso(2026, 12, 30, 9, 30) },
    { id: 'g2', title: '晚目标', completed: true, completedAt: localIso(2026, 12, 30, 11, 0), achievementKind: 'goal', achievementRef: 'goal:g2' },
  ];
  const goals = [{ id: 'gg', title: '终极目标' }];
  const model = buildPuzzleModel({
    range: 'week', now: NOW, width: 960, events, goals,
    moods: [{ date: '2026-12-30', mood: 'calm', time: '08:00' }],
  });
  const ids = model.shapes.filter((s) => s.role === 'block').map((s) => s.id);
  assert.deepEqual(ids, ['n1', 'n2', 'm1', 'g1', 'g2']);
  const fills = Object.fromEntries(model.shapes.filter((s) => s.role === 'block').map((s) => [s.id, s.fill]));
  assert.equal(fills.m1, MILESTONE_COLOR);
  assert.equal(fills.m1, '#e8c77a');
  assert.equal(fills.g1, GOAL_COLOR);
  assert.equal(fills.g1, '#f2b83c');
  assert.notEqual(fills.n1, '#e8c77a');
  assert.equal(model.summaryText, '色块总数 5 · 里程碑达成 1 · 目标达成 2');
  assert.deepEqual(model.counts, { total: 5, normal: 2, milestone: 1, goal: 2 });

  // tooltip 三项：标题、完成时间、所属目标
  const tipG1 = model.shapes.find((s) => s.id === 'g1').tooltip;
  assert.deepEqual(tipG1, ['达成目标 · G', '完成时间 12月30日 09:00', '所属目标 终极目标']);
});

test('年视角：12 月 × 31 天，一格一天；多色块在格内按完成时刻叠细条（最早在上、最晚在下），不合并', async () => {
  const { buildPuzzleModel } = await load();
  const events = [
    { id: 'late', title: '晚', completed: true, completedAt: localIso(2026, 3, 10, 20, 0), achievementKind: 'goal', achievementRef: 'goal:x' },
    { id: 'early', title: '早', completed: true, completedAt: localIso(2026, 3, 10, 8, 0) },
    { id: 'mid', title: '中', completed: true, completedAt: localIso(2026, 3, 10, 13, 30) },
    { id: 'otherday', title: '另一天', completed: true, completedAt: localIso(2026, 2, 28, 9, 0) },
    { id: 'nextyear', title: '明年', completed: true, completedAt: localIso(2027, 1, 1, 9, 0) },
  ];
  const model = buildPuzzleModel({ range: 'year', now: NOW, width: 960, events });
  const cells = model.shapes.filter((s) => s.role === 'cell');
  assert.equal(cells.length, 365); // 非闰年 12×31 网格里的 365 个真实日期格
  const day10 = cells.find((c) => c.ds === '2026-03-10');
  const strips = model.shapes.filter((s) => s.role === 'block' && s.ds === '2026-03-10');
  assert.equal(strips.length, 3); // 不合并、一条 = 一色块
  assert.deepEqual(strips.map((s) => s.id), ['early', 'mid', 'late']); // 最早在上、最晚在下
  assert.ok(Math.abs(strips[0].y - day10.y) < 1e-6);
  assert.ok(strips[0].y < strips[1].y && strips[1].y < strips[2].y);
  assert.ok(Math.abs(strips[strips.length - 1].y + strips[strips.length - 1].h - (day10.y + day10.h)) < 0.01);
  // 不画 2 月 29 日、不含未来年份事件
  assert.ok(!cells.some((c) => c.ds === '2026-02-29'));
  assert.ok(!model.shapes.some((s) => s.id === 'nextyear'));
});

test('导出模型：白底、含标题/周期/七色温与双色温金图例/计数行，SVG 全属性配色可直接栅格化', async () => {
  const { buildPuzzleModel, puzzleSvgMarkup } = await load();
  const model = buildPuzzleModel({
    range: 'month', now: NOW, forExport: true, width: 1104,
    events: [{ id: 'x', title: '<b>特殊</b>', completed: true, completedAt: localIso(2026, 12, 20, 12, 30) }],
  });
  assert.ok(model.width >= 1200);
  assert.equal(model.legend.length, 9);
  assert.ok(model.shapes.some((s) => s.role === 'bg'));
  const svg = puzzleSvgMarkup(model, { forExport: true });
  assert.ok(svg.includes('fill="#e8c77a"'));
  assert.ok(svg.includes('fill="#f2b83c"'));
  assert.ok(!svg.includes('<b>')); // 标题未作为标签注入 SVG 文本
});

test('反复完成：取消再勾选后 completedAt 更新，色块搬到新时刻且不保留历史副本', async () => {
  const { buildPuzzleModel } = await load();
  const ev = { id: 'r1', title: '重复完成', completed: true, completedAt: localIso(2026, 12, 30, 9, 10) };
  const first = buildPuzzleModel({ range: 'week', now: NOW, width: 960, events: [ev] });
  assert.equal(first.shapes.filter((s) => s.role === 'block').length, 1);

  ev.completed = false;
  delete ev.completedAt;
  const cancelled = buildPuzzleModel({ range: 'week', now: NOW, width: 960, events: [ev] });
  assert.equal(cancelled.shapes.filter((s) => s.role === 'block').length, 0);

  ev.completed = true;
  ev.completedAt = localIso(2026, 12, 30, 15, 45);
  const again = buildPuzzleModel({ range: 'week', now: NOW, width: 960, events: [ev] });
  const rects = again.shapes.filter((s) => s.role === 'block');
  assert.equal(rects.length, 1);
  const ra = first.shapes.find((s) => s.role === 'block');
  assert.notEqual(Math.round(rects[0].x), Math.round(ra.x));
});

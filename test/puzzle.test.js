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

test('周视角：7 行横条零间隙紧贴，1 小时事件块保持正方形（块高 = 行高 = 小时宽）', async () => {
  const { buildPuzzleModel } = await load();
  const model = buildPuzzleModel({
    range: 'week', now: NOW, width: 960,
    events: [
      { id: 'e1', title: '第一行 08:15', completed: true, completedAt: localIso(2026, 12, 24, 8, 15) },
      { id: 'e2', title: '第二行 09:15', completed: true, completedAt: localIso(2026, 12, 25, 9, 15) },
    ],
  });
  const lanes = model.shapes.filter((s) => s.role === 'lane');
  assert.equal(lanes.length, 7);
  for (let i = 0; i < 7; i++) {
    assert.equal(lanes[i].rx, 0);
    if (i > 0) assert.ok(Math.abs(lanes[i].y - (lanes[i - 1].y + lanes[i - 1].h)) < 1e-9, '相邻两行横条必须零间隙紧贴');
  }
  const r1 = model.shapes.find((s) => s.role === 'block' && s.id === 'e1');
  const r2 = model.shapes.find((s) => s.role === 'block' && s.id === 'e2');
  assert.equal(r1.h, lanes[0].h); // 色块满行高，纵向无缝堆叠
  assert.ok(Math.abs(r1.w - r1.h) < 1e-9, '周 1h 事件块宽 = 高（正方形）');
  assert.ok(Math.abs(r2.w - r2.h) < 1e-9);
  assert.ok(Math.abs(lanes[0].w / lanes[0].h - 24) < 1e-9, '每行 24 个正方形单位');
  assert.ok(Math.abs(r2.y - (r1.y + r1.h)) < 1e-9); // 相邻日色块纵向直接堆叠
  const plotH = lanes[6].y + lanes[6].h - lanes[0].y;
  assert.ok(Math.abs(lanes[0].w / plotH - 24 / 7) < 1e-9, '整体比例由 24×7 正方形网格自然决定');
});

test('月视角：四周 2×2 完全无缝贴合，事件块保持正方形、左右外轴各标 14 天、每事件一块', async () => {
  const { buildPuzzleModel } = await load();
  const events = [
    { id: 'w1', title: '第一周事件', completed: true, completedAt: localIso(2026, 12, 5, 10, 30) },
    { id: 'w2', title: '第二周事件', completed: true, completedAt: localIso(2026, 12, 12, 14, 45) },
    { id: 'w3', title: '第三周事件', completed: true, completedAt: localIso(2026, 12, 20, 18, 0) },
    { id: 'w4', title: '第四周事件', completed: true, completedAt: localIso(2026, 12, 28, 23, 50) },
  ];
  const model = buildPuzzleModel({ range: 'month', now: NOW, width: 960, events });
  assert.ok(!model.texts.some((t) => t.role === 'quad-label'));
  const dayLabels = model.texts.filter((t) => t.role === 'day-label');
  assert.equal(dayLabels.length, 28);
  assert.equal(dayLabels.filter((t) => t.anchor === 'end').length, 14);
  assert.equal(dayLabels.filter((t) => t.anchor === 'start').length, 14);

  const lanes = model.shapes.filter((s) => s.role === 'lane');
  assert.equal(lanes.length, 28);
  const byDs = Object.fromEntries(lanes.map((l) => [l.ds, l]));
  // 四宫格象限坐标：左上 = w1 所在格，右上 = w2，左下 = w3，右下 = w4
  assert.ok(byDs['2026-12-03'].x < byDs['2026-12-10'].x, '第2周排在第1周右侧');
  assert.ok(byDs['2026-12-03'].y < byDs['2026-12-17'].y, '第3周排在第1周下方');
  assert.ok(Math.abs(byDs['2026-12-10'].y - byDs['2026-12-03'].y) < 1e-9);
  assert.equal(byDs['2026-12-17'].x, byDs['2026-12-03'].x);
  assert.equal(byDs['2026-12-24'].x, byDs['2026-12-10'].x);
  assert.ok(Math.abs(byDs['2026-12-24'].y - byDs['2026-12-17'].y) < 1e-9);

  // 宫格之间零间隙：左右象限水平紧贴，上下象限垂直紧贴，整条中缝外没有任何断开
  assert.ok(Math.abs(byDs['2026-12-10'].x - (byDs['2026-12-03'].x + byDs['2026-12-03'].w)) < 1e-9, '左右宫格零水平缝');
  assert.ok(Math.abs(byDs['2026-12-17'].y - (byDs['2026-12-09'].y + byDs['2026-12-09'].h)) < 1e-9, '上下宫格零垂直缝');
  assert.ok(Math.abs(byDs['2026-12-24'].y - (byDs['2026-12-16'].y + byDs['2026-12-16'].h)) < 1e-9, '右列上下宫格零垂直缝');
  for (const gx of [byDs['2026-12-03'].x, byDs['2026-12-10'].x]) {
    const col = lanes.filter((l) => l.x === gx).sort((a, b) => a.y - b.y);
    assert.equal(col.length, 14);
    for (let i = 1; i < col.length; i++) {
      assert.ok(Math.abs(col[i].y - (col[i - 1].y + col[i - 1].h)) < 1e-9, '整列 14 行相邻横条零间隙');
    }
  }
  const slabW = byDs['2026-12-10'].x + byDs['2026-12-10'].w - byDs['2026-12-03'].x;
  const slabH = byDs['2026-12-23'].y + byDs['2026-12-23'].h - byDs['2026-12-03'].y;
  assert.ok(Math.abs(slabW / slabH - 48 / 14) < 1e-9, '月整体比例由 48×14 正方形网格自然决定（不锁 6:5）');

  // 每个事件一块且精确落在所属周象限与分钟位置
  const bw1 = model.shapes.find((s) => s.role === 'block' && s.id === 'w1');
  const bw4 = model.shapes.find((s) => s.role === 'block' && s.id === 'w4');
  assert.equal(model.shapes.filter((s) => s.role === 'block').length, 4);
  assert.equal(bw1.y, byDs['2026-12-05'].y);
  assert.equal(bw4.y, byDs['2026-12-28'].y);
  assert.ok(Math.abs(bw1.w - byDs['2026-12-05'].w / 24) < 1e-6);
  assert.ok(Math.abs(bw1.w - bw1.h) < 1e-9 && Math.abs(bw4.w - bw4.h) < 1e-9, '月 1h 事件块为正方形');
  const hourW4 = byDs['2026-12-28'].w / 24;
  assert.ok(Math.abs(bw4.x - (byDs['2026-12-28'].x + (22 + 50 / 60) * hourW4)) < 1e-6); // 23:50 完成 → 左缘 22:50
});

test('年视角：12 个月块零缝拼成马赛克面且事件块为正方形，颗粒度精确到事件、不按天合并且不漏月末', async () => {
  const { buildPuzzleModel } = await load();
  const events = [
    { id: 'm3d10a', title: '3/10 早', completed: true, completedAt: localIso(2026, 3, 10, 8, 10) },
    { id: 'm3d10b', title: '3/10 中', completed: true, completedAt: localIso(2026, 3, 10, 13, 20) },
    { id: 'm3d10c', title: '3/10 晚目标', completed: true, completedAt: localIso(2026, 3, 10, 20, 30), achievementKind: 'goal', achievementRef: 'goal:x' },
    { id: 'd29', title: '3/29', completed: true, completedAt: localIso(2026, 3, 29, 9, 0) },
    { id: 'd30', title: '3/30', completed: true, completedAt: localIso(2026, 3, 30, 10, 0) },
    { id: 'd31', title: '3/31', completed: true, completedAt: localIso(2026, 3, 31, 11, 0) },
    { id: 'jan', title: '1/1', completed: true, completedAt: localIso(2026, 1, 1, 7, 0) },
    { id: 'dec', title: '12/20', completed: true, completedAt: localIso(2026, 12, 20, 15, 0) },
    { id: 'nextyear', title: '明年', completed: true, completedAt: localIso(2027, 1, 1, 9, 0) },
  ];
  const model = buildPuzzleModel({ range: 'year', now: NOW, width: 960, events });

  const monthLabels = model.texts.filter((t) => t.role === 'month-label').map((t) => t.text);
  assert.deepEqual(monthLabels, Array.from({ length: 12 }, (_, i) => `${i + 1}月`));
  const labelsPos = model.texts.filter((t) => t.role === 'month-label');
  // 3 列布局：1/2/3 月同一行，4 月换行，7 月再换行
  assert.equal(labelsPos[0].y, labelsPos[1].y);
  assert.equal(labelsPos[1].y, labelsPos[2].y);
  assert.ok(labelsPos[3].y > labelsPos[2].y && labelsPos[6].y > labelsPos[3].y);

  // 同一天 3 个完成事件 = 3 个独立色块（绝不合并成一条或按天压扁），宽度为小时宽、高度为行高
  const dayBlocks = model.shapes.filter((s) => s.role === 'block' && s.ds === '2026-03-10');
  assert.deepEqual(dayBlocks.map((s) => s.id), ['m3d10a', 'm3d10b', 'm3d10c']);
  const lane310 = model.shapes.find((s) => s.role === 'lane' && s.ds === '2026-03-10');
  for (const b of dayBlocks) {
    assert.ok(Math.abs(b.y - lane310.y) < 1e-9);
    assert.ok(Math.abs(b.h - lane310.h) < 1e-9);
    assert.ok(b.w < lane310.w / 10); // 块宽约为 1 小时（横条宽的 1/24），不是整行宽
    assert.ok(Math.abs(b.w - b.h) < 1e-9, '年视角 1h 事件块同样为正方形（w = h）');
  }

  // 月末 29/30/31 日各有独立 lane 且紧贴续行，一天不丢
  for (const ds of ['2026-03-29', '2026-03-30', '2026-03-31']) {
    assert.ok(model.shapes.some((s) => s.role === 'lane' && s.ds === ds), `${ds} 必须存在`);
    assert.ok(model.shapes.some((s) => s.role === 'block' && s.ds === ds), `${ds} 色块必须画出`);
  }
  const l29 = model.shapes.find((s) => s.role === 'lane' && s.ds === '2026-03-29');
  const l30 = model.shapes.find((s) => s.role === 'lane' && s.ds === '2026-03-30');
  const l31 = model.shapes.find((s) => s.role === 'lane' && s.ds === '2026-03-31');
  assert.ok(Math.abs(l29.y - (l30.y - l30.h)) < 1e-6);
  assert.ok(Math.abs(l30.y - (l31.y - l31.h)) < 1e-6);

  // 月与月之间零月份缝：1 月右列右缘紧贴 2 月左列左缘；3 月下半月不满 16 行处由 filler 无缝补齐、紧贴 4 月顶部
  const lanes = model.shapes.filter((s) => s.role === 'lane');
  const janLanes = lanes.filter((l) => l.ds.startsWith('2026-01-'));
  const febLanes = lanes.filter((l) => l.ds.startsWith('2026-02-'));
  const aprLanes = lanes.filter((l) => l.ds.startsWith('2026-04-'));
  const janRight = Math.max(...janLanes.map((l) => l.x + l.w));
  const febMinX = Math.min(...febLanes.map((l) => l.x));
  assert.ok(Math.abs(janRight - febMinX) < 1e-6, '1月与2月之间零水平月份缝');
  const aprTop = Math.min(...aprLanes.map((l) => l.y));
  const marFiller = model.shapes.find((s) => s.role === 'filler' && Math.abs(s.x - l31.x) < 1e-6 && Math.abs(s.y - (l31.y + l31.h)) < 1e-6);
  assert.ok(marFiller, '3 月右半短行下方有无缝隙底色 filler');
  assert.ok(Math.abs((marFiller.y + marFiller.h) - aprTop) < 1e-6, 'filler 底边紧贴 4 月顶部，零垂直月份缝');
  const l316 = lanes.find((l) => l.ds === '2026-03-16');
  assert.ok(Math.abs((l316.y + l316.h) - aprTop) < 1e-6, '3 月上半月末行底边同样紧贴 4 月顶部');
  const allL = Math.min(...lanes.map((l) => l.x));
  const allR = Math.max(...lanes.map((l) => l.x + l.w));
  const allB = Math.max(...lanes.map((l) => l.y + l.h));
  const allT = Math.min(...lanes.map((l) => l.y));
  assert.ok(Math.abs((allR - allL) / (allB - allT) - 144 / 64) < 1e-9, '年整体比例由 3×48 : 4×16 正方形网格自然决定');

  // 平年 2 月无 29 日；1–12 月完整 365 天 lane；未来年事件不画
  assert.ok(!model.shapes.some((s) => s.ds === '2026-02-29'));
  assert.equal(model.shapes.filter((s) => s.role === 'lane').length, 365);
  assert.ok(!model.shapes.some((s) => s.id === 'nextyear'));
});

test('年视角闰年 2 月 29 日也精确到事件色块', async () => {
  const { buildPuzzleModel } = await load();
  const model = buildPuzzleModel({
    range: 'year', now: new Date(2028, 5, 15, 12, 0), width: 960,
    events: [{ id: 'leap', title: '闰日完成', completed: true, completedAt: localIso(2028, 2, 29, 10, 15) }],
  });
  assert.ok(model.shapes.some((s) => s.role === 'lane' && s.ds === '2028-02-29'));
  assert.ok(model.shapes.some((s) => s.role === 'block' && s.id === 'leap' && s.ds === '2028-02-29'));
});

test('画布边界：周/月/年屏幕与导出模型所有 lane 与色块均完整落在 viewBox 内不被裁切', async () => {
  const { buildPuzzleModel } = await load();
  const now = new Date('2026-12-30T12:00:00');
  const sqEvents = [
    { id: 'sq1', title: 's1', completed: true, completedAt: localIso(2026, 12, 29, 9, 23) },
    { id: 'sq2', title: 's2', completed: true, completedAt: localIso(2026, 6, 15, 14, 7) },
    { id: 'sq3', title: 's3', completed: true, completedAt: localIso(2026, 3, 3, 22, 51) },
  ];
  const textWidth = (t) => Array.from(t.text).reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? t.size : t.size * 0.56), 0);
  for (const range of ['week', 'month', 'year']) {
    for (const w of [320, 480, 900, 1200]) {
      for (const forExport of [false, true]) {
        const model = buildPuzzleModel({ range, now, width: w, events: sqEvents, moods: [], goals: [], forExport });
        for (const r of model.shapes.filter((s) => s.role === 'block')) {
          assert.ok(Math.abs(r.w - r.h) < 1e-6, `${range}@${w}${forExport ? '(export)' : ''} 1h 事件块不是正方形: w=${r.w} h=${r.h}`);
        }
        const rects = model.shapes.filter((r) => r.role === 'lane' || r.role === 'block');
        for (const r of rects) {
          assert.ok(r.x >= -1e-6 && r.x + r.w <= model.width + 1e-6, range + ' lane/block 超出右边界: ' + (r.x + r.w) + ' > ' + model.width);
          assert.ok(r.y >= -1e-6 && r.y + r.h <= model.height + 1e-6, range + ' lane/block 超出下边界');
        }
        const boxes = model.texts.map((t) => {
          const tw = textWidth(t);
          const x0 = t.anchor === 'end' ? t.x - tw : t.anchor === 'middle' ? t.x - tw / 2 : t.x;
          return { x0, x1: x0 + tw, y0: t.y - t.size * 0.9, y1: t.y + t.size * 0.2 };
        });
        for (const b of boxes) {
          assert.ok(b.x0 >= -1e-6 && b.x1 <= model.width + 1e-6, `${range}@${w} 文字超出画布横向: [${b.x0},${b.x1}] > ${model.width} (${JSON.stringify(b)})`);
        }
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i], b = boxes[j];
            const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
            const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
            assert.ok(ox <= 1 || oy <= 1, `${range}@${w} 文字重叠: [${a.x0.toFixed(1)},${a.x1.toFixed(1)},${a.y0.toFixed(1)}] vs [${b.x0.toFixed(1)},${b.x1.toFixed(1)},${b.y0.toFixed(1)}]`);
          }
        }
      }
    }
  }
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

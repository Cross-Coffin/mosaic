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
const pad = (n) => String(n).padStart(2, '0');
function localIso(y, m1, d, h, min) {
  return `${y}-${pad(m1)}-${pad(d)}T${pad(h)}:${pad(min)}:00`;
}
function ev(over = {}) {
  return {
    id: 'e', title: '事件', type: 'work', completed: true,
    completedAt: localIso(2026, 12, 30, 14, 5),
    ...over,
  };
}
function mood(over = {}) {
  return { id: 'm', mood: 'happy', createdAt: localIso(2026, 12, 30, 9, 30), ...over };
}
const GOALS = [{ id: 'g1', title: '学 Three.js' }];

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

test('砖块颜色：日程按事件类型五色，心情按情绪板块每个心情各自取色，成就保持金色', async () => {
  const { EVENT_TYPES, EVENT_TYPE_MAP, MOOD_TILES, MOOD_TILE_MAP, MILESTONE_COLOR, GOAL_COLOR, moodColor, moodTileKey } = await load();
  assert.deepEqual(EVENT_TYPES.map((t) => [t.key, t.color]), [
    ['work', '#6c5ce7'], ['study', '#4d96ff'], ['life', '#2ecc71'], ['health', '#ff6b6b'], ['other', '#a8b0bf'],
  ]);
  assert.equal(EVENT_TYPE_MAP.study.label, '学习');
  assert.equal(MILESTONE_COLOR, '#e8c77a');
  assert.equal(GOAL_COLOR, '#f2b83c');

  const expected = {
    happy: '#ffa94d', calm: '#2ecc71', neutral: '#a8b0bf', sad: '#4d96ff', angry: '#ff6b6b', anxious: '#6c5ce7',
    excited: '#ffa94d', proud: '#6c5ce7', loved: '#ff6b6b', wronged: '#4d96ff', tired: '#a8b0bf', healed: '#2ecc71',
  };
  assert.equal(MOOD_TILES.length, 12);
  for (const [key, color] of Object.entries(expected)) {
    assert.equal(MOOD_TILE_MAP[key].color, color, key);
    assert.equal(moodColor({ mood: key }), color, key);
    assert.equal(moodTileKey({ mood: 'other', extra: key }), key);
  }
  assert.equal(moodColor({ mood: 'other' }), '#a8b0bf');
  assert.equal(moodColor({ mood: 'other', extra: 'unknown' }), '#a8b0bf');
  assert.equal(moodColor({ mood: 'unknown' }), '#a8b0bf');
  assert.equal(moodColor(null), '#a8b0bf');
});

test('砖块口径：仅 completed===true 的事件；完成时刻分钟精确；心情按 createdAt 写入时间入墙', async () => {
  const { makeMosaicRange, collectMosaicBricks } = await load();
  const info = makeMosaicRange('week', NOW);
  const events = [
    ev({ id: 'todo', completed: false, completedAt: localIso(2026, 12, 29, 10, 0) }),
    ev({ id: 'done', title: '写周报', type: 'work', completedAt: localIso(2026, 12, 30, 14, 5) }),
    ev({ id: 'early', completedAt: localIso(2026, 12, 23, 23, 59) }), // 窗外
  ];
  const moods = [
    mood({ id: 'm1', mood: 'happy', createdAt: localIso(2026, 12, 30, 9, 30), note: '今天很好' }),
    mood({ id: 'm2', mood: 'other', extra: 'excited', createdAt: localIso(2026, 12, 29, 8, 1) }),
    mood({ id: 'm3', mood: 'calm', createdAt: localIso(2026, 12, 23, 23, 59) }), // 按写入时间在窗外
  ];
  const bricks = collectMosaicBricks({ events, moods, rangeInfo: info });
  assert.deepEqual(bricks.map((b) => b.id).sort(), ['event:done', 'mood:m1', 'mood:m2']);

  const done = bricks.find((b) => b.id === 'event:done');
  assert.equal(done.source, 'event');
  assert.equal(done.kind, 'event');
  assert.equal(done.color, '#6c5ce7');
  assert.equal(done.ts, new Date(2026, 11, 30, 14, 5).getTime());
  assert.equal(done.timeLabel, '12月30日 14:05');
  assert.equal(done.title, '写周报');
  assert.equal(done.ds, '2026-12-30');

  const m1 = bricks.find((b) => b.id === 'mood:m1');
  assert.equal(m1.source, 'mood');
  assert.equal(m1.kind, 'mood');
  assert.equal(m1.color, '#ffa94d');
  assert.equal(m1.title, '开心');
  assert.equal(m1.emoji, '😊');
  assert.equal(m1.note, '今天很好');
  assert.equal(m1.ts, new Date(2026, 11, 30, 9, 30).getTime());

  const m2 = bricks.find((b) => b.id === 'mood:m2');
  assert.equal(m2.color, '#ffa94d');
  assert.equal(m2.title, '兴奋');
  assert.equal(m2.emoji, '🤩');
  assert.equal(m2.tileKey, 'excited');
});

test('砖块口径：反复完成只保留最新 completedAt；没有 createdAt 的旧心情退回 date + time；跨午夜仍是一块', async () => {
  const { makeMosaicRange, collectMosaicBricks } = await load();
  const info = makeMosaicRange('week', NOW);
  const first = collectMosaicBricks({ events: [ev({ id: 'x', completedAt: localIso(2026, 12, 28, 10, 0) })], rangeInfo: info });
  const second = collectMosaicBricks({ events: [ev({ id: 'x', completedAt: localIso(2026, 12, 30, 0, 30) })], rangeInfo: info });
  assert.equal(first.length, 1);
  assert.equal(second.length, 1);
  assert.equal(second[0].ts, new Date(2026, 11, 30, 0, 30).getTime());
  assert.equal(second[0].ds, '2026-12-30');
  assert.equal(second[0].color, '#6c5ce7');
  // 新砖带不再切 [completedAt−1h, completedAt) 的 24h 轴片段
  assert.equal('startMin' in second[0], false);
  assert.equal('endMin' in second[0], false);

  const legacy = collectMosaicBricks({
    moods: [{ id: 'old', mood: 'sad', date: '2026-12-29', time: '07:45' }],
    rangeInfo: info,
  });
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].ts, new Date(2026, 11, 29, 7, 45).getTime());
  assert.equal(legacy[0].color, '#4d96ff');
  assert.equal(legacy[0].timeLabel, '12月29日 07:45');
});

test('成就事件：里程碑暖金 / 目标亮金不受 mood 与事件类型影响；普通事件按 type 着色并可带所属目标', async () => {
  const { makeMosaicRange, collectMosaicBricks } = await load();
  const info = makeMosaicRange('week', NOW);
  const events = [
    ev({ id: 'study', title: '读书', type: 'study' }),
    ev({ id: 'life', title: '散步', type: 'life' }),
    ev({ id: 'health', title: '跑步', type: 'health' }),
    ev({ id: 'other', title: '杂事', type: 'other' }),
    ev({ id: 'bad', title: '未知类型', type: 'weird' }),
    ev({ id: 'ms', title: '完成里程碑 · 发布', type: 'work', achievementKind: 'milestone', achievementRef: 'ms:g1:m1', goalId: 'g1', completedAt: localIso(2026, 12, 30, 10, 0) }),
    ev({ id: 'goal', title: '达成目标 · 学 Three.js', type: 'work', achievementKind: 'goal', achievementRef: 'goal:g1', completedAt: localIso(2026, 12, 30, 11, 0) }),
  ];
  const moods = [mood({ id: 'angry', mood: 'angry', createdAt: localIso(2026, 12, 30, 12, 0) })];
  const bricks = collectMosaicBricks({ events, moods, goals: GOALS, rangeInfo: info });
  const byId = new Map(bricks.map((b) => [b.id, b]));
  assert.equal(byId.get('event:study').color, '#4d96ff');
  assert.equal(byId.get('event:life').color, '#2ecc71');
  assert.equal(byId.get('event:health').color, '#ff6b6b');
  assert.equal(byId.get('event:other').color, '#a8b0bf');
  assert.equal(byId.get('event:bad').color, '#a8b0bf');
  assert.equal(byId.get('event:bad').typeLabel, '其他');

  const ms = byId.get('event:ms');
  assert.equal(ms.kind, 'milestone');
  assert.equal(ms.color, '#e8c77a');
  assert.equal(ms.goalTitle, '学 Three.js');
  const goal = byId.get('event:goal');
  assert.equal(goal.kind, 'goal');
  assert.equal(goal.color, '#f2b83c');
  assert.equal(goal.goalTitle, '学 Three.js');
  assert.equal(byId.get('mood:angry').color, '#ff6b6b');

  const counts = { milestone: bricks.filter((b) => b.kind === 'milestone').length, goal: bricks.filter((b) => b.kind === 'goal').length };
  assert.deepEqual(counts, { milestone: 1, goal: 1 });
});

test('排序：所有砖按发生时刻升序；同一时刻按普通 < 里程碑 < 目标达成，再按来源与 id 稳定排序', async () => {
  const { makeMosaicRange, collectMosaicBricks } = await load();
  const info = makeMosaicRange('week', NOW);
  const t = localIso(2026, 12, 29, 12, 0);
  const events = [
    ev({ id: 'b', completedAt: localIso(2026, 12, 29, 13, 0) }),
    ev({ id: 'goal', achievementKind: 'goal', achievementRef: 'goal:g1', completedAt: t }),
    ev({ id: 'ms', achievementKind: 'milestone', achievementRef: 'ms:g1:m1', completedAt: t }),
    ev({ id: 'normal', completedAt: t }),
    ev({ id: 'a', completedAt: t }),
    ev({ id: 'early', completedAt: localIso(2026, 12, 24, 0, 0) }),
  ];
  const moods = [mood({ id: 'mood', createdAt: t })];
  const bricks = collectMosaicBricks({ events, moods, rangeInfo: info });
  assert.deepEqual(bricks.map((b) => b.id), [
    'event:early', 'event:a', 'event:normal', 'mood:mood', 'event:ms', 'event:goal', 'event:b',
  ]);
  // 排序与真实时间一致
  for (let i = 1; i < bricks.length; i++) assert.ok(bricks[i].ts >= bricks[i - 1].ts);
});

test('图例与计数：五类日程 + 十二种心情 + 两种成就；summary 只统计砖块，不参与下方数据统计', async () => {
  const { buildMosaicModel, buildLegendGroups } = await load();
  const groups = buildLegendGroups();
  assert.deepEqual(groups.map((g) => g.key), ['event', 'mood', 'achievement']);
  assert.deepEqual(groups.map((g) => g.items.length), [5, 12, 2]);
  assert.equal(groups[2].items[0].color, '#e8c77a');
  assert.equal(groups[2].items[1].color, '#f2b83c');
  assert.equal(groups[1].items.find((i) => i.key === 'excited').color, '#ffa94d');
  assert.equal(groups[1].items.find((i) => i.key === 'healed').color, '#2ecc71');

  const model = buildMosaicModel({
    range: 'week', now: NOW, width: 1104,
    events: [
      ev({ id: 'w', type: 'work', completedAt: localIso(2026, 12, 29, 10, 0) }),
      ev({ id: 's', type: 'study', completedAt: localIso(2026, 12, 29, 11, 0) }),
      ev({ id: 'l', type: 'life', completedAt: localIso(2026, 12, 29, 12, 0) }),
      ev({ id: 'ms', achievementKind: 'milestone', achievementRef: 'ms:g1:m1', completedAt: localIso(2026, 12, 29, 13, 0) }),
      ev({ id: 'goal', achievementKind: 'goal', achievementRef: 'goal:g1', completedAt: localIso(2026, 12, 29, 14, 0) }),
      ev({ id: 'todo', completed: false }),
    ],
    moods: [
      mood({ id: 'm1', createdAt: localIso(2026, 12, 29, 15, 0) }),
      mood({ id: 'm2', mood: 'calm', createdAt: localIso(2026, 12, 29, 16, 0) }),
    ],
  });
  assert.deepEqual(model.counts, { total: 7, events: 5, moods: 2, milestone: 1, goal: 1 });
  assert.equal(model.summaryText, '色块 7 · 日程 5 · 心情 2 · 里程碑 1 · 目标达成 1');
  assert.equal(model.ariaLabel, `MOSAIC ${model.label}：${model.summaryText}`);
  assert.equal(model.empty, false);
  assert.equal(model.texts.length, 0);
});

test('悬停信息：普通事件（类型 + 完成时间 + 所属目标）、成就、心情各自成行', async () => {
  const { makeMosaicRange, collectMosaicBricks, brickTooltipLines } = await load();
  const info = makeMosaicRange('week', NOW);
  const events = [
    ev({ id: 'n', title: '写周报', type: 'work', goalId: 'g1', completedAt: localIso(2026, 12, 30, 14, 5) }),
    ev({ id: 'ms', title: '完成里程碑 · 发布', achievementKind: 'milestone', achievementRef: 'ms:g1:m1', completedAt: localIso(2026, 12, 30, 10, 0) }),
    ev({ id: 'goal', title: '达成目标 · 学 Three.js', achievementKind: 'goal', achievementRef: 'goal:g1', completedAt: localIso(2026, 12, 30, 11, 0) }),
  ];
  const moods = [
    mood({ id: 'm1', note: '今天很好' }),
    mood({ id: 'm2', mood: 'calm', createdAt: localIso(2026, 12, 30, 9, 40), note: '' }),
  ];
  const bricks = collectMosaicBricks({ events, moods, goals: GOALS, rangeInfo: info });
  const byId = new Map(bricks.map((b) => [b.id, b]));
  assert.deepEqual(brickTooltipLines(byId.get('event:n')), ['写周报', '工作 · 完成 12月30日 14:05', '所属目标 学 Three.js']);
  assert.deepEqual(brickTooltipLines(byId.get('event:ms')), ['完成里程碑 · 发布', '里程碑达成 · 12月30日 10:00', '所属目标 学 Three.js']);
  assert.deepEqual(brickTooltipLines(byId.get('event:goal')), ['达成目标 · 学 Three.js', '目标达成 · 12月30日 11:00', '所属目标 学 Three.js']);
  assert.deepEqual(brickTooltipLines(byId.get('mood:m1')), ['😊 开心', '心情记录 · 12月30日 09:30', '今天很好']);
  assert.deepEqual(brickTooltipLines(byId.get('mood:m2')), ['😌 平静', '心情记录 · 12月30日 09:40']);
  assert.deepEqual(brickTooltipLines(null), []);
});

function assertWall(model, W) {
  const { cols, brickSize, rows, offsetX, wallWidth } = model.geometry;
  assert.equal(model.width, W);
  assert.equal(model.height, rows * brickSize);
  assert.equal(wallWidth, cols * brickSize);
  assert.equal(model.shapes.length, model.blocks.length);
  assert.ok(model.width - wallWidth < cols, '余量小于一列，砖墙水平居中');
  assert.equal(offsetX, Math.floor((W - wallWidth) / 2));
  for (let i = 0; i < model.shapes.length; i++) {
    const s = model.shapes[i];
    assert.equal(s.type, 'rect');
    assert.equal(s.role, 'brick');
    assert.equal(s.rx, 0);
    assert.equal(s.w, brickSize);
    assert.equal(s.h, brickSize);
    assert.equal(s.x, offsetX + (i % cols) * brickSize);
    assert.equal(s.y, Math.floor(i / cols) * brickSize);
    assert.equal(s.fill, model.blocks[i].color);
    assert.ok(s.x >= 0 && s.x + s.w <= W + 1e-9);
    assert.ok(s.y >= 0 && s.y + s.h <= model.height + 1e-9);
    if (i > 0) {
      const prev = model.shapes[i - 1];
      if (i % cols === 0) {
        assert.equal(s.y, prev.y + brickSize);
        assert.equal(s.x, offsetX);
      } else {
        assert.equal(s.y, prev.y);
        assert.equal(s.x, prev.x + brickSize);
      }
    }
  }
}

test('几何：等大方砖、零缝密铺、整数坐标；周 12 列 / 月 24 列 / 年 24 列（窄屏 8 / 12 / 12）', async () => {
  const { buildMosaicModel } = await load();
  const events = Array.from({ length: 130 }, (_, i) => ev({
    id: `e${i}`, title: `事件 ${i}`,
    completedAt: localIso(2026, 12, 3 + (i % 28), (i * 7) % 24, (i * 13) % 60),
  }));
  const moods = Array.from({ length: 38 }, (_, i) => mood({
    id: `m${i}`, mood: ['happy', 'calm', 'sad', 'angry', 'anxious', 'neutral'][i % 6],
    createdAt: localIso(2026, 12, 3 + (i % 28), (i * 5) % 24, (i * 17) % 60),
  }));
  for (const range of ['week', 'month', 'year']) {
    for (const W of [1104, 900, 640, 600, 360]) {
      const model = buildMosaicModel({ range, now: NOW, width: W, events, moods });
      assertWall(model, W);
      const narrow = W < 640;
      const cols = range === 'week' ? (narrow ? 8 : 12) : (narrow ? 12 : 24);
      assert.equal(model.geometry.cols, cols, `${range} @ ${W}`);
      assert.equal(model.geometry.brickSize, Math.floor(W / cols));
      assert.equal(model.geometry.rows, Math.ceil(model.blocks.length / cols));
    }
  }
});

test('年视图：一面连续的墙，不按月分组、不写月份标题、不按天合并；顺序就是时间顺序', async () => {
  const { buildMosaicModel } = await load();
  const events = [];
  for (let i = 0; i < 100; i++) {
    const month = i % 12;
    const day = 1 + (i % 20);
    events.push(ev({
      id: `y${i}`, title: `第 ${i} 件`, type: ['work', 'study', 'life', 'health', 'other'][i % 5],
      completedAt: localIso(2026, month + 1, day, (i * 3) % 24, (i * 11) % 60),
    }));
  }
  const model = buildMosaicModel({ range: 'year', now: NOW, width: 1104, events });
  assert.equal(model.blocks.length, 100);
  assert.equal(model.shapes.length, 100);
  // 年与月同宽（24 列），不按月分墙；100 块砖自然叠成 5 行
  assert.equal(model.geometry.cols, 24);
  assert.equal(model.geometry.brickSize, 46);
  assert.equal(model.geometry.rows, 5);
  assert.equal(model.height, 230);
  assert.equal(model.texts.length, 0, '年视图没有月份标题或任何格内文字');
  assert.equal(model.shapes.some((s) => s.role === 'lane' || s.role === 'filler' || s.role === 'guide'), false);
  for (let i = 1; i < model.blocks.length; i++) assert.ok(model.blocks[i].ts >= model.blocks[i - 1].ts);
  // 1 月与 12 月的砖出现在同一序列里，12 月紧接着 11 月的下一块，中间没有月份隔断或重排
  const months = new Set(model.blocks.map((b) => b.ds.slice(5, 7)));
  assert.ok(months.size >= 10);
  const lastJan = model.blocks.map((b) => b.ds.slice(5, 7)).lastIndexOf('01');
  const firstDec = model.blocks.map((b) => b.ds.slice(5, 7)).indexOf('12');
  assert.ok(lastJan >= 0 && firstDec > lastJan);
  assertWall(model, 1104);
});

test('空范围：没有砖就没有假色块、没有空槽；屏幕模型高度为 0，导出保留空白提示', async () => {
  const { buildMosaicModel, puzzleSvgMarkup } = await load();
  const model = buildMosaicModel({ range: 'week', now: NOW, width: 900, events: [], moods: [] });
  assert.equal(model.empty, true);
  assert.equal(model.blocks.length, 0);
  assert.equal(model.shapes.length, 0);
  assert.equal(model.height, 0);
  assert.equal(model.geometry.rows, 0);
  assert.equal(model.summaryText, '色块 0 · 日程 0 · 心情 0 · 里程碑 0 · 目标达成 0');

  const out = buildMosaicModel({ range: 'month', now: NOW, width: 500, events: [], moods: [], forExport: true });
  assert.equal(out.empty, true);
  assert.ok(out.height > 300);
  assert.ok(out.shapes.some((s) => s.role === 'empty-bg'));
  assert.ok(out.texts.some((t) => t.role === 'empty' && t.text === '这一段时间还没有色块'));
  const svg = puzzleSvgMarkup(out, { forExport: true });
  assert.ok(svg.includes('这一段时间还没有色块'));
  assert.ok(!svg.includes('data-mosaic-block'));
});

test('SVG 屏幕模型：每块都有 data 属性与填充色，无墙内文字；落砖动画只出现在屏幕模型', async () => {
  const { buildMosaicModel, puzzleSvgMarkup } = await load();
  const events = [ev({ id: 'n', title: '写周报', type: 'study' })];
  const moods = [mood({ id: 'm', mood: 'happy' })];
  const model = buildMosaicModel({ range: 'week', now: NOW, width: 960, events, moods });
  const svg = puzzleSvgMarkup(model);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('shape-rendering="crispEdges"'));
  assert.ok(svg.includes('data-mosaic-block="event:n"'));
  assert.ok(svg.includes('data-mosaic-block="mood:m"'));
  assert.ok(svg.includes('data-mosaic-kind="event"'));
  assert.ok(svg.includes('data-mosaic-kind="mood"'));
  assert.ok(svg.includes('style="--i:0"'));
  assert.ok(svg.includes('style="--i:1"'));
  assert.ok(svg.includes('fill="#4d96ff"'));
  assert.ok(svg.includes('fill="#ffa94d"'));
  assert.ok(!svg.includes('<text'), '屏幕砖墙自身没有任何文字');
  assert.equal((svg.match(/data-mosaic-block=/g) || []).length, 2);

  const out = buildMosaicModel({ range: 'week', now: NOW, width: 960, events, moods, forExport: true });
  const outSvg = puzzleSvgMarkup(out, { forExport: true });
  assert.ok(!outSvg.includes('style="--i:'), '导出不带动画');
  assert.ok(outSvg.includes('MOSAIC'));
  assert.ok(outSvg.includes('<text'));
});

test('导出模型：白底画幅 1216、标题/周期/分组图例/计数行、砖块完整落在画幅内', async () => {
  const { buildMosaicModel, puzzleSvgMarkup, EXPORT_WIDTH, EXPORT_MARGIN } = await load();
  const events = Array.from({ length: 30 }, (_, i) => ev({
    id: `e${i}`, type: ['work', 'study', 'life', 'health', 'other'][i % 5],
    completedAt: localIso(2026, 12, 24 + (i % 7), (i * 3) % 24, (i * 7) % 60),
  }));
  const moods = Array.from({ length: 12 }, (_, i) => mood({
    id: `m${i}`, mood: ['happy', 'calm', 'sad', 'angry', 'anxious', 'neutral', 'excited', 'proud', 'loved', 'wronged', 'tired', 'healed'][i],
    createdAt: localIso(2026, 12, 24 + (i % 7), (i * 2) % 24, 15),
  }));
  const model = buildMosaicModel({ range: 'week', now: NOW, width: 400, events, moods, forExport: true });
  assert.equal(EXPORT_WIDTH, 1104);
  assert.equal(EXPORT_MARGIN, 56);
  assert.equal(model.width, 1216);
  assert.equal(model.range, 'week');
  const bg = model.shapes[0];
  assert.equal(bg.role, 'bg');
  assert.equal(bg.fill, '#ffffff');
  assert.equal(bg.w, model.width);
  assert.equal(bg.h, model.height);
  assert.ok(model.height > 300);

  assert.ok(model.texts.some((t) => t.role === 'title' && t.text === 'MOSAIC' && t.size === 28));
  assert.ok(model.texts.some((t) => t.role === 'period' && t.text === model.label));
  assert.deepEqual(model.texts.filter((t) => t.role === 'legend-group').map((t) => t.text), ['日程', '心情', '成就']);
  assert.equal(model.texts.filter((t) => t.role === 'legend-label').length, 19);
  assert.ok(model.texts.some((t) => t.role === 'legend-label' && t.text === '兴奋'));
  assert.ok(model.texts.some((t) => t.role === 'summary' && t.text === model.summaryText));
  assert.equal(model.shapes.filter((s) => s.role === 'legend-chip').length, 19);
  assert.equal(model.shapes.filter((s) => s.role === 'brand-chip').length, 5);

  const bricks = model.shapes.filter((s) => s.role === 'brick');
  assert.equal(bricks.length, 42);
  const { wallTop, margin, brickSize, cols, rows, offsetX } = model.geometry;
  assert.equal(margin, 56);
  // 这是周视角的导出：仍是 12 列大砖
  assert.equal(brickSize, 92);
  assert.equal(cols, 12);
  assert.equal(rows, Math.ceil(42 / 12));
  for (const s of bricks) {
    assert.equal(s.w, brickSize);
    assert.equal(s.h, brickSize);
    assert.ok(s.x >= margin + offsetX && s.x + s.w <= margin + 1104 + 1e-9);
    assert.ok(s.y >= wallTop && s.y + s.h <= wallTop + rows * brickSize + 1e-9);
  }
  // 图例与计数在砖墙下方，不覆盖任何砖块
  const legendTexts = model.texts.filter((t) => t.role === 'legend-group' || t.role === 'legend-label');
  const summary = model.texts.find((t) => t.role === 'summary');
  assert.ok(legendTexts.every((t) => t.y > wallTop + rows * brickSize));
  assert.ok(summary.y > wallTop + rows * brickSize);
  assert.ok(summary.x === model.width - 56);
  assert.ok(model.height > summary.y);

  const svg = puzzleSvgMarkup(model, { forExport: true });
  assert.ok(svg.includes('viewBox="0 0 1216 ' + model.height + '"'));
  assert.ok(svg.includes('fill="#ffffff"'));
  assert.ok(svg.includes('font-weight="800"'));
  assert.ok(svg.includes('text-anchor="middle"') === false, '有砖时不画空状态');
  assert.equal((svg.match(/data-mosaic-block=/g) || []).length, 42);
});

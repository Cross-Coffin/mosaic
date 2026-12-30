// v2.0：统一时间锚点（记录/完成时刻）、日期对齐墙、砖块可访问属性、年度海报与导出尺寸保护
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const puzzleSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'puzzle.js'), 'utf8');
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(puzzleSrc, 'utf8').toString('base64');
let P = null;
async function load() {
  if (!P) P = await import(moduleUrl);
  return P;
}

const NOW = new Date(2026, 11, 30, 12, 0, 0);
const pad = (n) => String(n).padStart(2, '0');
const localAt = (y, m, d, h, min) => `${y}-${pad(m)}-${pad(d)}T${pad(h)}:${pad(min)}:00`;

// ---------- 1. 时间锚点迁移 v6 ----------

test('迁移 v6：心情 date/time 归一到 createdAt 记录时刻；缺 createdAt 时由 date+time 补齐；幂等', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-v20-store-'));
  process.env.MOSAIC_DATA_DIR = dir;
  const s = require('../server/store.js');
  try {
    const created = new Date(2026, 11, 28, 21, 7).toISOString();
    const data = {
      events: [], goals: [], trash: [], settings: { ui: { mosaicMode: 'aligned' } },
      moods: [
        { id: 'm1', mood: 'happy', date: '2026-01-01', time: '08:00', createdAt: created },
        { id: 'm2', mood: 'calm', date: '2026-12-20', time: '19:30' },
      ],
    };
    const out = s.migrateData(data, 5);
    assert.equal(out.moods[0].date, '2026-12-28');
    assert.equal(out.moods[0].time, '21:07');
    assert.equal(out.moods[1].date, '2026-12-20');
    assert.equal(out.moods[1].time, '19:30');
    assert.ok(out.moods[1].createdAt);
    assert.equal(out.settings.ui.mosaicMode, 'aligned');
    assert.equal(out.settings.ui.mosaicPoster, 'classic');
    const again = s.migrateData(out, 6);
    assert.deepEqual(again.moods, out.moods);
    assert.equal(s.SCHEMA_VERSION, 6);
  } finally {
    delete require.cache[require.resolve('../server/store.js')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- 2. 日期对齐墙 ----------

test('日期对齐墙：周/月/年每天有固定格子，砖落在所属日期的格内，砖块自身无文字', async () => {
  const { buildMosaicModel, makeMosaicRange } = await load();
  const events = [
    { id: 'e1', title: '写方案', type: 'work', completed: true, completedAt: localAt(2026, 12, 30, 10, 0) },
    { id: 'e2', title: '晨读', type: 'study', completed: true, completedAt: localAt(2026, 12, 24, 8, 0) },
    { id: 'e3', title: '年初计划', type: 'life', completed: true, completedAt: localAt(2026, 1, 3, 9, 0) },
  ];
  const moods = [
    { id: 'm1', mood: 'happy', createdAt: localAt(2026, 12, 30, 11, 0) },
    { id: 'm2', mood: 'calm', createdAt: localAt(2026, 12, 30, 15, 0) },
    { id: 'm3', mood: 'proud', createdAt: localAt(2026, 1, 1, 12, 0) },
  ];
  for (const range of ['week', 'month', 'year']) {
    const info = makeMosaicRange(range, NOW);
    const model = buildMosaicModel({ range, now: NOW, width: 960, events, moods, mode: 'aligned' });
    assert.equal(model.mode, 'aligned');
    const cells = model.shapes.filter((s) => s.role === 'day-cell');
    assert.equal(cells.length, info.days.length, `${range}: 每天一个格子`);
    const byDs = new Map(cells.map((c) => [c.ds, c]));
    assert.equal(new Set(cells.map((c) => `${c.x},${c.y}`)).size, cells.length, `${range}: 格子位置互不重叠`);
    const bricks = model.shapes.filter((s) => s.role === 'brick');
    assert.equal(bricks.length, model.blocks.length, `${range}: 每块砖都渲染`);
    for (const b of bricks) {
      const cell = byDs.get(b.ds);
      assert.ok(cell, `${range}: 砖 ${b.id} 落在日期格内`);
      assert.ok(b.x >= cell.x && b.x + b.w <= cell.x + cell.w, `${range}: 砖水平不越格`);
      assert.ok(b.y >= cell.y && b.y + b.h <= cell.y + cell.h, `${range}: 砖垂直不越格`);
    }
    assert.ok(model.texts.length > 0, `${range}: 有日期刻度文字`);
    assert.ok(model.texts.every((t) => t.role === 'axis-label'), `${range}: 文字只在刻度上`);
    assert.ok(model.geometry.cols >= 7);
  }
});

test('日期对齐墙：同一天多块砖按时间顺序落在同一格，艺术墙保持默认密铺', async () => {
  const { buildMosaicModel } = await load();
  const moods = [
    { id: 'm1', mood: 'happy', createdAt: localAt(2026, 12, 30, 9, 0) },
    { id: 'm2', mood: 'sad', createdAt: localAt(2026, 12, 30, 10, 0) },
    { id: 'm3', mood: 'calm', createdAt: localAt(2026, 12, 30, 11, 0) },
  ];
  const aligned = buildMosaicModel({ range: 'week', now: NOW, width: 960, moods, mode: 'aligned' });
  const todayBricks = aligned.shapes.filter((s) => s.role === 'brick' && s.ds === '2026-12-30');
  assert.equal(todayBricks.length, 3);
  assert.equal(new Set(todayBricks.map((b) => `${b.x},${b.y}`)).size, 3);
  assert.equal(aligned.texts.filter((t) => t.text === '12/30 周三').length, 1);

  const art = buildMosaicModel({ range: 'week', now: NOW, width: 960, moods });
  assert.equal(art.mode, 'art');
  assert.equal(art.texts.length, 0);
  assert.equal(art.shapes.filter((s) => s.role === 'brick').length, 3);
});

// ---------- 3. 砖块点击与键盘/触屏可访问属性 ----------

test('屏幕 SVG 砖块带 role/tabindex/aria-label/来源信息；导出 SVG 不带交互属性', async () => {
  const { buildMosaicModel, puzzleSvgMarkup } = await load();
  const events = [{ id: 'e1', title: '完成报告', type: 'work', completed: true, completedAt: localAt(2026, 12, 30, 10, 0) }];
  const moods = [{ id: 'm1', mood: 'happy', createdAt: localAt(2026, 12, 30, 11, 0) }];
  const model = buildMosaicModel({ range: 'week', now: NOW, width: 960, events, moods });
  const svg = puzzleSvgMarkup(model);
  assert.equal((svg.match(/role="button" tabindex="0"/g) || []).length, 2);
  assert.ok(svg.includes('aria-label="完成报告，工作 · 完成 12月30日 10:00"'));
  assert.ok(svg.includes('data-mosaic-source="event" data-mosaic-source-id="e1"'));
  assert.ok(svg.includes('data-mosaic-source="mood" data-mosaic-source-id="m1"'));
  assert.ok(svg.includes('data-mosaic-ds="2026-12-30"'));

  const exported = puzzleSvgMarkup(buildMosaicModel({ range: 'week', now: NOW, events, moods, forExport: true }), { forExport: true });
  assert.ok(!exported.includes('role="button"'));
  assert.ok(!exported.includes('tabindex="0"'));
  assert.equal((exported.match(/data-mosaic-block=/g) || []).length, 2);
});

// ---------- 4. 年度海报模板与导出尺寸保护 ----------

test('年度海报模板：暖纸底、年份大标题、五色横条与口径脚注；经典模板保持白底 MOSAIC', async () => {
  const { buildMosaicModel } = await load();
  const moods = [{ id: 'm1', mood: 'happy', createdAt: localAt(2026, 12, 30, 9, 0) }];
  const args = { range: 'year', now: NOW, events: [], moods, forExport: true };
  const classic = buildMosaicModel(args);
  const annual = buildMosaicModel({ ...args, poster: 'annual', mode: 'aligned' });
  assert.equal(classic.poster, 'classic');
  assert.equal(classic.shapes[0].fill, '#ffffff');
  assert.equal(classic.texts.find((t) => t.role === 'title').text, 'MOSAIC');
  assert.equal(annual.poster, 'annual');
  assert.equal(annual.mode, 'aligned');
  assert.equal(annual.shapes[0].fill, '#fbf8f2');
  assert.equal(annual.texts.find((t) => t.role === 'title').text, 'MOSAIC 2026');
  assert.equal(annual.shapes.filter((s) => s.role === 'poster-rule').length, 5);
  assert.equal(annual.texts.find((t) => t.role === 'poster-note').text, '按完成 / 记录时刻落位');
  assert.equal(annual.fileBase, 'mosaic-2026-annual');
});

test('导出尺寸保护：按单边 12000px 与 6400 万像素上限等比缩放；多砖压测不越界', async () => {
  const { buildMosaicModel, computeExportCanvas, EXPORT_LIMITS } = await load();
  const normal = computeExportCanvas(1216, 900);
  assert.equal(normal.width, 3648);
  assert.equal(normal.height, 2700);
  assert.equal(normal.capped, false);

  const tall = computeExportCanvas(1216, 30000);
  assert.ok(tall.width <= EXPORT_LIMITS.maxDimension && tall.height <= EXPORT_LIMITS.maxDimension);
  assert.ok(tall.width * tall.height <= EXPORT_LIMITS.maxPixels);
  assert.equal(tall.capped, true);

  const huge = computeExportCanvas(30000, 30000);
  assert.ok(huge.width <= EXPORT_LIMITS.maxDimension && huge.height <= EXPORT_LIMITS.maxDimension);
  assert.ok(huge.width * huge.height <= EXPORT_LIMITS.maxPixels);

  // 压测：一年 3000+ 块砖的日期对齐墙导出模型
  const moods = [];
  for (let i = 0; i < 3200; i++) {
    const day = (i % 360) + 1;
    const m = day <= 28 ? 1 : 2;
    const d = Math.min(28, m === 1 ? day : day - 28);
    moods.push({ id: `bulk-${i}`, mood: 'happy', createdAt: localAt(2026, m, d, 8 + (i % 12), i % 60) });
  }
  const model = buildMosaicModel({ range: 'year', now: NOW, moods, mode: 'aligned', poster: 'annual', forExport: true });
  assert.equal(model.blocks.length, 3200);
  const size = computeExportCanvas(model.width, model.height);
  assert.ok(size.width > 0 && size.height > 0);
  assert.ok(size.width <= EXPORT_LIMITS.maxDimension && size.height <= EXPORT_LIMITS.maxDimension);
  assert.ok(size.width * size.height <= EXPORT_LIMITS.maxPixels);
});

// ---------- 5. 后端时间锚点 API ----------

test('API：情绪读写与统计统一按记录时刻 createdAt 归属（忽略补传的旧 date）', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-v20-api-'));
  process.env.MOSAIC_DATA_DIR = dir;
  const { startServer } = require('../server.js');
  const server = await startServer(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const api = async (method, p, body) => {
    const res = await fetch(base + p, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
  };
  try {
    const created = await api('POST', '/api/moods', { mood: 'happy', date: '2020-01-01', note: '此刻' });
    assert.equal(created.date, new Date().toLocaleDateString('sv-SE'));
    assert.ok(/^\d{2}:\d{2}$/.test(created.time));
    const list = await api('GET', '/api/moods?days=0');
    assert.equal(list.length, 1);
    assert.equal(list[0].date, created.date);
    assert.equal(list[0].time, created.time);
    const stats = await api('GET', '/api/stats?days=7');
    assert.ok(stats.moodTrend.some((x) => x.date === created.date && x.mood === 'happy'));
    const settings = await api('PUT', '/api/settings', { ui: { mosaicMode: 'aligned', mosaicPoster: 'annual' } });
    assert.equal(settings.ui.mosaicMode, 'aligned');
    assert.equal(settings.ui.mosaicPoster, 'annual');
  } finally {
    await new Promise((r) => server.close(r));
    delete require.cache[require.resolve('../server.js')];
    delete require.cache[require.resolve('../server/store.js')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

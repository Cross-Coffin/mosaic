// Mosaic · MOSAIC 纯色块拼图（纯函数层：视角、归块、分层配色、几何与 SVG；不触碰 DOM）
// 规则见 docs/ART-DIRECTION.md：仅 completed 事件，一事件一块，[completedAt−1h, completedAt) 分钟精确落位；
// 普通完成 < 里程碑暖金 < 目标亮金三层叠放；普通块颜色取完成日最后一次情绪打卡的七色色温。
// 视角拼接：周 = 7 行零间隙连续横带；月 = 最近 28 天拆成四周，四周周带拼成 2×2 四宫格；
// 年 = 12 个自然月块拼接（每块仍是 2×2 四宫格周带，月末 29–31 日紧贴续行），全程精确到事件、绝不按天合并。

export const TEMP_MOODS = [
  { key: 'calm', label: '平静', color: '#c3d1c0' },
  { key: 'happy', label: '轻快', color: '#e9c79f' },
  { key: 'warm', label: '温暖', color: '#e2b5b5' },
  { key: 'bright', label: '兴致高', color: '#dfa38f' },
  { key: 'flat', label: '平淡', color: '#d8d4cb' },
  { key: 'tired', label: '疲惫', color: '#b9c4d0' },
  { key: 'moved', label: '动容', color: '#cbbcd6' },
];

export const TEMP_BY_KEY = Object.fromEntries(TEMP_MOODS.map((t) => [t.key, t]));
export const MILESTONE_COLOR = '#e8c77a';
export const GOAL_COLOR = '#f2b83c';
export const FLAT_COLOR = TEMP_BY_KEY.flat.color;

export const LAYER = { normal: 0, milestone: 1, goal: 2 };

// 12 种心情（含「其他」的额外心情标签）→ 七色情绪色温
export const MOOD_TO_TEMP = {
  calm: 'calm', healed: 'calm',
  happy: 'happy',
  loved: 'warm',
  excited: 'bright', angry: 'bright',
  neutral: 'flat', other: 'flat',
  tired: 'tired', sad: 'tired', anxious: 'tired',
  proud: 'moved', wronged: 'moved',
};

const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
const EXPORT_FONT = '"PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif';
const PALETTE = {
  panelBg: '#ffffff',
  lane: '#f4f4f7',
  guide: '#e6e8f0',
  axis: '#8a90a0',
  axisStrong: '#4b5163',
  ink: '#2b2f3a',
  sub: '#6b7086',
  laneFuture: '#f8f8fb',
};

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtLocalDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

function describeDay(d, endDs) {
  const ds = fmtLocalDate(d);
  return {
    ds, date: d, year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(),
    weekday: d.getDay(), isToday: ds === endDs, future: ds > endDs,
  };
}

function dayRangeList(startDate, count, endDs) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(describeDay(addDays(startDate, i), endDs));
  return out;
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysInMonth(year, month1) {
  return new Date(year, month1, 0).getDate();
}

function timeFromIso(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function escapeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function moodTempKey(m) {
  if (!m || typeof m !== 'object') return 'flat';
  if (m.mood === 'other' && m.extra && MOOD_TO_TEMP[m.extra]) return MOOD_TO_TEMP[m.extra];
  return MOOD_TO_TEMP[m.mood] || 'flat';
}

// 每天最后一次情绪打卡（与 server/dates.js sortMoods 同序：date → time || createdAt 时间 → createdAt）
export function latestTempByDay(moods) {
  const list = (Array.isArray(moods) ? moods : [])
    .filter((m) => m && typeof m.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.date))
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      const ta = a.time || timeFromIso(a.createdAt);
      const tb = b.time || timeFromIso(b.createdAt);
      if (ta !== tb) return ta < tb ? -1 : 1;
      return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1;
    });
  const map = new Map();
  for (const m of list) map.set(m.date, moodTempKey(m));
  return map;
}

// 视角：周 = 最近 7 天、月 = 最近 28 天（均含今天，滚动口径）、年 = 当年 1 月 1 日至今
export function makeMosaicRange(range, now = new Date()) {
  const r = ['week', 'month', 'year'].includes(range) ? range : 'week';
  const today = startOfLocalDay(now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date());
  const end = today;
  const endDs = fmtLocalDate(end);
  let start;
  if (r === 'week') start = addDays(today, -6);
  else if (r === 'month') start = addDays(today, -27);
  else start = new Date(today.getFullYear(), 0, 1);

  const days = [];
  const daySet = new Set();
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const ds = fmtLocalDate(d);
    daySet.add(ds);
    days.push({ ds, date: d, year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), weekday: d.getDay(), isToday: ds === endDs });
  }

  let label;
  if (r === 'year') {
    label = `${today.getFullYear()}年（1月1日 – ${today.getMonth() + 1}月${today.getDate()}日）`;
  } else {
    const crossYear = start.getFullYear() !== end.getFullYear();
    label = `${start.getMonth() + 1}月${start.getDate()}日 – ${crossYear ? end.getFullYear() + '年' : ''}${end.getMonth() + 1}月${end.getDate()}日`;
  }
  const fileBase = r === 'year'
    ? `mosaic-${today.getFullYear()}`
    : `mosaic-${r}-${endDs}`;
  return { range: r, year: today.getFullYear(), start, end, endDs, days, daySet, label, fileBase };
}

function resolveGoalTitle(e, goalMap) {
  let gid = e.goalId || null;
  if (!gid && typeof e.achievementRef === 'string') {
    const parts = e.achievementRef.split(':');
    if (parts[0] === 'goal') gid = parts[1];
    else if (parts[0] === 'ms') gid = parts[1];
  }
  if (!gid || !goalMap) return '';
  const g = goalMap.get(gid);
  return g && g.title ? String(g.title) : '';
}

// 收集窗口内所有已完成事件 → 一块一事件（含 achievementKind 成就块）
export function collectMosaicBlocks({ events = [], moods = [], goals = [], rangeInfo } = {}) {
  const info = rangeInfo || makeMosaicRange('week');
  const tempByDay = latestTempByDay(moods);
  const goalMap = new Map((Array.isArray(goals) ? goals : []).filter(Boolean).map((g) => [g.id, g]));
  const blocks = [];
  for (const e of events || []) {
    if (!e || e.completed !== true) continue;
    const raw = e.completedAt || e.updatedAt || e.createdAt;
    if (!raw) continue;
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) continue;
    const ds = fmtLocalDate(dt);
    if (!info.daySet.has(ds)) continue;

    const endMin = dt.getHours() * 60 + dt.getMinutes();
    const startMin = Math.max(0, endMin - 60); // 跨午夜：只画当日 00:00–completedAt
    const kind = e.achievementKind === 'goal' ? 'goal' : e.achievementKind === 'milestone' ? 'milestone' : 'normal';
    const layer = LAYER[kind];
    const tempKey = tempByDay.get(ds) || 'flat';
    const color = kind === 'goal' ? GOAL_COLOR : kind === 'milestone' ? MILESTONE_COLOR : TEMP_BY_KEY[tempKey].color;
    const completedLabel = `${dt.getMonth() + 1}月${dt.getDate()}日 ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
    blocks.push({
      id: String(e.id || ''),
      title: String(e.title || '未命名'),
      ds,
      endMin,
      startMin,
      kind,
      layer,
      color,
      tempKey: kind === 'normal' ? tempKey : null,
      completedMs: dt.getTime(),
      completedLabel,
      goalTitle: resolveGoalTitle(e, goalMap),
    });
  }
  // 覆盖顺序：普通 < 里程碑 < 目标达成；同层按完成时刻升序（后完成的盖先完成的）
  blocks.sort((a, b) => (a.layer - b.layer) || (a.completedMs - b.completedMs) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return blocks;
}

export function blockTooltipLines(b) {
  const lines = [b.title, `完成时间 ${b.completedLabel}`];
  if (b.goalTitle) lines.push(`所属目标 ${b.goalTitle}`);
  return lines;
}

export function buildLegendItems() {
  return [
    ...TEMP_MOODS.map((t) => ({ kind: 'temp', key: t.key, label: t.label, color: t.color })),
    { kind: 'milestone', key: 'milestone', label: '里程碑', color: MILESTONE_COLOR },
    { kind: 'goal', key: 'goal', label: '目标达成', color: GOAL_COLOR },
  ];
}

function countBlocks(blocks) {
  let milestone = 0, goal = 0;
  for (const b of blocks) {
    if (b.layer === LAYER.goal) goal += 1;
    else if (b.layer === LAYER.milestone) milestone += 1;
  }
  return { total: blocks.length, normal: blocks.length - milestone - goal, milestone, goal };
}

function rectShape(attrs) { return Object.assign({ type: 'rect' }, attrs); }
function lineShape(attrs) { return Object.assign({ type: 'line' }, attrs); }
function textShape(attrs) { return Object.assign({ type: 'text' }, attrs); }

function translateShape(s, dx, dy) {
  if (s.type === 'rect' || s.type === 'text') return Object.assign({}, s, { x: s.x + dx, y: s.y + dy });
  return Object.assign({}, s, { x1: s.x1 + dx, x2: s.x2 + dx, y1: s.y1 + dy, y2: s.y2 + dy });
}

// 核心最小单元：一段连续日期画成「零间隙紧贴」的周横条（每行 h = rowH，色块满行高，相邻色块直接拼接/堆叠）
function drawWeekStrip(shapes, blocks, stripDays, x, y, plotW, rowH) {
  const stripH = stripDays.length * rowH;
  const rowIndex = new Map(stripDays.map((d, i) => [d.ds, i]));
  for (let i = 0; i < stripDays.length; i++) {
    const d = stripDays[i];
    shapes.push(rectShape({
      x, y: y + i * rowH, w: plotW, h: rowH, rx: 0,
      fill: d.future ? PALETTE.laneFuture : PALETTE.lane, role: 'lane', ds: d.ds,
    }));
  }
  const hourW = plotW / 24;
  for (const h of [6, 12, 18]) {
    const gx = x + h * hourW;
    shapes.push(lineShape({ x1: gx, x2: gx, y1: y, y2: y + stripH, stroke: PALETTE.guide, strokeWidth: 1, role: 'guide' }));
  }
  // blocks 已全局按「普通 < 里程碑 < 目标达成、同层完成时刻升序」排序；按条带过滤后条带内叠放顺序不变
  for (const b of blocks) {
    const i = rowIndex.get(b.ds);
    if (i === undefined) continue;
    const bx = x + (b.startMin / 60) * hourW;
    const bw = Math.max((1 / 60) * hourW, ((b.endMin - b.startMin) / 60) * hourW);
    shapes.push(rectShape({
      x: bx, y: y + i * rowH, w: bw, h: rowH, rx: 0, fill: b.color,
      role: 'block', id: b.id, kind: b.kind, layer: b.layer, ds: b.ds,
      tooltip: blockTooltipLines(b),
    }));
  }
  return stripH;
}

// 周：最近 7 天，7 行紧贴成一条完整横带
function buildWeekBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const narrow = W < 560;
  const gutter = big ? 108 : (narrow ? 50 : 86);
  const right = big ? 26 : 16;
  const top = big ? 36 : 30;
  const bottom = big ? 20 : 14;
  const rowH = big ? 56 : (narrow ? 32 : 40);
  const plotX = gutter;
  const plotW = W - gutter - right;
  const height = top + info.days.length * rowH + bottom;

  const shapes = [];
  const texts = [];
  drawWeekStrip(shapes, blocks, info.days, plotX, top, plotW, rowH);

  const hourW = plotW / 24;
  for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 24]) {
    texts.push(textShape({
      x: plotX + h * hourW, y: top - 10, text: `${h}:00`,
      size: big ? 12 : 10.5, fill: PALETTE.axis,
      anchor: h === 0 ? 'start' : h === 24 ? 'end' : 'middle', role: 'axis',
    }));
  }
  info.days.forEach((d, i) => {
    const y = top + i * rowH + rowH / 2;
    texts.push(textShape({
      x: plotX - (big ? 12 : 8), y: y + (big ? 4 : 3.5),
      text: narrow ? `${d.month}/${d.day}` : `${d.month}/${d.day} 周${WEEK_CN[d.weekday]}`,
      size: big ? 12 : 11, fill: d.isToday ? PALETTE.axisStrong : PALETTE.axis,
      anchor: 'end', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
    }));
  });

  return { width: W, height, shapes, texts };
}

// 月：最近 28 天拆成连续四周，把 4 张周横条 mosaic 直接拼成 2×2 四宫格（左上第1周、右上第2周、左下第3周、右下第4周）
function buildMonthBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const narrow = W < 560;
  const rightPad = big ? 24 : 12;
  const colGap = big ? 44 : (narrow ? 14 : 26);
  const rowGap = big ? 46 : (narrow ? 30 : 34);
  const gutter = big ? 50 : (narrow ? 30 : 36);
  const headerH = big ? 24 : 20;
  const axisH = big ? 22 : 17;
  const topPad = 8;
  const rowH = big ? 30 : (narrow ? 17 : 22);
  const plotW = (W - rightPad - 2 * gutter - colGap) / 2;
  const quadH = headerH + 7 * rowH + axisH;
  const height = topPad + quadH * 2 + rowGap;

  const shapes = [];
  const texts = [];
  for (let q = 0; q < 4; q++) {
    const stripDays = info.days.slice(q * 7, q * 7 + 7);
    if (!stripDays.length) continue;
    const col = q % 2, r = Math.floor(q / 2);
    const plotX = col === 0 ? gutter : 2 * gutter + colGap + plotW;
    const quadTop = topPad + r * (quadH + rowGap);
    const laneY = quadTop + headerH;
    const stripH = drawWeekStrip(shapes, blocks, stripDays, plotX, laneY, plotW, rowH);

    const first = stripDays[0], last = stripDays[stripDays.length - 1];
    texts.push(textShape({
      x: plotX, y: laneY - (big ? 8 : 7),
      text: narrow
        ? `${first.month}/${first.day}–${last.month}/${last.day}`
        : `${first.month}/${pad2(first.day)} – ${last.month}/${pad2(last.day)}`,
      size: big ? 12 : (narrow ? 9.5 : 10.5), fill: PALETTE.axisStrong,
      anchor: 'start', weight: 600, role: 'quad-label',
    }));
    stripDays.forEach((d, i) => {
      texts.push(textShape({
        x: plotX - (narrow ? 5 : 6), y: laneY + i * rowH + rowH / 2 + (big ? 4 : 3.2),
        text: `${d.month}/${d.day}`,
        size: big ? 11 : (narrow ? 9 : 9.5), fill: d.isToday ? PALETTE.ink : PALETTE.axis,
        anchor: 'end', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
      }));
    });
    for (const h of [0, 6, 12, 18, 24]) {
      texts.push(textShape({
        x: plotX + (h / 24) * plotW, y: laneY + stripH + (big ? 15 : 12),
        text: `${h}`, size: big ? 10.5 : 9.5, fill: PALETTE.axis,
        anchor: h === 0 ? 'start' : h === 24 ? 'end' : 'middle', role: 'axis',
      }));
    }
  }
  return { width: W, height, shapes, texts };
}

// 年：直接把 12 个「月视图（2×2 四宫格周带）」拼接成 3 列 × 4 行（窄屏 2 列 × 6 行）。
// 每月四宫格为 1–7 / 8–14 / 15–21 / 22–月末；月末 29–31 日紧贴第 4 宫格续行，不丢任何一天。
// 每块内部仍是分钟精确的一事件一色块（不按天合并成细条）；缩略格不写逐日文字以保持纯马赛克面。
function buildYearBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const year = info.year;
  const todayDs = fmtLocalDate(info.end);
  const currentMonth = info.end.getMonth();
  const cols = W < 560 ? 2 : 3;
  const rows = Math.ceil(12 / cols);
  const marginX = big ? 8 : 4;
  const colGap = big ? 36 : (W < 560 ? 14 : 26);
  const rowGap = big ? 32 : 22;
  const inGapX = big ? 14 : 8;
  const miniGapY = big ? 12 : 8;
  const headerH = big ? 24 : 20;
  const miniRowH = big ? 6.5 : (W < 560 ? 4 : 5.5);
  const topPad = 8;
  const bottomPad = 10;

  const cellW = (W - marginX * 2 - colGap * (cols - 1)) / cols;
  const plotW = (cellW - inGapX) / 2;
  const monthTileH = headerH + 7 * miniRowH + miniGapY + 10 * miniRowH;
  const height = topPad + rows * monthTileH + (rows - 1) * rowGap + bottomPad;

  const shapes = [];
  const texts = [];
  for (let m = 0; m < 12; m++) {
    const col = m % cols, r = Math.floor(m / cols);
    const tileX = marginX + col * (cellW + colGap);
    const tileY = topPad + r * (monthTileH + rowGap);
    const isCurrent = m === currentMonth;
    texts.push(textShape({
      x: tileX + cellW / 2, y: tileY + (big ? 16 : 13.5), text: `${m + 1}月`,
      size: big ? 13 : 11.5, fill: isCurrent ? PALETTE.ink : PALETTE.axisStrong,
      anchor: 'middle', weight: isCurrent ? 700 : 600, role: 'month-label',
    }));

    const dim = daysInMonth(year, m + 1);
    const quads = [
      dayRangeList(new Date(year, m, 1), 7, todayDs),
      dayRangeList(new Date(year, m, 8), 7, todayDs),
      dayRangeList(new Date(year, m, 15), 7, todayDs),
      dayRangeList(new Date(year, m, 22), dim - 21, todayDs),
    ];
    const topY = tileY + headerH;
    const botY = topY + 7 * miniRowH + miniGapY;
    drawWeekStrip(shapes, blocks, quads[0], tileX, topY, plotW, miniRowH);
    drawWeekStrip(shapes, blocks, quads[1], tileX + plotW + inGapX, topY, plotW, miniRowH);
    drawWeekStrip(shapes, blocks, quads[2], tileX, botY, plotW, miniRowH);
    drawWeekStrip(shapes, blocks, quads[3], tileX + plotW + inGapX, botY, plotW, miniRowH);
  }
  return { width: W, height, shapes, texts };
}

// 统一模型：DOM 与导出 PNG 共用同一份几何与配色；所有颜色写死在 fill 属性，导出不受外部 CSS 影响
export function buildPuzzleModel({ range = 'week', now = new Date(), width = 960, events = [], moods = [], goals = [], forExport = false } = {}) {
  const info = makeMosaicRange(range, now);
  const blocks = collectMosaicBlocks({ events, moods, goals, rangeInfo: info });
  const counts = countBlocks(blocks);
  const summaryText = `色块总数 ${counts.total} · 里程碑达成 ${counts.milestone} · 目标达成 ${counts.goal}`;
  const legend = buildLegendItems();

  const bodyW = forExport ? 1104 : width;
  const base = info.range === 'year'
    ? buildYearBody(info, blocks, bodyW, forExport)
    : info.range === 'month'
      ? buildMonthBody(info, blocks, bodyW, forExport)
      : buildWeekBody(info, blocks, bodyW, forExport);

  if (!forExport) {
    return {
      width: base.width, height: base.height, range: info.range, year: info.year,
      label: info.label, fileBase: info.fileBase, ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
      shapes: base.shapes, texts: base.texts, counts, summaryText, legend, blocks,
    };
  }

  // 导出画幅：白底 + 标题 / 日期范围 / 图例 + 拼图主体 + 计数行
  const margin = 48;
  const headerH = 122;
  const footerH = 52;
  const widthOut = base.width + margin * 2;
  const heightOut = headerH + base.height + footerH;
  const shapes = [
    rectShape({ x: 0, y: 0, w: widthOut, h: heightOut, rx: 0, fill: PALETTE.panelBg, role: 'bg' }),
    ...base.shapes.map((s) => translateShape(s, margin, headerH)),
  ];
  const texts = [
    textShape({ x: margin, y: margin + 26, text: 'MOSAIC', size: 30, weight: 700, fill: PALETTE.ink, anchor: 'start', role: 'title' }),
    textShape({ x: margin, y: margin + 54, text: info.label, size: 15, fill: PALETTE.axis, anchor: 'start', role: 'period' }),
    ...base.texts.map((t) => translateShape(t, margin, headerH)),
  ];
  let lx = margin;
  const ly = margin + 76;
  for (const item of legend) {
    shapes.push(rectShape({ x: lx, y: ly - 10, w: 12, h: 12, rx: 3, fill: item.color, role: 'legend-chip' }));
    texts.push(textShape({ x: lx + 18, y: ly, text: item.label, size: 13, fill: PALETTE.sub, anchor: 'start', role: 'legend-label' }));
    lx += 30 + item.label.length * 13.5 + 14;
  }
  texts.push(textShape({
    x: widthOut - margin, y: headerH + base.height + 30, text: summaryText,
    size: 14, fill: PALETTE.sub, anchor: 'end', role: 'summary',
  }));

  return {
    width: widthOut, height: heightOut, range: info.range, year: info.year,
    label: info.label, fileBase: info.fileBase, ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
    shapes, texts, counts, summaryText, legend, blocks,
  };
}

export function puzzleSvgMarkup(model, { forExport = false } = {}) {
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" class="mosaic-svg" viewBox="0 0 ${model.width} ${model.height}" width="${model.width}" height="${model.height}" font-family='${EXPORT_FONT}' role="img" aria-label="${escapeXml(model.ariaLabel)}">`);
  for (const s of model.shapes) {
    if (s.type === 'rect') {
      const extra = s.role === 'block'
        ? ` data-mosaic-block="${escapeXml(s.id)}" data-mosaic-kind="${s.kind}"`
        : (s.role === 'lane' ? ` data-mosaic-lane="${escapeXml(s.ds)}"` : '');
      const rxAttr = s.rx ? ` rx="${s.rx}"` : '';
      parts.push(`<rect x="${round3(s.x)}" y="${round3(s.y)}" width="${round3(s.w)}" height="${round3(s.h)}"${rxAttr} fill="${s.fill}"${extra}></rect>`);
    } else if (s.type === 'line') {
      parts.push(`<line x1="${round3(s.x1)}" x2="${round3(s.x2)}" y1="${round3(s.y1)}" y2="${round3(s.y2)}" stroke="${s.stroke}" stroke-width="${s.strokeWidth || 1}"></line>`);
    }
  }
  for (const t of model.texts) {
    const wAttr = t.weight && t.weight !== 400 ? ` font-weight="${t.weight}"` : '';
    parts.push(`<text x="${round3(t.x)}" y="${round3(t.y)}" font-size="${t.size}" fill="${t.fill}" text-anchor="${t.anchor || 'start'}"${wAttr} style="pointer-events:none;user-select:none">${escapeXml(t.text)}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function round3(n) { return Math.round(n * 1000) / 1000; }

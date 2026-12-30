// Mosaic · MOSAIC 纯色块拼图（纯函数层：视角、归块、分层配色、几何与 SVG；不触碰 DOM）
// 规则见 docs/ART-DIRECTION.md：仅 completed 事件，一事件一块，[completedAt−1h, completedAt) 分钟精确落位；
// 普通完成 < 里程碑暖金 < 目标亮金三层叠放；普通块颜色取完成日最后一次情绪打卡的七色色温。
// 视角拼接（色块矩阵内部零宫格缝、零月份缝；不强制整体视图比例，让 1 小时事件块本身保持正方形）：
// 正方形最小单位 u = 1 小时宽度 = 行高（rowH = hourW），一事件一块 [completedAt−1h, completedAt) 恰好是 u×u 方块；
// 周 = 7 行紧贴连续色块带；月 = 最近 28 天四周按 2×2 零缝贴合（外侧左右各标天数）；年 = 12 个月块零缝拼成 3×4 马赛克面，全程精确到事件、绝不按天合并。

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
function drawWeekStrip(shapes, blocks, stripDays, x, y, plotW, rowH, showGuides = true) {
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
  for (const h of (showGuides ? [6, 12, 18] : [])) {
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

// 周：最近 7 天 7 行零间隙紧贴；行高 = 1 小时宽（hourW），每个 1h 事件块为正方形，整体视图宽扁由 24:7 网格自然决定
function buildWeekBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const narrow = W < 560;
  const gutter = big ? 104 : (narrow ? 48 : 80);
  const right = big ? 16 : 12;
  const top = big ? 30 : 28;
  const bottom = big ? 14 : 10;
  const plotX = gutter;
  const plotW = W - gutter - right;
  const hourW = plotW / 24;
  const rowH = hourW; // 正方形事件块边长
  const plotH = info.days.length * rowH;
  const height = top + plotH + bottom;

  const shapes = [];
  const texts = [];
  drawWeekStrip(shapes, blocks, info.days, plotX, top, plotW, rowH, true);

  const hourMarks = W < 560 ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24];
  for (const h of hourMarks) {
    texts.push(textShape({
      x: plotX + h * hourW, y: top - 9, text: `${h}:00`,
      size: big ? 11.5 : 10, fill: PALETTE.axis,
      anchor: h === 0 ? 'start' : h === 24 ? 'end' : 'middle', role: 'axis',
    }));
  }
  const dayStep = rowH >= 12 ? 1 : 2;
  for (let i = 0; i < info.days.length; i += dayStep) {
    const d = info.days[i];
    const y = top + i * rowH + rowH / 2;
    texts.push(textShape({
      x: plotX - (big ? 10 : 8), y: y + (big ? 4 : 3.5),
      text: narrow ? `${d.month}/${d.day}` : `${d.month}/${d.day} 周${WEEK_CN[d.weekday]}`,
      size: big ? 12 : (narrow ? 10 : 11), fill: d.isToday ? PALETTE.axisStrong : PALETTE.axis,
      anchor: 'end', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
    }));
  }

  return { width: W, height, shapes, texts };
}

// 月：最近 28 天拆成四周，左上第1周、右上第2周、左下第3周、右下第4周；
// 四宫格之间零间隙（colGap = 0、rowGap = 0）拼成一整块 14 行 × 两列正方形色块面（不锁外轮廓比例）。
// 逐日标签全部放在外侧：左列 14 天标在左轴，右列 14 天标在右轴，矩阵内部与中间接缝处不写任何文字。
function buildMonthBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const narrow = W < 560;
  const gutter = big ? 54 : (narrow ? 34 : 42);
  const rightPad = gutter;
  const top = big ? 30 : 26;
  const bottom = big ? 12 : 10;
  const plotX = gutter;
  const plotW = W - gutter - rightPad;
  const halfW = plotW / 2;
  const rowH = halfW / 24; // 正方形事件块边长
  const plotH = 14 * rowH;
  const height = top + plotH + bottom;

  const shapes = [];
  const texts = [];
  const leftDays = [];
  const rightDays = [];
  for (let q = 0; q < 4; q++) {
    const stripDays = info.days.slice(q * 7, q * 7 + 7);
    if (!stripDays.length) continue;
    const col = q % 2, r = Math.floor(q / 2);
    const quadX = plotX + col * halfW;
    const quadTop = top + r * 7 * rowH;
    drawWeekStrip(shapes, blocks, stripDays, quadX, quadTop, halfW, rowH, true);
    (col === 0 ? leftDays : rightDays).push(...stripDays);
  }

  const labelSize = big ? 10.5 : (narrow ? 9 : 9.5);
  const labelStep = rowH >= 13 ? 1 : Math.ceil(13.5 / rowH);
  for (let i = 0; i < leftDays.length; i += labelStep) {
    const d = leftDays[i];
    texts.push(textShape({
      x: plotX - 6, y: top + i * rowH + rowH / 2 + labelSize * 0.34,
      text: `${d.month}/${d.day}`,
      size: labelSize, fill: d.isToday ? PALETTE.ink : PALETTE.axis,
      anchor: 'end', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
    }));
  }
  for (let i = 0; i < rightDays.length; i += labelStep) {
    const d = rightDays[i];
    texts.push(textShape({
      x: plotX + plotW + 6, y: top + i * rowH + rowH / 2 + labelSize * 0.34,
      text: `${d.month}/${d.day}`,
      size: labelSize, fill: d.isToday ? PALETTE.ink : PALETTE.axis,
      anchor: 'start', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
    }));
  }
  // 顶侧时刻刻度：左半 [0,6,12,18]、右半 [6,12,18,24]，避开正中接缝
  for (const h of [0, 6, 12, 18]) {
    texts.push(textShape({
      x: plotX + (h / 24) * halfW, y: top - 9, text: `${h}时`,
      size: big ? 11 : 9.5, fill: PALETTE.axis, anchor: h === 0 ? 'start' : 'middle', role: 'axis',
    }));
  }
  for (const h of [6, 12, 18, 24]) {
    texts.push(textShape({
      x: plotX + halfW + (h / 24) * halfW, y: top - 9, text: `${h}时`,
      size: big ? 11 : 9.5, fill: PALETTE.axis, anchor: h === 24 ? 'end' : 'middle', role: 'axis',
    }));
  }
  return { width: W, height, shapes, texts };
}

// 年：12 个自然月块按 3 列 × 4 行零月份缝拼成一整块马赛克面，每格事件块同样保持正方形（rowH = hourW = u）。
// 每月内部左右两半（上半月 1..mid / 下半月 mid+1..dim）左右零缝贴合，固定 16 行槽位铺满整格（不足月长的空槽用底色 filler 补齐、不放假日期），月末 29–31 日不丢。
// 颗粒度仍是分钟精确的一事件一色块（不按天合并）；月名以极小白描边小字浮在每月左上角，不占任何缝隙。
function buildYearBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const year = info.year;
  const todayDs = fmtLocalDate(info.end);
  const currentMonth = info.end.getMonth();
  const cols = 3, rows = 4;
  const halfSlots = 16; // 31 天月份上半月 ceil(31/2)=16 行，所有月格统一槽位高
  const marginX = big ? 16 : 8;
  const top = big ? 18 : 12;
  const bottomPad = big ? 12 : 10;
  const plotW = W - marginX * 2;
  const cellW = plotW / cols;
  const halfW = cellW / 2;
  const rowH = halfW / 24; // 正方形单位 u
  const cellH = halfSlots * rowH;
  const plotH = rows * cellH;
  const height = top + plotH + bottomPad;

  const shapes = [];
  const texts = [];
  for (let m = 0; m < 12; m++) {
    const col = m % cols, r = Math.floor(m / cols);
    const tileX = marginX + col * cellW;
    const tileY = top + r * cellH;
    const isCurrent = m === currentMonth;
    texts.push(textShape({
      x: tileX + 5, y: tileY + (big ? 14 : 12), text: `${m + 1}月`,
      size: big ? 11.5 : 10, fill: isCurrent ? PALETTE.ink : PALETTE.axisStrong,
      anchor: 'start', weight: isCurrent ? 700 : 600, role: 'month-label', halo: true,
    }));

    const dim = daysInMonth(year, m + 1);
    const mid = Math.ceil(dim / 2);
    const monthStart = new Date(year, m, 1);
    const leftDays = dayRangeList(monthStart, mid, todayDs);
    const rightDays = dayRangeList(addDays(monthStart, mid), dim - mid, todayDs);
    for (const [colIdx, colDays] of [[0, leftDays], [1, rightDays]]) {
      const cx = tileX + colIdx * halfW;
      const usedH = drawWeekStrip(shapes, blocks, colDays, cx, tileY, halfW, rowH, false);
      if (halfSlots * rowH - usedH > 1e-9) {
        shapes.push(rectShape({
          x: cx, y: tileY + usedH, w: halfW, h: halfSlots * rowH - usedH, rx: 0,
          fill: PALETTE.lane, role: 'filler',
        }));
      }
    }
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
  const headerH = 104;
  const footerH = 38;
  const widthOut = base.width + margin * 2;
  const heightOut = headerH + base.height + footerH;
  const shapes = [
    rectShape({ x: 0, y: 0, w: widthOut, h: heightOut, rx: 0, fill: PALETTE.panelBg, role: 'bg' }),
    ...base.shapes.map((s) => translateShape(s, margin, headerH)),
  ];
  const texts = [
    textShape({ x: margin, y: margin + 24, text: 'MOSAIC', size: 26, weight: 700, fill: PALETTE.ink, anchor: 'start', role: 'title' }),
    textShape({ x: margin + 120, y: margin + 24, text: info.label, size: 14, fill: PALETTE.axis, anchor: 'start', role: 'period' }),
    ...base.texts.map((t) => translateShape(t, margin, headerH)),
  ];
  let lx = margin;
  const ly = margin + 52;
  for (const item of legend) {
    shapes.push(rectShape({ x: lx, y: ly - 8, w: 9, h: 9, rx: 2, fill: item.color, role: 'legend-chip' }));
    texts.push(textShape({ x: lx + 13, y: ly, text: item.label, size: 11.5, fill: PALETTE.sub, anchor: 'start', role: 'legend-label' }));
    lx += 22 + item.label.length * 11.5 + 11;
  }
  texts.push(textShape({
    x: widthOut - margin, y: headerH + base.height + 20, text: summaryText,
    size: 12, fill: PALETTE.sub, anchor: 'end', role: 'summary',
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
    const haloAttr = t.halo ? ` stroke="${PALETTE.panelBg}" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"` : '';
    parts.push(`<text x="${round3(t.x)}" y="${round3(t.y)}" font-size="${t.size}" fill="${t.fill}" text-anchor="${t.anchor || 'start'}"${wAttr}${haloAttr} style="pointer-events:none;user-select:none">${escapeXml(t.text)}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function round3(n) { return Math.round(n * 1000) / 1000; }

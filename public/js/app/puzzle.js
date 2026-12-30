// Mosaic · MOSAIC 纯色块拼图（纯函数层：视角、归块、分层配色、几何与 SVG；不触碰 DOM）
// 规则见 docs/ART-DIRECTION.md：仅 completed 事件，一事件一块，[completedAt−1h, completedAt) 分钟精确落位；
// 普通完成 < 里程碑暖金 < 目标亮金三层叠放；普通块颜色取完成日最后一次情绪打卡的七色色温。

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
};

function pad2(n) { return String(n).padStart(2, '0'); }

function fmtLocalDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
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

function buildTimelineBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const gutter = big ? 100 : 76;
  const right = big ? 22 : 14;
  const top = big ? 30 : 28;
  const bottom = big ? 16 : 12;
  const isWeek = info.range === 'week';
  const rowH = big ? (isWeek ? 42 : 30) : (isWeek ? 30 : 20);
  const rowGap = isWeek ? (big ? 7 : 6) : (big ? 4 : 4);
  const plotX = gutter;
  const plotW = W - gutter - right;
  const hourW = plotW / 24;
  const rowIndex = new Map(info.days.map((d, i) => [d.ds, i]));
  const height = top + info.days.length * (rowH + rowGap) - rowGap + bottom;

  const shapes = [];
  const texts = [];

  info.days.forEach((d, i) => {
    const y = top + i * (rowH + rowGap);
    shapes.push(rectShape({ x: plotX, y, w: plotW, h: rowH, rx: 2, fill: PALETTE.lane, role: 'lane', ds: d.ds }));
  });
  for (const h of [0, 6, 12, 18, 24]) {
    const x = plotX + h * hourW;
    if (h > 0 && h < 24) shapes.push(lineShape({ x1: x, x2: x, y1: top, y2: height - bottom, stroke: PALETTE.guide, strokeWidth: 1, role: 'guide' }));
  }

  for (const b of blocks) {
    const i = rowIndex.get(b.ds);
    if (i === undefined) continue;
    const y = top + i * (rowH + rowGap);
    // 分钟精确落位，标准块宽 = 1 小时；00:00 整完成时保留 1 分钟可见宽度
    const x = plotX + (b.startMin / 60) * hourW;
    const w = Math.max((1 / 60) * hourW, ((b.endMin - b.startMin) / 60) * hourW);
    shapes.push(rectShape({
      x, y, w, h: rowH, rx: 0, fill: b.color,
      role: 'block', id: b.id, kind: b.kind, layer: b.layer, ds: b.ds,
      tooltip: blockTooltipLines(b),
    }));
  }

  for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 24]) {
    texts.push(textShape({
      x: plotX + h * hourW, y: top - 10, text: `${h}:00`,
      size: big ? 12 : 10.5, fill: PALETTE.axis,
      anchor: h === 0 ? 'start' : h === 24 ? 'end' : 'middle', role: 'axis',
    }));
  }
  info.days.forEach((d, i) => {
    const y = top + i * (rowH + rowGap) + rowH / 2;
    texts.push(textShape({
      x: 4, y: y + (big ? 4 : 3.5), text: `${d.month}/${d.day} 周${WEEK_CN[d.weekday]}`,
      size: big ? 12 : 10.5, fill: d.isToday ? PALETTE.axisStrong : PALETTE.axis,
      anchor: 'start', weight: d.isToday ? 600 : 400, role: 'day-label', ds: d.ds,
    }));
  });

  return { width: W, height, shapes, texts };
}

function buildYearBody(info, blocks, width, big) {
  const W = Math.max(320, Math.round(width));
  const year = info.year;
  const todayDs = fmtLocalDate(info.end);
  const gutter = big ? 40 : 28;
  const right = big ? 20 : 12;
  const top = big ? 30 : 26;
  const bottom = big ? 16 : 12;
  const cols = 12, rows = 31;
  const colGap = big ? 5 : 3;
  const rowGap = big ? 3 : 2.5;
  const colW = (W - gutter - right - colGap * (cols - 1)) / cols;
  const cellH = Math.max(9, Math.min(big ? 24 : 18, colW * 0.88));
  const height = top + rows * (cellH + rowGap) - rowGap + bottom;

  const byDay = new Map();
  for (const b of blocks) {
    const arr = byDay.get(b.ds);
    if (arr) arr.push(b);
    else byDay.set(b.ds, [b]);
  }
  // 年格内细条顺序：按完成时刻先后，最早在上、最晚在下（同刻按层级先后）
  for (const arr of byDay.values()) {
    arr.sort((a, b) => (a.completedMs - b.completedMs) || (a.layer - b.layer) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  const shapes = [];
  const texts = [];
  for (let m = 0; m < cols; m++) {
    const x = gutter + m * (colW + colGap);
    texts.push(textShape({ x: x + colW / 2, y: top - 10, text: `${m + 1}月`, size: big ? 12 : 10.5, fill: PALETTE.axis, anchor: 'middle', role: 'axis' }));
    for (let d = 1; d <= rows; d++) {
      if (d > daysInMonth(year, m + 1)) continue;
      const y = top + (d - 1) * (cellH + rowGap);
      const ds = `${year}-${pad2(m + 1)}-${pad2(d)}`;
      shapes.push(rectShape({ x, y, w: colW, h: cellH, rx: 1.5, fill: PALETTE.lane, role: 'cell', ds, future: ds > todayDs }));
      const arr = byDay.get(ds);
      if (!arr || !arr.length) continue;
      const stripH = cellH / arr.length;
      arr.forEach((b, i) => {
        shapes.push(rectShape({
          x, y: y + i * stripH, w: colW,
          h: i < arr.length - 1 ? stripH + 0.35 : cellH - i * stripH, // 相邻细条微重叠消除抗锯齿白缝
          rx: 0, fill: b.color,
          role: 'block', id: b.id, kind: b.kind, layer: b.layer, ds,
          tooltip: blockTooltipLines(b),
        }));
      });
    }
  }
  for (const d of [1, 5, 10, 15, 20, 25, 31]) {
    texts.push(textShape({
      x: 2, y: top + (d - 1) * (cellH + rowGap) + cellH / 2 + (big ? 4 : 3.5), text: `${d}`,
      size: big ? 11 : 10, fill: PALETTE.axis, anchor: 'start', role: 'axis',
    }));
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

  const base = info.range === 'year'
    ? buildYearBody(info, blocks, forExport ? 1104 : width, forExport)
    : buildTimelineBody(info, blocks, forExport ? 1104 : width, forExport);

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
        : (s.role === 'lane' || s.role === 'cell' ? ` data-mosaic-${s.role}="${escapeXml(s.ds)}"` : '');
      const rxAttr = s.rx ? ` rx="${s.rx}"` : '';
      parts.push(`<rect x="${round2(s.x)}" y="${round2(s.y)}" width="${round2(s.w)}" height="${round2(s.h)}"${rxAttr} fill="${s.fill}"${extra}></rect>`);
    } else if (s.type === 'line') {
      parts.push(`<line x1="${round2(s.x1)}" x2="${round2(s.x2)}" y1="${round2(s.y1)}" y2="${round2(s.y2)}" stroke="${s.stroke}" stroke-width="${s.strokeWidth || 1}"></line>`);
    }
  }
  for (const t of model.texts) {
    const wAttr = t.weight && t.weight !== 400 ? ` font-weight="${t.weight}"` : '';
    parts.push(`<text x="${round2(t.x)}" y="${round2(t.y)}" font-size="${t.size}" fill="${t.fill}" text-anchor="${t.anchor || 'start'}"${wAttr} style="pointer-events:none;user-select:none">${escapeXml(t.text)}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function round2(n) { return Math.round(n * 100) / 100; }

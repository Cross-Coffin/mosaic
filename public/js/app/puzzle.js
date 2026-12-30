// Mosaic · MOSAIC 时间砖带（纯函数层：范围、砖块、配色、两种砖墙与 SVG；不触碰 DOM）
// 规则：一个已完成的日程 = 一块砖（按事件类型取色）；一条心情记录 = 一块砖（按心情取色）；
// 里程碑 / 目标达成仍是金色成就砖。时间锚点统一为「完成 / 记录时刻」（completedAt / createdAt）。
// 两种视图：art = 纯色艺术墙（按发生时刻等大零缝密铺）；aligned = 日期对齐墙（每天/每周固定格子，砖落对应格）。
// 周 = 最近 7 天，月 = 最近 28 天，年 = 当年 1 月 1 日至今。
// 砖块自身永远没有文字、角标或描边；日期刻度与说明只在格子背景、坐标文字、tooltip 与页脚图例里。

export const EVENT_TYPES = [
  { key: 'work', label: '工作', color: '#6c5ce7' },
  { key: 'study', label: '学习', color: '#4d96ff' },
  { key: 'life', label: '生活', color: '#2ecc71' },
  { key: 'health', label: '健康', color: '#ff6b6b' },
  { key: 'other', label: '其他', color: '#a8b0bf' },
];
export const EVENT_TYPE_MAP = Object.fromEntries(EVENT_TYPES.map((t) => [t.key, t]));

// 与情绪板块的按钮色一一对应（六种基础心情 + 六种额外心情；色值同 public/css/mood-detail.css）
export const MOOD_TILES = [
  { key: 'happy', label: '开心', emoji: '😊', color: '#ffa94d' },
  { key: 'calm', label: '平静', emoji: '😌', color: '#2ecc71' },
  { key: 'neutral', label: '一般', emoji: '😐', color: '#a8b0bf' },
  { key: 'sad', label: '难过', emoji: '😢', color: '#4d96ff' },
  { key: 'angry', label: '生气', emoji: '😠', color: '#ff6b6b' },
  { key: 'anxious', label: '焦虑', emoji: '😰', color: '#6c5ce7' },
  { key: 'excited', label: '兴奋', emoji: '🤩', color: '#ffa94d' },
  { key: 'proud', label: '得意', emoji: '😎', color: '#6c5ce7' },
  { key: 'loved', label: '心动', emoji: '🥰', color: '#ff6b6b' },
  { key: 'wronged', label: '委屈', emoji: '🥺', color: '#4d96ff' },
  { key: 'tired', label: '疲惫', emoji: '😪', color: '#a8b0bf' },
  { key: 'healed', label: '治愈', emoji: '🌱', color: '#2ecc71' },
];
export const MOOD_TILE_MAP = Object.fromEntries(MOOD_TILES.map((t) => [t.key, t]));

// 成就砖保持金色，不受事件类型色影响
export const MILESTONE_COLOR = '#e8c77a';
export const GOAL_COLOR = '#f2b83c';

// 周/月/年各用多少列方砖：宽屏 12 / 24 / 24，窄屏 8 / 12 / 12。
// 年不按月分墙，直接续在月墙后面——同样 24 列，砖数越多墙自然越高。
export const VIEW_COLS = {
  week: { wide: 12, narrow: 8 },
  month: { wide: 24, narrow: 12 },
  year: { wide: 24, narrow: 12 },
};
export const NARROW_WIDTH = 640;
export const EXPORT_WIDTH = 1104;
export const EXPORT_MARGIN = 56;
export const MOSAIC_MODES = ['art', 'aligned'];
export const MOSAIC_POSTERS = ['classic', 'annual'];
// Canvas 上限保护：单边 12000px、总像素 6400 万；经典模板至少 3200px 宽
export const EXPORT_LIMITS = { maxDimension: 12000, maxPixels: 64000000, baseScale: 3, minOutputWidth: 3200 };

const EXPORT_FONT = '"PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif';
const PRINT = {
  paper: '#ffffff',
  title: '#242836',
  sub: '#6b7086',
  muted: '#8f95a8',
  legendGroup: '#9aa0b4',
  legendLabel: '#6b7086',
  emptyBg: '#f5f4f0',
  brand: ['#6c5ce7', '#ff6b6b', '#ffa94d', '#2ecc71', '#4d96ff'],
};
// 年度海报模板：暖纸底 + 大标题，与经典白底海报区分
const PRINT_ANNUAL = {
  paper: '#fbf8f2',
  title: '#26242f',
  sub: '#736d63',
  muted: '#9a9388',
  legendGroup: '#9a9388',
  legendLabel: '#6f6a60',
  emptyBg: '#f0ece3',
  brand: PRINT.brand,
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

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtDateTime(dt) {
  return `${dt.getMonth() + 1}月${dt.getDate()}日 ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

function escapeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

export function moodTileKey(m) {
  if (!m || typeof m !== 'object') return 'neutral';
  if (m.mood === 'other') {
    return m.extra && MOOD_TILE_MAP[m.extra] ? m.extra : 'neutral';
  }
  return MOOD_TILE_MAP[m.mood] ? m.mood : 'neutral';
}

export function moodColor(m) {
  return MOOD_TILE_MAP[moodTileKey(m)].color;
}

function moodMoment(m) {
  // 「按写入时间」：优先用记录真正写入的 createdAt；没有时退回 date + time（或正午）
  const created = parseDate(m.createdAt);
  if (created) return created;
  if (typeof m.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.date)) {
    const t = typeof m.time === 'string' && /^\d{2}:\d{2}/.test(m.time) ? m.time.slice(0, 5) : '12:00';
    return parseDate(`${m.date}T${t}:00`);
  }
  return null;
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

// 收集窗口内所有砖块：已完成事件（含成就事件）+ 每条心情记录。统一按发生时刻升序排列。
export function collectMosaicBricks({ events = [], moods = [], goals = [], rangeInfo } = {}) {
  const info = rangeInfo || makeMosaicRange('week');
  const goalMap = new Map((Array.isArray(goals) ? goals : []).filter(Boolean).map((g) => [g.id, g]));
  const bricks = [];

  for (const e of Array.isArray(events) ? events : []) {
    if (!e || e.completed !== true) continue;
    const dt = parseDate(e.completedAt || e.updatedAt || e.createdAt);
    if (!dt) continue;
    const ds = fmtLocalDate(dt);
    if (!info.daySet.has(ds)) continue;
    const ach = e.achievementKind === 'milestone' ? 'milestone' : e.achievementKind === 'goal' ? 'goal' : null;
    const kind = ach || 'event';
    const type = EVENT_TYPE_MAP[e.type] ? e.type : 'other';
    const color = ach === 'goal' ? GOAL_COLOR : ach === 'milestone' ? MILESTONE_COLOR : EVENT_TYPE_MAP[type].color;
    bricks.push({
      id: `event:${e.id}`,
      source: 'event',
      sourceId: String(e.id || ''),
      kind,
      layer: ach === 'goal' ? 2 : ach === 'milestone' ? 1 : 0,
      title: String(e.title || '未命名'),
      color,
      type,
      typeLabel: EVENT_TYPE_MAP[type].label,
      ts: dt.getTime(),
      ds,
      timeLabel: fmtDateTime(dt),
      goalTitle: resolveGoalTitle(e, goalMap),
      achievementRef: e.achievementRef || null,
    });
  }

  for (const m of Array.isArray(moods) ? moods : []) {
    if (!m || typeof m !== 'object') continue;
    const dt = moodMoment(m);
    if (!dt) continue;
    const ds = fmtLocalDate(dt);
    if (!info.daySet.has(ds)) continue;
    const tile = MOOD_TILE_MAP[moodTileKey(m)];
    let title = tile.label;
    let emoji = tile.emoji;
    if (m.mood === 'other') {
      const extraTile = m.extra && MOOD_TILE_MAP[m.extra];
      title = extraTile ? extraTile.label : (m.extra ? String(m.extra) : '其他');
      emoji = extraTile ? extraTile.emoji : '✨';
    }
    bricks.push({
      id: `mood:${m.id}`,
      source: 'mood',
      sourceId: String(m.id || ''),
      kind: 'mood',
      layer: 0,
      title,
      emoji,
      color: tile.color,
      tileKey: tile.key,
      ts: dt.getTime(),
      ds,
      timeLabel: fmtDateTime(dt),
      note: typeof m.note === 'string' ? m.note.trim() : '',
    });
  }

  bricks.sort((a, b) => (a.ts - b.ts)
    || (a.layer - b.layer)
    || (a.source === b.source ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : (a.source === 'event' ? -1 : 1)));
  return bricks;
}

export function brickTooltipLines(b) {
  if (!b) return [];
  const lines = [b.source === 'mood' && b.emoji ? `${b.emoji} ${b.title}` : b.title];
  if (b.source === 'mood') {
    lines.push(`心情记录 · ${b.timeLabel}`);
    if (b.note) lines.push(b.note);
  } else if (b.kind === 'milestone') {
    lines.push(`里程碑达成 · ${b.timeLabel}`);
    if (b.goalTitle) lines.push(`所属目标 ${b.goalTitle}`);
  } else if (b.kind === 'goal') {
    lines.push(`目标达成 · ${b.timeLabel}`);
    if (b.goalTitle) lines.push(`所属目标 ${b.goalTitle}`);
  } else {
    lines.push(`${b.typeLabel || '日程'} · 完成 ${b.timeLabel}`);
    if (b.goalTitle) lines.push(`所属目标 ${b.goalTitle}`);
  }
  return lines;
}

export function buildLegendGroups() {
  return [
    { key: 'event', label: '日程', items: EVENT_TYPES.map((t) => ({ key: t.key, label: t.label, color: t.color })) },
    { key: 'mood', label: '心情', items: MOOD_TILES.map((t) => ({ key: t.key, label: t.label, color: t.color })) },
    {
      key: 'achievement', label: '成就',
      items: [
        { key: 'milestone', label: '里程碑', color: MILESTONE_COLOR },
        { key: 'goal', label: '目标达成', color: GOAL_COLOR },
      ],
    },
  ];
}

function countBricks(bricks) {
  let events = 0, moods = 0, milestone = 0, goal = 0;
  for (const b of bricks) {
    if (b.source === 'mood') { moods += 1; continue; }
    events += 1;
    if (b.kind === 'milestone') milestone += 1;
    else if (b.kind === 'goal') goal += 1;
  }
  return { total: bricks.length, events, moods, milestone, goal };
}

function buildWall(info, bricks, width) {
  const W = Math.max(240, Math.round(width));
  const narrow = W < NARROW_WIDTH;
  const cols = VIEW_COLS[info.range][narrow ? 'narrow' : 'wide'];
  // 整数边长与整数坐标：相邻砖块共用同一条边，渲染时不会出现半像素缝
  const brickSize = Math.max(1, Math.floor(W / cols));
  const wallW = brickSize * cols;
  const offsetX = Math.floor((W - wallW) / 2);
  const rows = bricks.length ? Math.ceil(bricks.length / cols) : 0;
  const shapes = bricks.map((b, i) => ({
    type: 'rect',
    x: offsetX + (i % cols) * brickSize,
    y: Math.floor(i / cols) * brickSize,
    w: brickSize,
    h: brickSize,
    rx: 0,
    fill: b.color,
    role: 'brick',
    id: b.id,
    kind: b.kind,
    source: b.source,
    index: i,
  }));
  return { width: W, height: rows * brickSize, shapes, texts: [], cols, brickSize, rows, offsetX, wallWidth: wallW };
}

const WEEKDAYS_CN = ['日', '一', '二', '三', '四', '五', '六'];
function shiftWeekday(wd, weekStart) { return (wd - weekStart + 7) % 7; }

// 日期对齐墙：每天/每周有固定位置，砖块落在所属日期的格子里；坐标文字只在格子外/背景上，砖块自身保持纯色
function buildAlignedWall(info, bricks, width, weekStart = 1) {
  const W = Math.max(240, Math.round(width));
  const narrow = W < NARROW_WIDTH;
  const ws = weekStart === 0 ? 0 : 1;
  const gap = info.range === 'year' ? 2 : 3;
  const byDay = new Map();
  for (const b of bricks) {
    if (!byDay.has(b.ds)) byDay.set(b.ds, []);
    byDay.get(b.ds).push(b);
  }

  const cells = [];
  let cols = 7, rows = 0;
  const axisLeft = info.range === 'year' ? (narrow ? 18 : 24) : (info.range === 'month' ? 26 : 0);
  const axisTop = info.range === 'year' ? 22 : (info.range === 'month' ? 20 : 24);
  let dayCols, brickGap, brickSize, pitch, dayLabelH = 0;

  if (info.range === 'week') {
    cols = 7; rows = 1;
    dayCols = narrow ? 3 : 5;
    brickGap = narrow ? 1 : 2;
    const cellW = Math.max(dayCols, Math.floor((W - (cols - 1) * gap) / cols));
    brickSize = Math.max(2, Math.floor((cellW - (dayCols - 1) * brickGap) / dayCols));
    pitch = brickSize + brickGap;
    const maxRows = Math.max(1, ...info.days.map((d) => Math.ceil((byDay.get(d.ds) || []).length / dayCols)));
    const cellH = maxRows * pitch - brickGap;
    for (let i = 0; i < info.days.length; i++) {
      cells.push({ day: info.days[i], row: 0, col: i, x: i * (cellW + gap), y: axisTop, w: cellW, h: cellH, bricks: byDay.get(info.days[i].ds) || [] });
    }
  } else if (info.range === 'month') {
    cols = 7;
    const firstCol = shiftWeekday(info.days[0].weekday, ws);
    rows = Math.ceil((firstCol + info.days.length) / 7);
    dayCols = narrow ? 3 : 5;
    brickGap = narrow ? 1 : 2;
    const cellW = Math.max(dayCols, Math.floor((W - axisLeft - (cols - 1) * gap) / cols));
    brickSize = Math.max(2, Math.floor((cellW - (dayCols - 1) * brickGap) / dayCols));
    pitch = brickSize + brickGap;
    dayLabelH = 13;
    const maxRows = Math.max(1, ...info.days.map((d) => Math.ceil((byDay.get(d.ds) || []).length / dayCols)));
    const cellH = dayLabelH + maxRows * pitch - brickGap;
    for (let i = 0; i < info.days.length; i++) {
      const slot = firstCol + i;
      cells.push({
        day: info.days[i], row: Math.floor(slot / 7), col: slot % 7,
        x: axisLeft + (slot % 7) * (cellW + gap), y: axisTop, w: cellW, h: cellH,
        bricks: byDay.get(info.days[i].ds) || [],
      });
    }
  } else {
    // 年：7 行星期 × 53 列周（GitHub 贡献图式），每天落在固定 (星期, 周) 格
    const jan1 = new Date(info.year, 0, 1);
    const firstCol = shiftWeekday(jan1.getDay(), ws);
    dayCols = narrow ? 2 : 3;
    brickGap = 1;
    const lastSlot = firstCol + info.days.length - 1;
    cols = Math.floor(lastSlot / 7) + 1;
    rows = 7;
    const cellW = Math.max(dayCols, Math.floor((W - axisLeft - (cols - 1) * gap) / cols));
    brickSize = Math.max(2, Math.floor((cellW - (dayCols - 1) * brickGap) / dayCols));
    pitch = brickSize + brickGap;
    const maxRows = Math.max(1, ...info.days.map((d) => Math.ceil((byDay.get(d.ds) || []).length / dayCols)));
    const cellH = maxRows * pitch - brickGap;
    for (let i = 0; i < info.days.length; i++) {
      const slot = firstCol + i;
      cells.push({
        day: info.days[i], row: slot % 7, col: Math.floor(slot / 7),
        x: axisLeft + Math.floor(slot / 7) * (cellW + gap), y: axisTop, w: cellW, h: cellH,
        bricks: byDay.get(info.days[i].ds) || [],
      });
    }
  }

  // 每行的实际高度取该行格子的最大高度（年视图按星期行、月视图按周行）
  const rowHeights = Array.from({ length: rows }, () => 0);
  for (const c of cells) rowHeights[c.row] = Math.max(rowHeights[c.row], c.h);
  const rowTop = [];
  let y = axisTop;
  for (let r = 0; r < rows; r++) { rowTop[r] = y; y += rowHeights[r] + gap; }
  for (const c of cells) c.y = rowTop[c.row];

  const shapes = [];
  const texts = [];
  // 刻度：周=每列日期，月=星期列 + 周起始日期，年=月份列 + 星期行
  if (info.range === 'week') {
    for (const c of cells) {
      const label = `${c.day.month}/${c.day.day} 周${WEEKDAYS_CN[c.day.weekday]}`;
      texts.push(textShape({ x: c.x + c.w / 2, y: axisTop - 8, text: label, size: narrow ? 9 : 10, weight: c.day.isToday ? 700 : 400, fill: c.day.isToday ? '#6c5ce7' : PRINT.muted, anchor: 'middle', role: 'axis-label' }));
    }
  } else if (info.range === 'month') {
    const cellW = cells.length ? cells[0].w : 0;
    for (let col = 0; col < cols; col++) {
      const wd = (col + ws) % 7;
      texts.push(textShape({ x: axisLeft + col * (cellW + gap) + cellW / 2, y: axisTop - 6, text: `周${WEEKDAYS_CN[wd]}`, size: 10, fill: PRINT.muted, anchor: 'middle', role: 'axis-label' }));
    }
    const byRow = new Map();
    for (const c of cells) if (!byRow.has(c.row)) byRow.set(c.row, c.day);
    for (const [r, d] of byRow) {
      texts.push(textShape({ x: axisLeft - 5, y: rowTop[r] + 12, text: `${d.month}/${d.day}`, size: 9, fill: PRINT.muted, anchor: 'end', role: 'axis-label' }));
    }
  } else {
    const cellW = cells.length ? cells[0].w : 0;
    const step = narrow ? 3 : 1;
    const jan1Col = shiftWeekday(new Date(info.year, 0, 1).getDay(), ws);
    for (let mo = 1; mo <= 12; mo += step) {
      const idx = Math.round((new Date(info.year, mo - 1, 1) - new Date(info.year, 0, 1)) / 86400000);
      const col = Math.floor((jan1Col + idx) / 7);
      if (col >= cols) continue;
      texts.push(textShape({ x: axisLeft + col * (cellW + gap), y: axisTop - 7, text: `${mo}月`, size: 9, fill: PRINT.muted, anchor: 'start', role: 'axis-label' }));
    }
    for (let r = 0; r < rows; r++) {
      if (narrow && r % 2 === 1) continue;
      texts.push(textShape({ x: axisLeft - 5, y: rowTop[r] + rowHeights[r] / 2 + 3, text: WEEKDAYS_CN[(r + ws) % 7], size: 9, fill: PRINT.muted, anchor: 'end', role: 'axis-label' }));
    }
  }

  let index = 0;
  for (const c of cells) {
    shapes.push(rectShape({
      x: c.x, y: c.y, w: c.w, h: c.h, rx: 2,
      fill: c.bricks.length ? '#f3f3f8' : '#fafafd',
      stroke: info.range === 'year' ? undefined : '#e8eaf2',
      strokeWidth: 1,
      role: 'day-cell', ds: c.day.ds,
    }));
    if (dayLabelH) {
      texts.push(textShape({
        x: c.x + 3, y: c.y + 10, text: String(c.day.day), size: 8.5,
        weight: c.day.isToday ? 700 : 400, fill: c.day.isToday ? '#6c5ce7' : PRINT.muted,
        anchor: 'start', role: 'axis-label',
      }));
    }
    const brickY = c.y + dayLabelH;
    for (let j = 0; j < c.bricks.length; j++) {
      const b = c.bricks[j];
      shapes.push({
        type: 'rect',
        x: c.x + (j % dayCols) * pitch,
        y: brickY + Math.floor(j / dayCols) * pitch,
        w: brickSize, h: brickSize, rx: 0,
        fill: b.color, role: 'brick', id: b.id, kind: b.kind, source: b.source,
        index: index++, ds: c.day.ds,
      });
    }
  }

  const height = rowTop[rows - 1] + rowHeights[rows - 1];
  return {
    width: W, height, shapes, texts, cols, rows, brickSize, dayCols, axisLeft, axisTop,
    mode: 'aligned', offsetX: axisLeft, wallWidth: W - axisLeft,
  };
}

// 导出 Canvas 尺寸保护：按上限等比缩小，避免砖数过多时超过浏览器 canvas 尺寸/像素上限
export function computeExportCanvas(width, height, limits = EXPORT_LIMITS) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const baseScale = Math.max(limits.baseScale, limits.minOutputWidth / w);
  const scale = Math.min(baseScale, limits.maxDimension / w, limits.maxDimension / h, Math.sqrt(limits.maxPixels / (w * h)));
  let outW = Math.max(1, Math.min(limits.maxDimension, Math.floor(w * scale)));
  let outH = Math.max(1, Math.min(limits.maxDimension, Math.floor(h * scale)));
  let finalScale = scale;
  if (outW * outH > limits.maxPixels) {
    const k = Math.sqrt(limits.maxPixels / (outW * outH));
    outW = Math.max(1, Math.floor(outW * k));
    outH = Math.max(1, Math.floor(outH * k));
    finalScale *= k;
  }
  return { width: outW, height: outH, scale: finalScale, capped: finalScale < baseScale - 1e-6 };
}

function rectShape(attrs) { return Object.assign({ type: 'rect' }, attrs); }
function textShape(attrs) { return Object.assign({ type: 'text' }, attrs); }

function translateShape(s, dx, dy) {
  if (s.type === 'rect' || s.type === 'text') return Object.assign({}, s, { x: s.x + dx, y: s.y + dy });
  return Object.assign({}, s, { x1: s.x1 + dx, x2: s.x2 + dx, y1: s.y1 + dy, y2: s.y2 + dy });
}

function approxTextWidth(str, size) {
  let w = 0;
  for (const ch of String(str || '')) {
    w += /[\u2e80-\u9fff\uff00-\uffef]/.test(ch) ? size : size * 0.56;
  }
  return w;
}

function layoutLegend(groups, margin, top, contentW, theme = PRINT) {
  const shapes = [];
  const texts = [];
  const rowStep = 21;
  const groupGap = 18;
  const itemGap = 12;
  const labelSize = 10;
  const itemSize = 11;
  const chip = 9;
  let x = margin;
  let row = 0;
  for (const g of groups) {
    const labelW = approxTextWidth(g.label, labelSize);
    const items = g.items.map((it) => ({ ...it, w: chip + 5 + approxTextWidth(it.label, itemSize) }));
    const total = labelW + 8 + items.reduce((a, it) => a + it.w, 0) + itemGap * (items.length - 1);
    if (x > margin && x + total > margin + contentW) { x = margin; row += 1; }
    const y = top + row * rowStep;
    texts.push(textShape({ x, y, text: g.label, size: labelSize, weight: 700, fill: theme.legendGroup, anchor: 'start', role: 'legend-group' }));
    x += labelW + 8;
    for (const it of items) {
      shapes.push(rectShape({ x, y: y - 8.5, w: chip, h: chip, rx: 2, fill: it.color, role: 'legend-chip' }));
      texts.push(textShape({ x: x + chip + 5, y, text: it.label, size: itemSize, fill: theme.legendLabel, anchor: 'start', role: 'legend-label' }));
      x += it.w + itemGap;
    }
    x += groupGap - itemGap;
  }
  return { shapes, texts, rows: row + 1, height: (row + 1) * rowStep };
}

function buildExportModel(info, bricks, body, counts, summaryText, legendGroups, { poster = 'classic', mode = 'art' } = {}) {
  const margin = EXPORT_MARGIN;
  const widthOut = body.width + margin * 2;
  const annual = poster === 'annual';
  const theme = annual ? PRINT_ANNUAL : PRINT;
  const top = 54;
  const wallTop = top + (annual ? 92 : 76);
  const shapes = [rectShape({ x: 0, y: 0, w: widthOut, h: 0, rx: 0, fill: theme.paper, role: 'bg' })];
  const texts = [
    textShape({ x: margin, y: top + (annual ? 30 : 24), text: annual ? `MOSAIC ${info.year}` : 'MOSAIC', size: annual ? 34 : 28, weight: 800, fill: theme.title, anchor: 'start', role: 'title' }),
    textShape({ x: margin, y: top + (annual ? 54 : 49), text: annual ? `${info.label} · 时间留下的颜色` : info.label, size: 13, fill: theme.sub, anchor: 'start', role: 'period' }),
  ];
  // 右上角五色砖，与软件右上角的入口呼应
  for (let i = 0; i < PRINT.brand.length; i++) {
    shapes.push(rectShape({
      x: widthOut - margin - (PRINT.brand.length - i) * 17 + 4, y: top + 10,
      w: 11, h: 11, rx: 3, fill: PRINT.brand[i], role: 'brand-chip',
    }));
  }
  if (annual) {
    const barW = body.width / theme.brand.length;
    for (let i = 0; i < theme.brand.length; i++) {
      shapes.push(rectShape({ x: margin + i * barW, y: wallTop - 16, w: Math.ceil(barW), h: 3, rx: 0, fill: theme.brand[i], role: 'poster-rule' }));
    }
  }

  let wallH;
  if (bricks.length) {
    wallH = body.height;
    for (const s of body.shapes) shapes.push(translateShape(s, margin, wallTop));
  } else {
    wallH = 200;
    shapes.push(rectShape({ x: margin, y: wallTop, w: body.width, h: wallH, rx: 0, fill: theme.emptyBg, role: 'empty-bg' }));
    texts.push(textShape({ x: margin + body.width / 2, y: wallTop + 108, text: '这一段时间还没有色块', size: 15, fill: theme.muted, anchor: 'middle', role: 'empty' }));
  }

  const legendTop = wallTop + wallH + 38;
  const legend = layoutLegend(legendGroups, margin, legendTop, body.width, theme);
  shapes.push(...legend.shapes);
  texts.push(...legend.texts);
  const summaryY = legendTop + (legend.rows - 1) * 21 + 30;
  texts.push(textShape({ x: widthOut - margin, y: summaryY, text: summaryText, size: 11.5, fill: theme.sub, anchor: 'end', role: 'summary' }));
  if (annual) {
    texts.push(textShape({ x: margin, y: summaryY, text: mode === 'aligned' ? '按完成 / 记录时刻落位' : '完成的日程与心情', size: 11, fill: theme.muted, anchor: 'start', role: 'poster-note' }));
  }
  const heightOut = summaryY + margin - 14;
  shapes[0].h = heightOut;

  return {
    width: widthOut, height: heightOut, range: info.range, year: info.year,
    label: info.label, fileBase: annual ? `${info.fileBase}-annual` : info.fileBase,
    ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
    shapes, texts, counts, summaryText, legendGroups, blocks: bricks, empty: bricks.length === 0,
    poster: annual ? 'annual' : 'classic', mode,
    geometry: { cols: body.cols, brickSize: body.brickSize, rows: body.rows, offsetX: body.offsetX, wallWidth: body.wallWidth, wallTop, margin },
  };
}

// 统一模型：屏幕与导出 PNG 共用同一份砖块顺序、配色与几何
export function buildMosaicModel({ range = 'week', now = new Date(), width = 960, events = [], moods = [], goals = [], forExport = false, mode = 'art', poster = 'classic', weekStart = 1 } = {}) {
  const info = makeMosaicRange(range, now);
  const bricks = collectMosaicBricks({ events, moods, goals, rangeInfo: info });
  const counts = countBricks(bricks);
  const summaryText = `色块 ${counts.total} · 日程 ${counts.events} · 心情 ${counts.moods} · 里程碑 ${counts.milestone} · 目标达成 ${counts.goal}`;
  const legendGroups = buildLegendGroups();
  const bodyW = forExport ? EXPORT_WIDTH : Math.max(240, Math.round(width || 960));
  const aligned = MOSAIC_MODES.includes(mode) && mode === 'aligned';
  const body = aligned ? buildAlignedWall(info, bricks, bodyW, weekStart) : buildWall(info, bricks, bodyW);

  if (forExport) return buildExportModel(info, bricks, body, counts, summaryText, legendGroups, { poster, mode: aligned ? 'aligned' : 'art' });

  return {
    width: body.width, height: body.height, range: info.range, year: info.year,
    label: info.label, fileBase: info.fileBase, ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
    shapes: body.shapes, texts: body.texts, counts, summaryText, legendGroups, blocks: bricks,
    empty: bricks.length === 0, mode: aligned ? 'aligned' : 'art',
    geometry: { cols: body.cols, brickSize: body.brickSize, rows: body.rows, offsetX: body.offsetX, wallWidth: body.wallWidth },
  };
}

export function puzzleSvgMarkup(model, { forExport = false } = {}) {
  const parts = [];
  const brickMap = (!forExport && Array.isArray(model.blocks))
    ? new Map(model.blocks.map((b) => [b.id, b])) : null;
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" class="mosaic-svg" viewBox="0 0 ${model.width} ${model.height}" width="${model.width}" height="${model.height}" shape-rendering="crispEdges" font-family='${EXPORT_FONT}' role="img" aria-label="${escapeXml(model.ariaLabel)}">`);
  for (const s of model.shapes) {
    if (s.type === 'rect') {
      const rxAttr = s.rx ? ` rx="${s.rx}"` : '';
      const strokeAttr = s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.strokeWidth || 1}"` : '';
      const brickAttrs = s.role === 'brick'
        ? ` data-mosaic-block="${escapeXml(s.id)}" data-mosaic-kind="${escapeXml(s.kind)}"`
        : '';
      const cellAttr = s.role === 'day-cell' && s.ds ? ` data-mosaic-cell="${escapeXml(s.ds)}"` : '';
      const animAttr = (!forExport && s.role === 'brick') ? ` style="--i:${Math.min(s.index || 0, 24)}"` : '';
      let a11yAttrs = '';
      if (!forExport && s.role === 'brick') {
        const b = brickMap && brickMap.get(s.id);
        const label = b ? brickTooltipLines(b).join('，') : '色块';
        a11yAttrs = ` class="mosaic-brick" role="button" tabindex="0" aria-label="${escapeXml(label)}" data-mosaic-source="${escapeXml(b ? b.source : '')}" data-mosaic-source-id="${escapeXml(b ? b.sourceId : '')}" data-mosaic-ds="${escapeXml(s.ds || (b && b.ds) || '')}"`;
      }
      parts.push(`<rect x="${round3(s.x)}" y="${round3(s.y)}" width="${round3(s.w)}" height="${round3(s.h)}"${rxAttr} fill="${s.fill}"${strokeAttr}${brickAttrs}${cellAttr}${animAttr}${a11yAttrs}></rect>`);
    } else if (s.type === 'line') {
      parts.push(`<line x1="${round3(s.x1)}" x2="${round3(s.x2)}" y1="${round3(s.y1)}" y2="${round3(s.y2)}" stroke="${s.stroke}" stroke-width="${s.strokeWidth || 1}"></line>`);
    }
  }
  for (const t of model.texts) {
    const wAttr = t.weight && t.weight !== 400 ? ` font-weight="${t.weight}"` : '';
    const haloAttr = t.halo ? ` stroke="${PRINT.paper}" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"` : '';
    const axisAttr = t.role === 'axis-label' ? ' data-mosaic-axis="1"' : '';
    parts.push(`<text x="${round3(t.x)}" y="${round3(t.y)}" font-size="${t.size}" fill="${t.fill}" text-anchor="${t.anchor || 'start'}"${wAttr}${haloAttr}${axisAttr} style="pointer-events:none;user-select:none">${escapeXml(t.text)}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function round3(n) { return Math.round(n * 1000) / 1000; }

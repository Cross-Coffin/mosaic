// Mosaic · MOSAIC 时间砖带（纯函数层：范围、砖块、配色、等大方砖密铺与 SVG；不触碰 DOM）
// 规则：一个已完成的日程 = 一块砖（按事件类型取色）；一条心情记录 = 一块砖（按心情取色）；
// 里程碑 / 目标达成仍是金色成就砖。所有砖按发生时刻升序，逐行从左到右、从左到右换行，等大、零缝、密铺成墙。
// 周 = 最近 7 天，月 = 最近 28 天，年 = 当年 1 月 1 日至今；年视图是一面连续的墙，不再分月。
// 砖块自身永远没有文字、角标或描边；信息只在悬停 tooltip 与页脚图例里。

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

function layoutLegend(groups, margin, top, contentW) {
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
    texts.push(textShape({ x, y, text: g.label, size: labelSize, weight: 700, fill: PRINT.legendGroup, anchor: 'start', role: 'legend-group' }));
    x += labelW + 8;
    for (const it of items) {
      shapes.push(rectShape({ x, y: y - 8.5, w: chip, h: chip, rx: 2, fill: it.color, role: 'legend-chip' }));
      texts.push(textShape({ x: x + chip + 5, y, text: it.label, size: itemSize, fill: PRINT.legendLabel, anchor: 'start', role: 'legend-label' }));
      x += it.w + itemGap;
    }
    x += groupGap - itemGap;
  }
  return { shapes, texts, rows: row + 1, height: (row + 1) * rowStep };
}

function buildExportModel(info, bricks, body, counts, summaryText, legendGroups) {
  const margin = EXPORT_MARGIN;
  const widthOut = body.width + margin * 2;
  const top = 54;
  const wallTop = top + 76;
  const shapes = [rectShape({ x: 0, y: 0, w: widthOut, h: 0, rx: 0, fill: PRINT.paper, role: 'bg' })];
  const texts = [
    textShape({ x: margin, y: top + 24, text: 'MOSAIC', size: 28, weight: 800, fill: PRINT.title, anchor: 'start', role: 'title' }),
    textShape({ x: margin, y: top + 49, text: info.label, size: 13, fill: PRINT.sub, anchor: 'start', role: 'period' }),
  ];
  // 右上角五色砖，与软件右上角的入口呼应
  for (let i = 0; i < PRINT.brand.length; i++) {
    shapes.push(rectShape({
      x: widthOut - margin - (PRINT.brand.length - i) * 17 + 4, y: top + 10,
      w: 11, h: 11, rx: 3, fill: PRINT.brand[i], role: 'brand-chip',
    }));
  }

  let wallH;
  if (bricks.length) {
    wallH = body.height;
    for (const s of body.shapes) shapes.push(translateShape(s, margin, wallTop));
  } else {
    wallH = 200;
    shapes.push(rectShape({ x: margin, y: wallTop, w: body.width, h: wallH, rx: 0, fill: PRINT.emptyBg, role: 'empty-bg' }));
    texts.push(textShape({ x: margin + body.width / 2, y: wallTop + 108, text: '这一段时间还没有色块', size: 15, fill: PRINT.muted, anchor: 'middle', role: 'empty' }));
  }

  const legendTop = wallTop + wallH + 38;
  const legend = layoutLegend(legendGroups, margin, legendTop, body.width);
  shapes.push(...legend.shapes);
  texts.push(...legend.texts);
  const summaryY = legendTop + (legend.rows - 1) * 21 + 30;
  texts.push(textShape({ x: widthOut - margin, y: summaryY, text: summaryText, size: 11.5, fill: PRINT.sub, anchor: 'end', role: 'summary' }));
  const heightOut = summaryY + margin - 14;
  shapes[0].h = heightOut;

  return {
    width: widthOut, height: heightOut, range: info.range, year: info.year,
    label: info.label, fileBase: info.fileBase, ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
    shapes, texts, counts, summaryText, legendGroups, blocks: bricks, empty: bricks.length === 0,
    geometry: { cols: body.cols, brickSize: body.brickSize, rows: body.rows, offsetX: body.offsetX, wallWidth: body.wallWidth, wallTop, margin },
  };
}

// 统一模型：屏幕与导出 PNG 共用同一份砖块顺序、配色与几何
export function buildMosaicModel({ range = 'week', now = new Date(), width = 960, events = [], moods = [], goals = [], forExport = false } = {}) {
  const info = makeMosaicRange(range, now);
  const bricks = collectMosaicBricks({ events, moods, goals, rangeInfo: info });
  const counts = countBricks(bricks);
  const summaryText = `色块 ${counts.total} · 日程 ${counts.events} · 心情 ${counts.moods} · 里程碑 ${counts.milestone} · 目标达成 ${counts.goal}`;
  const legendGroups = buildLegendGroups();
  const bodyW = forExport ? EXPORT_WIDTH : Math.max(240, Math.round(width || 960));
  const body = buildWall(info, bricks, bodyW);

  if (forExport) return buildExportModel(info, bricks, body, counts, summaryText, legendGroups);

  return {
    width: body.width, height: body.height, range: info.range, year: info.year,
    label: info.label, fileBase: info.fileBase, ariaLabel: `MOSAIC ${info.label}：${summaryText}`,
    shapes: body.shapes, texts: body.texts, counts, summaryText, legendGroups, blocks: bricks,
    empty: bricks.length === 0,
    geometry: { cols: body.cols, brickSize: body.brickSize, rows: body.rows, offsetX: body.offsetX, wallWidth: body.wallWidth },
  };
}

export function puzzleSvgMarkup(model, { forExport = false } = {}) {
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" class="mosaic-svg" viewBox="0 0 ${model.width} ${model.height}" width="${model.width}" height="${model.height}" shape-rendering="crispEdges" font-family='${EXPORT_FONT}' role="img" aria-label="${escapeXml(model.ariaLabel)}">`);
  for (const s of model.shapes) {
    if (s.type === 'rect') {
      const rxAttr = s.rx ? ` rx="${s.rx}"` : '';
      const brickAttrs = s.role === 'brick'
        ? ` data-mosaic-block="${escapeXml(s.id)}" data-mosaic-kind="${escapeXml(s.kind)}"`
        : '';
      const animAttr = (!forExport && s.role === 'brick') ? ` style="--i:${Math.min(s.index || 0, 24)}"` : '';
      parts.push(`<rect x="${round3(s.x)}" y="${round3(s.y)}" width="${round3(s.w)}" height="${round3(s.h)}"${rxAttr} fill="${s.fill}"${brickAttrs}${animAttr}></rect>`);
    } else if (s.type === 'line') {
      parts.push(`<line x1="${round3(s.x1)}" x2="${round3(s.x2)}" y1="${round3(s.y1)}" y2="${round3(s.y2)}" stroke="${s.stroke}" stroke-width="${s.strokeWidth || 1}"></line>`);
    }
  }
  for (const t of model.texts) {
    const wAttr = t.weight && t.weight !== 400 ? ` font-weight="${t.weight}"` : '';
    const haloAttr = t.halo ? ` stroke="${PRINT.paper}" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"` : '';
    parts.push(`<text x="${round3(t.x)}" y="${round3(t.y)}" font-size="${t.size}" fill="${t.fill}" text-anchor="${t.anchor || 'start'}"${wAttr}${haloAttr} style="pointer-events:none;user-select:none">${escapeXml(t.text)}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function round3(n) { return Math.round(n * 1000) / 1000; }

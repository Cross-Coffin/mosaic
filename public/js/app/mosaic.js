// Mosaic · 统计页「拼图」：用完成当天的心情色与成就金色回看一段日子，可导出 PNG
import { escapeHtml } from '../shared/util.js';
import { $, $$, EXTRA_MOODS, MOODS, OTHER_MOOD, fmtDate, pad, state, toast } from './core.js';

const GAP = 4;
const RX = 6;
const WEEK_DAYS = ['日', '一', '二', '三', '四', '五', '六'];

// 色板兜底值；实际渲染与导出优先读取 CSS 变量（见 public/css/mosaic.css）
const MOOD_COLORS = {
  happy: '#e7c08b', calm: '#b9cdb9', neutral: '#d9d5cc', sad: '#a9bdd6', angry: '#d99c93', anxious: '#cfc095',
  excited: '#e6a27e', proud: '#b7a6d6', loved: '#e6b1b8', wronged: '#aabfdc', tired: '#b6bcc6', healed: '#a9cdb6',
  other: '#d9d5cc',
};
const MOOD_ORDER = Object.keys(MOOD_COLORS);
const STATIC_FALLBACK = { empty: '#f0ede7', neutral: '#d9d5cc', goal: '#f2b83c', milestone: '#c9a86a', goalInk: '#3b2c07' };

let mosaicBound = false;
let renderUid = 0;
let lastRenderWidth = 0;
let resizeTimer = 0;

function moodName(key) {
  if (key === 'other') return OTHER_MOOD.label;
  const found = MOODS.find((x) => x.id === key) || EXTRA_MOODS.find((x) => x.id === key);
  return found ? found.label : String(key);
}

function moodFallback(key) {
  return MOOD_COLORS[key] || STATIC_FALLBACK.neutral;
}

// 一条情绪记录 → 用于上色/图例的标准心情（「其他」解析成额外表情；未知值归中性）
function resolveMoodRecord(m) {
  if (!m) return null;
  const id = m.mood;
  if (id === 'other') {
    const x = EXTRA_MOODS.find((e) => e.id === m.extra);
    if (x) return { key: x.id, label: x.label };
    return { key: 'other', label: OTHER_MOOD.label };
  }
  const x = MOODS.find((e) => e.id === id) || EXTRA_MOODS.find((e) => e.id === id);
  if (x) return { key: x.id, label: x.label };
  if (id && MOOD_COLORS[id]) return { key: id, label: String(id) };
  return { key: 'neutral', label: moodName('neutral') };
}

// 每天取最后一次情绪打卡（date 是本地日；time 为 HH:MM，旧数据回退 createdAt）
function latestMoodsByDay(moods) {
  const map = new Map();
  (moods || []).forEach((m, idx) => {
    if (!m || typeof m.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(m.date)) return;
    const sortKey = `${m.time || ''}|${m.createdAt || ''}`;
    const prev = map.get(m.date);
    if (!prev || sortKey >= prev.sortKey) map.set(m.date, { mood: m, sortKey, idx });
  });
  return map;
}

// 任意时间戳 → 本地日（YYYY-MM-DD）
function localDayOf(value) {
  if (!value) return null;
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  return fmtDate(d);
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

function startOfWeek(date, weekStart) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const ws = weekStart === 0 ? 0 : 1;
  const diff = (d.getDay() - ws + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function weekStartPref() {
  return state.settings && state.settings.weekStart === 0 ? 0 : 1;
}

// 周期计算：周按 settings.weekStart 对齐；月/年为自然月/自然年
function makePeriod(range, anchor, weekStart) {
  const now = new Date();
  const a = anchor instanceof Date && !Number.isNaN(anchor.getTime()) ? anchor : now;
  const ws = weekStart === 0 ? 0 : 1;
  if (range === 'week') {
    const start = startOfWeek(a, ws);
    const end = addDays(start, 6);
    const label = `${start.getFullYear()}年${start.getMonth() + 1}月${start.getDate()}日 – ${end.getFullYear() !== start.getFullYear() ? end.getFullYear() + '年' : ''}${end.getMonth() + 1}月${end.getDate()}日`;
    const iso = isoWeekOf(start);
    return { range, start, end, label, fileBase: `mosaic-${iso.year}-W${pad(iso.week)}`, periodName: label };
  }
  if (range === 'year') {
    const start = new Date(a.getFullYear(), 0, 1);
    const end = new Date(a.getFullYear(), 11, 31);
    return { range, start, end, label: `${a.getFullYear()}年`, fileBase: `mosaic-${a.getFullYear()}`, periodName: `${a.getFullYear()}年` };
  }
  const start = new Date(a.getFullYear(), a.getMonth(), 1);
  const end = new Date(a.getFullYear(), a.getMonth() + 1, 0);
  return { range: 'month', start, end, label: `${start.getFullYear()}年${start.getMonth() + 1}月`, fileBase: `mosaic-${start.getFullYear()}-${pad(start.getMonth() + 1)}`, periodName: `${start.getFullYear()}年${start.getMonth() + 1}月` };
}

// 周文件名用 ISO 周号（取该周周四所在 ISO 年/周）
function isoWeekOf(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return { year: isoYear, week };
}

function shiftPeriodAnchor(range, anchor, step, weekStart) {
  const p = makePeriod(range, anchor, weekStart);
  if (range === 'week') return addDays(p.start, 7 * step);
  if (range === 'year') return new Date(p.start.getFullYear() + step, 0, 1);
  return new Date(p.start.getFullYear(), p.start.getMonth() + step, 1);
}

// ---------- 数据归格 ----------

function collectDays(period, events, moods) {
  const startDs = fmtDate(period.start);
  const endDs = fmtDate(period.end);
  const map = new Map();
  const ensure = (ds) => {
    let d = map.get(ds);
    if (!d) { d = { ds, normal: 0, goalTitles: [], milestoneTitles: [], mood: null }; map.set(ds, d); }
    return d;
  };
  for (const [ds, entry] of latestMoodsByDay(moods)) {
    if (ds >= startDs && ds <= endDs) ensure(ds).mood = resolveMoodRecord(entry.mood);
  }
  for (const e of events || []) {
    if (!e) continue;
    if (e.achievementKind === 'goal' || e.achievementKind === 'milestone') {
      const ds = localDayOf(e.completedAt) || String(e.start || '').slice(0, 10);
      if (!ds || ds < startDs || ds > endDs) continue;
      const d = ensure(ds);
      (e.achievementKind === 'goal' ? d.goalTitles : d.milestoneTitles).push(String(e.title || ''));
      continue;
    }
    if (!e.completed) continue;
    // 普通事件：按完成时刻的本地日归格（旧数据回退 updatedAt || createdAt）
    const ds = localDayOf(e.completedAt) || localDayOf(e.updatedAt) || localDayOf(e.createdAt);
    if (!ds || ds < startDs || ds > endDs) continue;
    ensure(ds).normal += 1;
  }
  return map;
}

function classifyDay(day) {
  if (!day) return { kind: 'empty' };
  if (day.goalTitles.length) return { kind: 'goal' };
  if (day.milestoneTitles.length) return { kind: 'milestone' };
  if (day.normal > 0) {
    return { kind: 'done', moodKey: day.mood ? day.mood.key : 'neutral', opacity: day.normal >= 4 ? 0.9 : day.normal >= 2 ? 0.7 : 0.5 };
  }
  return { kind: 'empty' };
}

function dayTooltip(ds, day) {
  const dt = new Date(ds + 'T00:00:00');
  const parts = [`${dt.getMonth() + 1}月${dt.getDate()}日`];
  if (!day) return parts.join(' · ');
  // 只有当天真有普通完成、心情色真正被用上时才报心情；只有打卡没有完成的日子在拼图里保持空格
  if (day.normal > 0 && day.mood) parts.push(day.mood.label);
  if (day.normal > 0) parts.push(`完成 ${day.normal} 项`);
  // 成就记录标题自带「里程碑达成 · / 目标达成 · 」前缀，这里拼提示时只取事件名，避免重复
  const bare = (s) => String(s).replace(/^(?:里程碑达成|目标达成)\s*·\s*/, '');
  if (day.milestoneTitles.length) parts.push(`里程碑达成：${day.milestoneTitles.map(bare).join('、')}`);
  if (day.goalTitles.length) parts.push(`目标达成：${day.goalTitles.map(bare).join('、')}`);
  return parts.join(' · ');
}

function buildMeta(daysMap) {
  let normalTotal = 0, milestoneTotal = 0, goalTotal = 0;
  const seenMoods = new Set();
  let hasMilestone = false, hasGoal = false;
  for (const d of daysMap.values()) {
    normalTotal += d.normal;
    milestoneTotal += d.milestoneTitles.length;
    goalTotal += d.goalTitles.length;
    if (d.milestoneTitles.length) hasMilestone = true;
    if (d.goalTitles.length) hasGoal = true;
    // 图例只收录真正以心情色出现在网格里的颜色：
    // 成就日（目标达成/里程碑）整格是金色，即使当天有打卡也不把该心情列进图例
    if (classifyDay(d).kind === 'done' && d.mood) seenMoods.add(d.mood.key);
  }
  const legend = [];
  for (const key of MOOD_ORDER) {
    if (seenMoods.has(key)) legend.push({ kind: 'mood', key, label: moodName(key) });
  }
  if (hasMilestone) legend.push({ kind: 'milestone', label: '里程碑' });
  if (hasGoal) legend.push({ kind: 'goal', label: '目标达成' });
  const summaryText = (normalTotal || milestoneTotal || goalTotal)
    ? `完成 ${normalTotal} 项 · 里程碑 ${milestoneTotal} · 目标达成 ${goalTotal}`
    : '本期还没有记录';
  return { normalTotal, milestoneTotal, goalTotal, legend, summaryText };
}

// ---------- 网格布局（DOM 与导出共用几何，只差尺寸） ----------

function buildGridModel(period, daysMap, width, opts = {}) {
  const big = !!opts.forExport;
  const range = period.range;
  const widthN = Math.max(220, Math.round(width));
  const ws = weekStartPref();
  const tiles = [];
  const captions = [];
  let height = 0;

  const addTile = (ds, x, y, w, h) => {
    const day = daysMap.get(ds) || null;
    const st = classifyDay(day);
    const t = { ds, x, y, w, h, kind: st.kind, moodKey: st.moodKey || null, opacity: st.opacity || 1, tooltip: dayTooltip(ds, day) };
    tiles.push(t);
    return t;
  };

  if (range === 'week') {
    const w = Math.floor((widthN - GAP * 6) / 7);
    const h = Math.max(big ? 100 : 76, Math.round(w * 0.72));
    const fs = big ? 19 : 13;
    for (let i = 0; i < 7; i++) {
      const d = addDays(period.start, i);
      const ds = fmtDate(d);
      const x = i * (w + GAP);
      const t = addTile(ds, x, 0, w, h);
      if (!big && w < 108) {
        // 窄屏：日期分两行叠在格内，避免七列文字互相撞车
        captions.push({ x: x + 10, y: Math.round(fs * 1.5), text: `周${WEEK_DAYS[d.getDay()]}`, size: 12, role: 'head', onGoal: t.kind === 'goal' });
        captions.push({ x: x + 10, y: Math.round(fs * 1.5) + 17, text: `${d.getMonth() + 1}/${d.getDate()}`, size: 12, role: 'date', onGoal: t.kind === 'goal' });
      } else {
        captions.push({ x: x + (big ? 16 : 12), y: Math.round(fs * 1.6), text: `周${WEEK_DAYS[d.getDay()]} · ${d.getMonth() + 1}月${d.getDate()}日`, size: fs, role: 'date', onGoal: t.kind === 'goal' });
      }
    }
    height = h;
  } else if (range === 'year') {
    const gutter = big ? 42 : 28;
    const tile = big
      ? Math.min(36, Math.max(18, Math.floor((widthN - gutter - 11 * GAP) / 12)))
      : Math.max(12, Math.min(26, Math.floor((widthN - gutter - 11 * GAP - 16) / 12)));
    const gridW = gutter + 12 * tile + 11 * GAP;
    const x0 = Math.max(0, Math.round((widthN - gridW) / 2));
    const headH = big ? 36 : 22;
    const headFs = big ? 15 : 10.5;
    for (let m = 0; m < 12; m++) {
      captions.push({ x: x0 + gutter + m * (tile + GAP) + tile / 2, y: headH - (big ? 12 : 8), text: `${m + 1}月`, size: headFs, role: 'head', anchor: 'middle', weight: 600 });
    }
    const gridTop = headH + GAP;
    const axisFs = big ? 14 : 10;
    for (let d = 1; d <= 31; d++) {
      captions.push({ x: x0 + gutter - (big ? 10 : 7), y: Math.round(gridTop + (d - 1) * (tile + GAP) + tile * 0.72), text: String(d), size: axisFs, role: 'axis', anchor: 'end' });
    }
    for (let m = 0; m < 12; m++) {
      const dim = new Date(period.start.getFullYear(), m + 1, 0).getDate();
      for (let d = 1; d <= dim; d++) {
        addTile(fmtDate(new Date(period.start.getFullYear(), m, d)), x0 + gutter + m * (tile + GAP), gridTop + (d - 1) * (tile + GAP), tile, tile);
      }
    }
    height = gridTop + 31 * tile + 30 * GAP;
  } else {
    const w = Math.floor((widthN - GAP * 6) / 7);
    const h = Math.round(w * (big ? 0.62 : 0.6));
    const headH = big ? 34 : 26;
    const headFs = big ? 16 : 11.5;
    for (let i = 0; i < 7; i++) {
      captions.push({ x: Math.round(i * (w + GAP) + w / 2), y: big ? 23 : 17, text: `周${WEEK_DAYS[(ws + i) % 7]}`, size: headFs, role: 'head', anchor: 'middle', weight: 600 });
    }
    const offset = (period.start.getDay() - ws + 7) % 7;
    const dim = period.end.getDate();
    const rows = Math.max(5, Math.ceil((offset + dim) / 7));
    const gridTop = headH + GAP;
    const fs = big ? 17 : 12.5;
    for (let idx = 0; idx < rows * 7; idx++) {
      const dayNum = idx - offset + 1;
      if (dayNum < 1 || dayNum > dim) continue;
      const col = idx % 7;
      const row = Math.floor(idx / 7);
      const x = col * (w + GAP);
      const y = gridTop + row * (h + GAP);
      const ds = fmtDate(new Date(period.start.getFullYear(), period.start.getMonth(), dayNum));
      const t = addTile(ds, x, y, w, h);
      captions.push({ x: x + (big ? 14 : 10), y: y + Math.round(fs * 1.55), text: String(dayNum), size: fs, role: 'date', onGoal: t.kind === 'goal' });
    }
    height = gridTop + rows * h + (rows - 1) * GAP;
  }
  return { width: widthN, height, tiles, captions };
}

// ---------- DOM SVG ----------

function domTileMarkup(t, idx, uid) {
  const common = `x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${RX}"`;
  const tip = `<title>${escapeHtml(t.tooltip)}</title>`;
  const meta = `data-date="${t.ds}" data-kind="${t.kind}"`;
  if (t.kind === 'empty') {
    return `<g ${meta}>${tip}<rect class="mosaic-tile mosaic-tile-empty" ${common} style="fill:var(--mosaic-empty, ${STATIC_FALLBACK.empty})"/></g>`;
  }
  if (t.kind === 'milestone') {
    return `<g ${meta}>${tip}<rect class="mosaic-tile mosaic-tile-milestone" ${common} style="fill:var(--mosaic-milestone, ${STATIC_FALLBACK.milestone})"/></g>`;
  }
  if (t.kind === 'goal') {
    const clipId = `mosaic-clip-${uid}-${idx}`;
    const shineId = `mosaic-shine-${uid}`;
    const sw = Math.round(t.w * 0.65);
    return `<g ${meta} clip-path="url(#${clipId})"><title>${escapeHtml(t.tooltip)}</title>`
      + `<rect class="mosaic-tile mosaic-tile-goal" ${common} style="fill:var(--mosaic-goal, ${STATIC_FALLBACK.goal})"/>`
      + `<rect class="mosaic-shine" x="${t.x}" y="${t.y}" width="${sw}" height="${t.h}" rx="${RX}" fill="url(#${shineId})" style="--tile-w:${t.w}px"/></g>`;
  }
  const key = MOOD_COLORS[t.moodKey] ? t.moodKey : 'neutral';
  return `<g ${meta}>${tip}<rect class="mosaic-tile mosaic-tile-empty" ${common} style="fill:var(--mosaic-empty, ${STATIC_FALLBACK.empty})"/>`
    + `<rect class="mosaic-tile mosaic-tile-done" ${common} style="fill:var(--mosaic-mood-${key}, ${moodFallback(key)});fill-opacity:${t.opacity}"/></g>`;
}

function domCaptionsMarkup(captions) {
  return captions.map((c) => {
    const cls = c.onGoal ? 'mosaic-cap mosaic-cap-goal' : c.role === 'head' ? 'mosaic-cap mosaic-cap-head' : c.role === 'axis' ? 'mosaic-cap mosaic-cap-axis' : 'mosaic-cap mosaic-cap-date';
    return `<text class="${cls}" x="${c.x}" y="${c.y}" font-size="${c.size}"${c.anchor ? ` text-anchor="${c.anchor}"` : ''}${c.weight ? ` font-weight="${c.weight}"` : ''}>${escapeHtml(String(c.text))}</text>`;
  }).join('');
}

function buildDomSvg(model, ariaLabel) {
  const uid = ++renderUid;
  const defs = [];
  const clips = [];
  model.tiles.forEach((t, idx) => {
    if (t.kind !== 'goal') return;
    const clipId = `mosaic-clip-${uid}-${idx}`;
    clips.push(`<clipPath id="${clipId}"><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${RX}"/></clipPath>`);
  });
  defs.push(`<linearGradient id="mosaic-shine-${uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.6"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`);
  if (clips.length) defs.push(clips.join(''));
  const tilesHtml = model.tiles.map((t, idx) => domTileMarkup(t, idx, uid)).join('');
  return `<svg class="mosaic-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${model.width} ${model.height}" width="${model.width}" height="${model.height}" role="img" aria-label="${escapeHtml(ariaLabel)}">`
    + `<defs>${defs.join('')}</defs>`
    + `<rect class="mosaic-bg" x="0" y="0" width="${model.width}" height="${model.height}" rx="10"/>`
    + tilesHtml + domCaptionsMarkup(model.captions)
    + '</svg>';
}

// ---------- 导出 PNG ----------

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function readCssColor(varName, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (!v || v.startsWith('var(')) return fallback;
    return v;
  } catch (_) { return fallback; }
}

function resolvedColors() {
  const colors = {
    bg: readCssColor('--bg', '#f6f7fb'),
    ink: readCssColor('--text', '#2b2f3a'),
    muted: readCssColor('--text-sub', '#8a90a0'),
    empty: readCssColor('--mosaic-empty', STATIC_FALLBACK.empty),
    neutral: readCssColor('--mosaic-neutral', STATIC_FALLBACK.neutral),
    goal: readCssColor('--mosaic-goal', STATIC_FALLBACK.goal),
    milestone: readCssColor('--mosaic-milestone', STATIC_FALLBACK.milestone),
    goalInk: readCssColor('--mosaic-goal-ink', STATIC_FALLBACK.goalInk),
    mood: {},
  };
  for (const key of MOOD_ORDER) colors.mood[key] = readCssColor(`--mosaic-mood-${key}`, MOOD_COLORS[key]);
  return colors;
}

function legendColor(entry, colors) {
  if (entry.kind === 'mood') return colors.mood[entry.key] || colors.neutral;
  if (entry.kind === 'goal') return colors.goal;
  return colors.milestone;
}

function exportTileSvg(t, colors, glossId) {
  const common = `x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="${RX}"`;
  if (t.kind === 'empty') return `<rect ${common} fill="${xmlEscape(colors.empty)}"/>`;
  if (t.kind === 'milestone') return `<rect ${common} fill="${xmlEscape(colors.milestone)}"/>`;
  if (t.kind === 'goal') {
    return `<rect ${common} fill="${xmlEscape(colors.goal)}"/><rect ${common} fill="url(#${glossId})"/>`;
  }
  const key = MOOD_COLORS[t.moodKey] ? t.moodKey : 'neutral';
  const color = colors.mood[key] || colors.neutral;
  return `<rect ${common} fill="${xmlEscape(colors.empty)}"/><rect ${common} fill="${xmlEscape(color)}" fill-opacity="${t.opacity}"/>`;
}

function exportCaptionsSvg(captions, colors, attrs = '') {
  return captions.map((c) => {
    const fill = c.onGoal ? colors.goalInk : (c.role === 'head' || c.role === 'axis') ? colors.muted : colors.ink;
    return `<text${attrs} x="${c.x}" y="${c.y}" font-size="${c.size}"${c.anchor ? ` text-anchor="${c.anchor}"` : ''}${c.weight ? ` font-weight="${c.weight}"` : ''} fill="${xmlEscape(fill)}">${xmlEscape(String(c.text))}</text>`;
  }).join('');
}

function buildExportSvg(period, meta, daysMap, colors, fontFamily) {
  const W = 1200;
  const PAD = 56;
  const GRID_TOP = 132;
  const model = buildGridModel(period, daysMap, W - PAD * 2, { forExport: true });
  const fontAttr = xmlEscape(fontFamily);

  // 图例排版（按文字实际宽度换行）
  let mctx = null;
  try { mctx = document.createElement('canvas').getContext('2d'); } catch (_) { mctx = null; }
  const legendFs = 21;
  const legendGapX = 28;
  const chip = 18;
  const chipTextGap = 9;
  const rowH = 36;
  const measure = (text, weight) => {
    if (mctx) { mctx.font = `${weight} ${legendFs}px ${fontFamily}`; return mctx.measureText(text).width; }
    return String(text).length * legendFs;
  };
  const legendTop = GRID_TOP + model.height + 48;
  const legendItems = [];
  if (meta.legend.length) {
    let x = PAD, row = 0;
    for (const entry of meta.legend) {
      const tw = measure(entry.label, 500);
      const itemW = chip + chipTextGap + tw;
      if (x > PAD && x + itemW > W - PAD) { x = PAD; row += 1; }
      legendItems.push({ entry, x, y: legendTop + row * rowH, tw });
      x += itemW + legendGapX;
    }
  }
  const legendRows = legendItems.length ? (Math.max(...legendItems.map((it) => it.y)) - legendTop) / rowH + 1 : 0;
  const legendBottom = legendItems.length ? legendTop + legendRows * rowH : GRID_TOP + model.height;
  const summaryBaseline = legendItems.length ? legendBottom + 22 : GRID_TOP + model.height + 66;
  const H = Math.ceil(summaryBaseline + 46);

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${fontAttr}">`);
  parts.push(`<defs><linearGradient id="mosaic-export-gloss" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.38"/><stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/></linearGradient></defs>`);
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${xmlEscape(colors.bg)}"/>`);
  parts.push(`<text x="${PAD}" y="86" font-size="40" font-weight="700" fill="${xmlEscape(colors.ink)}">拼图</text>`);
  parts.push(`<text x="${W - PAD}" y="86" font-size="24" text-anchor="end" fill="${xmlEscape(colors.muted)}">${xmlEscape(period.periodName)}</text>`);
  parts.push(`<g transform="translate(${PAD}, ${GRID_TOP})">`);
  parts.push(model.tiles.map((t) => exportTileSvg(t, colors, 'mosaic-export-gloss')).join(''));
  parts.push(exportCaptionsSvg(model.captions, colors));
  parts.push('</g>');
  if (legendItems.length) {
    for (const it of legendItems) {
      const color = legendColor(it.entry, colors);
      parts.push(`<rect x="${it.x}" y="${it.y + 2}" width="${chip}" height="${chip}" rx="4" fill="${xmlEscape(color)}"/>`);
      parts.push(`<text x="${it.x + chip + chipTextGap}" y="${it.y + 18}" font-size="${legendFs}" font-weight="500" fill="${xmlEscape(colors.ink)}">${xmlEscape(it.entry.label)}</text>`);
    }
  }
  parts.push(`<text x="${PAD}" y="${summaryBaseline}" font-size="22" font-weight="500" fill="${xmlEscape(colors.muted)}">${xmlEscape(meta.summaryText)}</text>`);
  parts.push('</svg>');
  return { svg: parts.join(''), width: W, height: H };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = url;
  });
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => { if (blob) resolve(blob); else reject(new Error('toBlob failed')); }, type);
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function exportMosaicPng() {
  const btn = $('#mosaic-export');
  if (!btn || btn.disabled) return;
  const oldLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = '导出中…';
  try {
    const weekStart = weekStartPref();
    const period = makePeriod(state.mosaicRange, state.mosaicAnchor, weekStart);
    const daysMap = collectDays(period, state.events, state.moods);
    const meta = buildMeta(daysMap);
    const colors = resolvedColors();
    const fontFamily = (getComputedStyle(document.body).fontFamily || '"Segoe UI", "Microsoft YaHei", sans-serif').replace(/["\\]/g, (m) => (m === '"' ? "'" : m));
    const built = buildExportSvg(period, meta, daysMap, colors, fontFamily);
    const svgBlob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await loadImage(url);
      const scale = Math.max(3, 3200 / built.width); // 3 倍像素，且输出宽度至少 3200px
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(built.width * scale);
      canvas.height = Math.round(built.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const png = await canvasToBlob(canvas, 'image/png');
      downloadBlob(png, `${period.fileBase}.png`);
      toast('已导出 PNG');
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (_) {
    toast('导出失败，请重试');
  } finally {
    btn.disabled = false;
    btn.textContent = oldLabel;
  }
}

// ---------- 渲染与交互 ----------

function renderMosaic() {
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  const range = ['week', 'month', 'year'].includes(state.mosaicRange) ? state.mosaicRange : 'month';
  const weekStart = weekStartPref();
  const period = makePeriod(range, state.mosaicAnchor, weekStart);
  state.mosaicAnchor = new Date(period.start);
  const width = Math.max(240, Math.floor(canvas.clientWidth) || 960);
  lastRenderWidth = width;
  const daysMap = collectDays(period, state.events, state.moods);
  const meta = buildMeta(daysMap);
  const model = buildGridModel(period, daysMap, width, { forExport: false });
  const counts = (meta.normalTotal || meta.milestoneTotal || meta.goalTotal)
    ? `完成 ${meta.normalTotal} 项，里程碑达成 ${meta.milestoneTotal} 项，目标达成 ${meta.goalTotal} 项`
    : '本期还没有记录';
  canvas.innerHTML = buildDomSvg(model, `${period.periodName}拼图：${counts}`);

  $$('[data-mosaic-range]').forEach((b) => {
    const active = b.dataset.mosaicRange === range;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const periodEl = $('#mosaic-period');
  if (periodEl) periodEl.textContent = period.label;
  const next = $('#mosaic-next');
  if (next) {
    const current = makePeriod(range, new Date(), weekStart);
    next.disabled = !(fmtDate(period.start) < fmtDate(current.start));
  }
  const legendEl = $('#mosaic-legend');
  if (legendEl) {
    legendEl.innerHTML = meta.legend.map((entry) => {
      const color = entry.kind === 'mood' ? `var(--mosaic-mood-${entry.key}, ${moodFallback(entry.key)})` : entry.kind === 'goal' ? 'var(--mosaic-goal, #f2b83c)' : 'var(--mosaic-milestone, #c9a86a)';
      return `<span class="mosaic-legend-item"><i class="mosaic-legend-chip" style="background:${color}" aria-hidden="true"></i>${escapeHtml(entry.label)}</span>`;
    }).join('');
  }
  const summaryEl = $('#mosaic-summary');
  if (summaryEl) summaryEl.textContent = meta.summaryText;
  const exp = $('#mosaic-export');
  if (exp) exp.disabled = false;
}

function setMosaicRange(range) {
  if (!['week', 'month', 'year'].includes(range)) return;
  state.mosaicRange = range;
  state.mosaicAnchor = new Date(); // 切换周期回到当前周期
  renderMosaic();
}

function shiftMosaic(step) {
  const range = state.mosaicRange;
  const weekStart = weekStartPref();
  const current = makePeriod(range, new Date(), weekStart);
  const shown = makePeriod(range, state.mosaicAnchor, weekStart);
  if (step > 0 && !(fmtDate(shown.start) < fmtDate(current.start))) return; // 不允许翻进未来所在周期
  state.mosaicAnchor = shiftPeriodAnchor(range, shown.start, step, weekStart);
  renderMosaic();
}

function initMosaic() {
  if (mosaicBound) return;
  mosaicBound = true;
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  $$('[data-mosaic-range]').forEach((b) => b.addEventListener('click', () => setMosaicRange(b.dataset.mosaicRange)));
  const prev = $('#mosaic-prev');
  const next = $('#mosaic-next');
  const exp = $('#mosaic-export');
  if (prev) prev.addEventListener('click', () => shiftMosaic(-1));
  if (next) next.addEventListener('click', () => shiftMosaic(1));
  if (exp) exp.addEventListener('click', exportMosaicPng);

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (state.currentView !== 'stats') return;
      const w = Math.floor(canvas.clientWidth);
      if (!w || w === lastRenderWidth) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.currentView !== 'stats') return;
        if (Math.floor(canvas.clientWidth) !== lastRenderWidth) renderMosaic();
      }, 100);
    });
    ro.observe(canvas);
  }
  window.addEventListener('resize', () => {
    if (state.currentView !== 'stats') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.currentView !== 'stats') return;
      if (Math.floor(canvas.clientWidth) !== lastRenderWidth) renderMosaic();
    }, 120);
  });
}

export { initMosaic, renderMosaic, exportMosaicPng };

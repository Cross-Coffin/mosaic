// Mosaic · MOSAIC 时间砖带（薄控制层：视图/海报切换、点击看只读详情、键盘与触屏提示、导出 PNG、入口彩蛋；规则在 puzzle.js）
import { escapeHtml } from '../shared/util.js';
import { $, $$, occurrenceMasterId, saveUiPref, state, toast } from './core.js';
import { openMosaicDetail } from './mosaic-detail.js';
import { openMoodDetail } from './mood.js';
import { brickTooltipLines, buildMosaicModel, computeExportCanvas, puzzleSvgMarkup } from './puzzle.js';

let mosaicBound = false;
let mosaicEntryBound = false;
let lastRenderWidth = 0;
let resizeTimer = 0;
let tipEl = null;
let blockMap = new Map();
let navigateFn = null;

const BURST_COLORS = ['#6c5ce7', '#ff6b6b', '#ffa94d', '#2ecc71', '#4d96ff', '#e8c77a', '#f2b83c', '#ffa94d'];

function currentRange() {
  return ['week', 'month', 'year'].includes(state.mosaicRange) ? state.mosaicRange : 'week';
}

function currentModel(forExport = false) {
  return buildMosaicModel({
    range: currentRange(),
    now: new Date(),
    width: forExport ? 1104 : Math.max(240, Math.floor($('#mosaic-canvas')?.clientWidth || 0) || 960),
    events: state.events,
    moods: state.moods,
    goals: state.goals,
    forExport,
    mode: state.mosaicMode,
    poster: state.mosaicPoster,
    weekStart: state.settings && state.settings.weekStart === 0 ? 0 : 1,
  });
}

function ensureTip() {
  if (tipEl && tipEl.isConnected) return tipEl;
  tipEl = document.createElement('div');
  tipEl.id = 'mosaic-tip';
  tipEl.className = 'mosaic-tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.hidden = true;
  document.body.appendChild(tipEl);
  return tipEl;
}

function hideTip() {
  if (tipEl) tipEl.hidden = true;
}

function showTipForElement(id, el) {
  if (!el || !el.getBoundingClientRect) return;
  const r = el.getBoundingClientRect();
  showTipFor(id, r.left + r.width / 2, r.top);
}

function showTipFor(id, clientX, clientY) {
  const b = blockMap.get(String(id));
  if (!b) { hideTip(); return; }
  const tip = ensureTip();
  const lines = brickTooltipLines(b);
  tip.innerHTML = `<div class="mosaic-tip-title">${escapeHtml(lines[0])}</div>`
    + lines.slice(1).map((line) => `<div class="mosaic-tip-meta">${escapeHtml(line)}</div>`).join('');
  tip.hidden = false;
  positionTip(clientX, clientY);
}

function positionTip(clientX, clientY) {
  if (!tipEl || tipEl.hidden) return;
  const pad = 12;
  const r = tipEl.getBoundingClientRect();
  let left = clientX + 14;
  let top = clientY - r.height - 12;
  if (left + r.width + pad > window.innerWidth) left = clientX - r.width - 14;
  if (left < pad) left = pad;
  if (top < pad) top = clientY + 16;
  if (top + r.height + pad > window.innerHeight) top = Math.max(pad, window.innerHeight - r.height - pad);
  tipEl.style.left = `${Math.round(left)}px`;
  tipEl.style.top = `${Math.round(top)}px`;
}

function bindTooltip(canvas) {
  let lastPointerType = 'mouse';
  let touchTipId = null;
  let touchFirstTap = false;

  canvas.addEventListener('pointerdown', (e) => {
    lastPointerType = e.pointerType || 'mouse';
    if (lastPointerType !== 'touch') return;
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target) { touchTipId = null; hideTip(); return; }
    const id = target.dataset.mosaicBlock;
    touchFirstTap = touchTipId !== id;
    touchTipId = id;
    showTipForElement(id, target);
  });
  canvas.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target || !canvas.contains(target)) { hideTip(); return; }
    showTipFor(target.dataset.mosaicBlock, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target) { hideTip(); return; }
    if (tipEl && tipEl.hidden) showTipFor(target.dataset.mosaicBlock, e.clientX, e.clientY);
    else positionTip(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', hideTip);
  canvas.addEventListener('focusin', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (target && canvas.contains(target)) showTipForElement(target.dataset.mosaicBlock, target);
  });
  canvas.addEventListener('focusout', hideTip);
  canvas.addEventListener('keydown', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if ((e.key === 'Enter' || e.key === ' ') && target) {
      e.preventDefault();
      openSource(target.dataset.mosaicBlock);
      return;
    }
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const all = Array.from(canvas.querySelectorAll('[data-mosaic-block]'));
    if (!all.length) return;
    e.preventDefault();
    const idx = all.indexOf(target);
    let next = idx;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = all.length - 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = idx < 0 ? 0 : Math.min(all.length - 1, idx + 1);
    else next = idx < 0 ? all.length - 1 : Math.max(0, idx - 1);
    all[next].focus();
  });
  canvas.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target) { touchTipId = null; hideTip(); return; }
    const id = target.dataset.mosaicBlock;
    if (lastPointerType === 'touch') {
      lastPointerType = 'mouse';
      if (touchFirstTap) return; // 触屏第一次轻触先看 tooltip，再轻触同一块才跳回来源
      touchTipId = null;
      openSource(id);
      return;
    }
    openSource(id);
  });
  window.addEventListener('scroll', hideTip, true);
}

// 砖块查看只读详情：不切换视图、不打开编辑弹窗，退出后仍在 MOSAIC
function openSource(id) {
  const b = blockMap.get(String(id));
  if (!b) return;
  hideTip();
  if (b.source === 'mood') {
    openMoodDetail(b.sourceId, { readOnly: true });
    return;
  }
  if (b.kind === 'milestone' || b.kind === 'goal') {
    const parts = String(b.achievementRef || '').split(':');
    const gid = parts[1];
    const goal = gid && state.goals.find((g) => g.id === gid);
    if (!goal) { toast('来源已不存在'); return; }
    if (b.kind === 'milestone' && parts[0] === 'ms' && parts[2]) {
      const ms = goal.milestones.find((m) => m.id === parts[2]);
      if (!ms) { toast('来源已不存在'); return; }
      openMosaicDetail('milestone', { goal, milestone: ms });
    } else {
      openMosaicDetail('goal', { goal });
    }
    return;
  }
  const ev = state.events.find((e) => e.id === b.sourceId)
    || state.series.find((s) => s.id === b.sourceId || s.id === occurrenceMasterId(b.sourceId));
  if (!ev) { toast('来源已不存在'); return; }
  openMosaicDetail('event', { event: ev, date: b.ds });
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
    const model = currentModel(true);
    const svg = puzzleSvgMarkup(model, { forExport: true });
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
    const img = await loadImage(url);
    const size = computeExportCanvas(model.width, model.height);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = model.poster === 'annual' ? '#fbf8f2' : '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, size.width, size.height);
    const png = await canvasToBlob(canvas, 'image/png');
    downloadBlob(png, `${model.fileBase}.png`);
    toast(size.capped ? '已按尺寸上限导出 PNG' : '已导出 PNG');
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

function renderLegend(groups) {
  const el = $('#mosaic-legend');
  if (!el) return;
  el.innerHTML = groups.map((g) => `<div class="mosaic-legend-group">`
    + `<span class="mosaic-legend-key">${escapeHtml(g.label)}</span>`
    + g.items.map((it) => `<span class="mosaic-legend-item"><i class="mosaic-legend-chip" style="background:${it.color}" aria-hidden="true"></i>${escapeHtml(it.label)}</span>`).join('')
    + '</div>').join('');
}

function renderMosaic() {
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  hideTip();
  const range = currentRange();
  const model = currentModel(false);
  blockMap = new Map(model.blocks.map((b) => [String(b.id), b]));
  canvas.innerHTML = model.empty
    ? '<div class="mosaic-empty"><span class="mosaic-empty-mark" aria-hidden="true"><i></i><i></i><i></i></span><span>这一段时间还没有色块</span></div>'
    : puzzleSvgMarkup(model);
  lastRenderWidth = Math.floor(canvas.clientWidth) || model.width;

  $$('[data-mosaic-range]').forEach((b) => {
    const active = b.dataset.mosaicRange === range;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  $$('[data-mosaic-mode]').forEach((b) => {
    const active = b.dataset.mosaicMode === state.mosaicMode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  $$('[data-mosaic-poster]').forEach((b) => {
    const active = b.dataset.mosaicPoster === state.mosaicPoster;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const periodEl = $('#mosaic-period');
  if (periodEl) periodEl.textContent = model.label;
  renderLegend(model.legendGroups);
  const summaryEl = $('#mosaic-summary');
  if (summaryEl) summaryEl.textContent = model.summaryText;
  const exp = $('#mosaic-export');
  if (exp) exp.disabled = false;
}

function renderMosaicPage() {
  const view = $('#view-mosaic');
  if (view) view.classList.add('mosaic-enter');
  renderMosaic();
}

function setMosaicRange(range) {
  if (!['week', 'month', 'year'].includes(range)) return;
  state.mosaicRange = range;
  renderMosaic();
}

function setMosaicMode(mode) {
  if (mode !== 'art' && mode !== 'aligned') return;
  state.mosaicMode = mode;
  saveUiPref({ mosaicMode: mode });
  renderMosaic();
}

function setMosaicPoster(poster) {
  if (poster !== 'classic' && poster !== 'annual') return;
  state.mosaicPoster = poster;
  saveUiPref({ mosaicPoster: poster });
  renderMosaic();
}

function replayMosaicTiles() {
  const view = $('#view-mosaic');
  if (!view) return;
  view.classList.remove('mosaic-enter');
  void view.offsetWidth;
  view.classList.add('mosaic-enter');
}

// 彩蛋：从鼠标点击处（或键盘触发时的按钮中心）迸出一小把与界面同色的方砖，再落进 MOSAIC
function burstPoint(point) {
  if (!point) return null;
  const x = Number.isFinite(point.x) ? point.x : point.clientX;
  const y = Number.isFinite(point.y) ? point.y : point.clientY;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x === 0 && y === 0 && !point.detail) return null; // 键盘触发的 click 坐标为 (0, 0)
  return { x, y };
}

export function playMosaicBurst(trigger, point) {
  if (typeof document === 'undefined' || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // 限制同时存在的特效层，连点不堆积 DOM
  const active = document.querySelectorAll('.mosaic-burst');
  if (active.length >= 6) active[0].remove();
  const at = burstPoint(point);
  const rect = !at && trigger && trigger.getBoundingClientRect
    ? trigger.getBoundingClientRect()
    : { left: window.innerWidth - 64, top: 28, width: 44, height: 30 };
  const layer = document.createElement('div');
  layer.className = 'mosaic-burst';
  layer.setAttribute('aria-hidden', 'true');
  const cx = at ? at.x : rect.left + rect.width / 2;
  const cy = at ? at.y : rect.top + rect.height / 2;
  const count = 28;
  for (let i = 0; i < count; i++) {
    const tile = document.createElement('i');
    const size = 5 + Math.random() * 8;
    tile.style.background = BURST_COLORS[i % BURST_COLORS.length];
    tile.style.width = `${size}px`;
    tile.style.height = `${size}px`;
    tile.style.left = `${cx}px`;
    tile.style.top = `${cy}px`;
    layer.appendChild(tile);
    if (typeof tile.animate !== 'function') continue;
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const dist = 56 + Math.random() * 190;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist + 18;
    const rot = (Math.random() - 0.5) * 320;
    tile.animate([
      { transform: 'translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(.35)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${dx * 0.72}px, ${dy * 0.72}px) rotate(${rot * 0.7}deg) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy + 26}px) rotate(${rot}deg) scale(.45)`, opacity: 0 },
    ], {
      duration: 520 + Math.random() * 260,
      delay: Math.random() * 80,
      easing: 'cubic-bezier(.16,.84,.3,1)',
      fill: 'both',
    });
  }
  const ring = document.createElement('span');
  ring.className = 'mosaic-burst-ring';
  ring.style.left = `${cx}px`;
  ring.style.top = `${cy}px`;
  layer.appendChild(ring);
  if (typeof ring.animate === 'function') {
    ring.animate([
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0.55 },
      { transform: 'translate(-50%, -50%) scale(2.4)', opacity: 0 },
    ], { duration: 560, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 980);
}

// 入口绑定：右上角五色砖（彩砖特效）+ 左上角 MOSAIC 字标（无特效）；不新增导航项、不改 hash
export function initMosaicEntry(navigate) {
  if (mosaicEntryBound) return;
  mosaicEntryBound = true;
  navigateFn = navigate;
  const enter = (trigger, e) => {
    playMosaicBurst(trigger, e);
    if (state.currentView === 'mosaic') { replayMosaicTiles(); return; }
    state.mosaicReturnView = state.currentView || 'stats';
    navigate('mosaic');
  };
  $$('.view-head .view-swatches-btn').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      enter(el, e);
    });
  });
  const brand = $('.brand');
  if (brand) brand.addEventListener('click', (e) => {
    e.preventDefault();
    if (state.currentView === 'mosaic') { replayMosaicTiles(); return; }
    state.mosaicReturnView = state.currentView || 'stats';
    navigate('mosaic');
  });
  const back = $('#mosaic-back');
  if (back) back.addEventListener('click', () => navigate(state.mosaicReturnView || 'stats'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.currentView === 'mosaic'
        && !document.querySelector('.modal-backdrop:not([hidden]), #mood-detail:not([hidden])')) {
      navigate(state.mosaicReturnView || 'stats');
    }
  });
}

function initMosaic() {
  if (mosaicBound) return;
  mosaicBound = true;
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  $$('[data-mosaic-range]').forEach((b) => b.addEventListener('click', () => setMosaicRange(b.dataset.mosaicRange)));
  $$('[data-mosaic-mode]').forEach((b) => b.addEventListener('click', () => setMosaicMode(b.dataset.mosaicMode)));
  $$('[data-mosaic-poster]').forEach((b) => b.addEventListener('click', () => setMosaicPoster(b.dataset.mosaicPoster)));
  const exp = $('#mosaic-export');
  if (exp) exp.addEventListener('click', exportMosaicPng);
  bindTooltip(canvas);

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (state.currentView !== 'mosaic') return;
      const w = Math.floor(canvas.clientWidth);
      if (!w || w === lastRenderWidth) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.currentView !== 'mosaic') return;
        if (Math.floor(canvas.clientWidth) !== lastRenderWidth) renderMosaic();
      }, 100);
    });
    ro.observe(canvas);
  }
  window.addEventListener('resize', () => {
    if (state.currentView !== 'mosaic') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.currentView !== 'mosaic') return;
      if (Math.floor(canvas.clientWidth) !== lastRenderWidth) renderMosaic();
    }, 120);
  });
}

export { initMosaic, renderMosaic, renderMosaicPage, exportMosaicPng };

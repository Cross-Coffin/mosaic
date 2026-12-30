// Mosaic · 统计页 MOSAIC 纯色块拼图（薄控制层：DOM 渲染、周/月/年切换、悬停 tooltip、导出 PNG；规则在 puzzle.js）
import { escapeHtml } from '../shared/util.js';
import { $, $$, state, toast } from './core.js';
import { buildPuzzleModel, puzzleSvgMarkup } from './puzzle.js';

let mosaicBound = false;
let lastRenderWidth = 0;
let resizeTimer = 0;
let tipEl = null;
let blockMap = new Map();

function currentRange() {
  return ['week', 'month', 'year'].includes(state.mosaicRange) ? state.mosaicRange : 'week';
}

function currentModel(forExport = false) {
  return buildPuzzleModel({
    range: currentRange(),
    now: new Date(),
    width: forExport ? 1104 : Math.max(240, Math.floor($('#mosaic-canvas')?.clientWidth || 0) || 960),
    events: state.events,
    moods: state.moods,
    goals: state.goals,
    forExport,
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

function showTipFor(id, clientX, clientY) {
  const b = blockMap.get(String(id));
  if (!b) { hideTip(); return; }
  const tip = ensureTip();
  const lines = [b.title, `完成时间 ${b.completedLabel}`];
  if (b.goalTitle) lines.push(`所属目标 ${b.goalTitle}`);
  tip.innerHTML = `<div class="mosaic-tip-title">${escapeHtml(lines[0])}</div>`
    + `<div class="mosaic-tip-meta">${escapeHtml(lines[1])}</div>`
    + (lines[2] ? `<div class="mosaic-tip-meta">${escapeHtml(lines[2])}</div>` : '');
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
  canvas.addEventListener('pointerover', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target || !canvas.contains(target)) { hideTip(); return; }
    showTipFor(target.dataset.mosaicBlock, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-mosaic-block]') : null;
    if (!target) { hideTip(); return; }
    if (tipEl && tipEl.hidden) showTipFor(target.dataset.mosaicBlock, e.clientX, e.clientY);
    else positionTip(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', hideTip);
  window.addEventListener('scroll', hideTip, true);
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
      const scale = Math.max(3, 3200 / model.width); // 输出宽度至少 3200px
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(model.width * scale);
      canvas.height = Math.round(model.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const png = await canvasToBlob(canvas, 'image/png');
      downloadBlob(png, `${model.fileBase}.png`);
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

function renderMosaic() {
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  hideTip();
  const range = currentRange();
  const model = currentModel(false);
  blockMap = new Map(model.blocks.map((b) => [String(b.id), b]));
  canvas.innerHTML = puzzleSvgMarkup(model);
  lastRenderWidth = Math.floor(canvas.clientWidth) || model.width;

  $$('[data-mosaic-range]').forEach((b) => {
    const active = b.dataset.mosaicRange === range;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const periodEl = $('#mosaic-period');
  if (periodEl) periodEl.textContent = model.label;
  const legendEl = $('#mosaic-legend');
  if (legendEl) {
    legendEl.innerHTML = model.legend.map((item) =>
      `<span class="mosaic-legend-item"><i class="mosaic-legend-chip" style="background:${item.color}" aria-hidden="true"></i>${escapeHtml(item.label)}</span>`).join('');
  }
  const summaryEl = $('#mosaic-summary');
  if (summaryEl) summaryEl.textContent = model.summaryText;
  const exp = $('#mosaic-export');
  if (exp) exp.disabled = false;
}

function setMosaicRange(range) {
  if (!['week', 'month', 'year'].includes(range)) return;
  state.mosaicRange = range;
  renderMosaic();
}

function initMosaic() {
  if (mosaicBound) return;
  mosaicBound = true;
  const canvas = $('#mosaic-canvas');
  if (!canvas) return;
  $$('[data-mosaic-range]').forEach((b) => b.addEventListener('click', () => setMosaicRange(b.dataset.mosaicRange)));
  const exp = $('#mosaic-export');
  if (exp) exp.addEventListener('click', exportMosaicPng);
  bindTooltip(canvas);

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

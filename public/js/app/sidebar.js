// Mosaic · 侧边栏宽度调节手柄
import { $, state, saveUiPref } from './core.js';

const SIDEBAR_WIDTH_KEY = 'mosaic.sidebarWidth';

const SIDEBAR_MIN = 216;

const SIDEBAR_MAX = 360;

const SIDEBAR_DEFAULT = 240;

function clampSidebarWidth(width) {
  return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(width)));
}

function applySidebarWidth(width, persist) {
  const next = clampSidebarWidth(width);
  document.documentElement.style.setProperty('--sidebar-width', next + 'px');
  const resizer = $('#sidebar-resizer');
  if (resizer) {
    resizer.setAttribute('aria-valuemin', String(SIDEBAR_MIN));
    resizer.setAttribute('aria-valuemax', String(SIDEBAR_MAX));
    resizer.setAttribute('aria-valuenow', String(next));
    resizer.setAttribute('aria-valuetext', `侧边栏宽度 ${next} 像素`);
  }
  const tip = $('#sidebar-resize-tip');
  if (tip) tip.textContent = next + ' px';
  if (persist) {
    try { localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next)); } catch (_) {}
    saveUiPref({ sidebarWidth: next });
  }
  return next;
}

function applySavedSidebarWidth() {
  const saved = Number(state.settings && state.settings.ui && state.settings.ui.sidebarWidth);
  if (Number.isFinite(saved) && saved > 0) applySidebarWidth(saved, false);
}

function initSidebarResize() {
  const resizer = $('#sidebar-resizer');
  if (!resizer) return;

  let saved = Number(state.settings && state.settings.ui && state.settings.ui.sidebarWidth);
  if (!Number.isFinite(saved) || saved <= 0) {
    try { saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY)); } catch (_) {}
  }
  applySidebarWidth(Number.isFinite(saved) && saved > 0 ? saved : SIDEBAR_DEFAULT, false);

  let drag = null;
  let lastDown = { time: 0, x: 0, y: 0 };
  const stopDrag = (persist) => {
    if (!drag) return;
    const { pointerId } = drag;
    const width = Math.round($('#sidebar').getBoundingClientRect().width);
    drag = null;
    resizer.classList.remove('dragging');
    document.body.classList.remove('resizing-sidebar');
    if (resizer.hasPointerCapture(pointerId)) resizer.releasePointerCapture(pointerId);
    if (persist) applySidebarWidth(width, true);
  };

  resizer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    // 自己识别双击：部分环境下窗口级输入不会派发原生 dblclick，这里保证双击恢复默认始终可用
    const now = performance.now();
    const isDoubleClick = now - lastDown.time < 350
      && Math.abs(e.clientX - lastDown.x) < 6 && Math.abs(e.clientY - lastDown.y) < 6;
    lastDown = { time: now, x: e.clientX, y: e.clientY };
    if (isDoubleClick) {
      lastDown.time = 0;
      applySidebarWidth(SIDEBAR_DEFAULT, true);
      return;
    }
    drag = { pointerId: e.pointerId, startX: e.clientX, startWidth: $('#sidebar').getBoundingClientRect().width };
    try { resizer.setPointerCapture(e.pointerId); } catch (_) {}
    resizer.focus({ preventScroll: true });
    resizer.classList.add('dragging');
    document.body.classList.add('resizing-sidebar');
  });
  // 监听 window 而不是只监听手柄：即使指针捕获不可用，指针移出手柄后仍能继续拖动
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    applySidebarWidth(drag.startWidth + (e.clientX - drag.startX), false);
  });
  window.addEventListener('pointerup', (e) => {
    if (drag && e.pointerId === drag.pointerId) stopDrag(true);
  });
  window.addEventListener('pointercancel', (e) => {
    if (drag && e.pointerId === drag.pointerId) stopDrag(true);
  });
  resizer.addEventListener('lostpointercapture', () => stopDrag(true));

  // 双击恢复默认宽度
  resizer.addEventListener('dblclick', () => applySidebarWidth(SIDEBAR_DEFAULT, true));

  // 键盘：←/→ 微调（Shift 加速），Home/End 到边界，Enter 恢复默认
  resizer.addEventListener('keydown', (e) => {
    const current = clampSidebarWidth($('#sidebar').getBoundingClientRect().width);
    const step = e.shiftKey ? 24 : 8;
    let next = null;
    if (e.key === 'ArrowLeft') next = current - step;
    else if (e.key === 'ArrowRight') next = current + step;
    else if (e.key === 'Home') next = SIDEBAR_MIN;
    else if (e.key === 'End') next = SIDEBAR_MAX;
    else if (e.key === 'Enter') next = SIDEBAR_DEFAULT;
    if (next === null) return;
    e.preventDefault();
    applySidebarWidth(next, true);
  });
}

export { SIDEBAR_WIDTH_KEY, SIDEBAR_MIN, SIDEBAR_MAX, SIDEBAR_DEFAULT, clampSidebarWidth, applySidebarWidth, applySavedSidebarWidth, initSidebarResize };

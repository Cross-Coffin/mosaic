// Mosaic · 回收站浮层：软删除的日程 / 目标 / 情绪可恢复或彻底删除
import { $, api, state, toast, fmtStamp } from './core.js';
import { escapeHtml } from '../shared/util.js';
import { refresh } from './bind.js';

const TRASH_TYPE_LABEL = { event: '日程', goal: '目标', mood: '情绪' };
let trashReturnFocus = null;
let emptyArmed = false;
let emptyTimer = null;

function daysLeft(expiresAt) {
  if (!expiresAt) return null;
  const t = new Date(expiresAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - Date.now()) / 86400000));
}

function resetEmptyButton() {
  emptyArmed = false;
  clearTimeout(emptyTimer);
  const btn = $('#trash-empty-all');
  if (btn) { btn.textContent = '清空回收站'; btn.classList.remove('is-armed'); }
}

function renderTrash() {
  const box = $('#trash-list');
  if (!box) return;
  const items = state.trashItems || [];
  const hint = $('#trash-hint');
  if (hint) hint.textContent = items.length
    ? `共 ${items.length} 条 · 删除后保留 30 天，过期自动清除`
    : '删除的日程、目标和情绪会在这里保留 30 天，可随时恢复。';
  if (!items.length) {
    box.innerHTML = '<div class="trash-empty">回收站是空的</div>';
    return;
  }
  box.innerHTML = items.map((it) => {
    const left = daysLeft(it.expiresAt);
    return `
    <div class="trash-item">
      <span class="trash-type trash-type-${escapeHtml(it.type)}">${TRASH_TYPE_LABEL[it.type] || escapeHtml(it.type)}</span>
      <div class="trash-main">
        <div class="trash-label">${escapeHtml(it.label || '未命名')}</div>
        <div class="trash-meta">删除于 ${fmtStamp(it.deletedAt)} · ${left === null ? '不过期' : (left > 0 ? `还剩 ${left} 天` : '即将清除')}</div>
      </div>
      <div class="trash-actions">
        <button type="button" class="btn ghost trash-btn" data-trash-restore="${escapeHtml(it.id)}">恢复</button>
        <button type="button" class="btn ghost trash-btn trash-btn-danger" data-trash-purge="${escapeHtml(it.id)}">彻底删除</button>
      </div>
    </div>`;
  }).join('');
}

async function loadTrash() {
  const data = await api('GET', '/trash');
  state.trashItems = Array.isArray(data.items) ? data.items : [];
  renderTrash();
}

async function openTrashModal() {
  const modal = $('#trash-modal');
  if (!modal) return;
  trashReturnFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  resetEmptyButton();
  state.trashItems = [];
  renderTrash();
  modal.hidden = false;
  $('#trash-close')?.focus({ preventScroll: true });
  try {
    await loadTrash();
  } catch (e) {
    toast(e.message || '无法读取回收站');
  }
}

function closeTrashModal(restoreFocus = true) {
  const modal = $('#trash-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  resetEmptyButton();
  const back = trashReturnFocus;
  trashReturnFocus = null;
  if (restoreFocus && back && back.isConnected) back.focus({ preventScroll: true });
}

async function restoreTrashItem(id) {
  try {
    const r = await api('POST', `/trash/${id}/restore`);
    const label = TRASH_TYPE_LABEL[r.type] || '记录';
    toast(`已恢复${label}`);
    await loadTrash();
    await refresh();
  } catch (e) {
    toast(e.message || '恢复失败');
    try { await loadTrash(); } catch (_) {}
  }
}

async function purgeTrashItem(id) {
  try {
    await api('DELETE', `/trash/${id}`);
    toast('已彻底删除');
    await loadTrash();
  } catch (e) {
    toast(e.message || '删除失败');
  }
}

async function emptyTrash() {
  if (!(state.trashItems || []).length) { toast('回收站是空的'); return; }
  if (!emptyArmed) {
    emptyArmed = true;
    const btn = $('#trash-empty-all');
    if (btn) { btn.textContent = '再点一次确认清空'; btn.classList.add('is-armed'); }
    clearTimeout(emptyTimer);
    emptyTimer = setTimeout(resetEmptyButton, 4000);
    return;
  }
  try {
    await api('DELETE', '/trash');
    toast('回收站已清空');
    resetEmptyButton();
    await loadTrash();
  } catch (e) {
    toast(e.message || '清空失败');
  }
}

function initTrash() {
  const list = $('#trash-list');
  if (!list) return;
  list.addEventListener('click', (e) => {
    const restore = e.target.closest('[data-trash-restore]');
    if (restore) { restoreTrashItem(restore.dataset.trashRestore); return; }
    const purge = e.target.closest('[data-trash-purge]');
    if (purge) purgeTrashItem(purge.dataset.trashPurge);
  });
  $('#trash-empty-all')?.addEventListener('click', emptyTrash);
}

export { openTrashModal, closeTrashModal, loadTrash, renderTrash, restoreTrashItem, purgeTrashItem, emptyTrash, initTrash };

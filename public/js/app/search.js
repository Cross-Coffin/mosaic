// Mosaic · 全局搜索浮层：跨日程 / 目标（含里程碑）/ 情绪记录，Ctrl+K 打开
import { $, api } from './core.js';
import { escapeHtml } from '../shared/util.js';
import { openEventModal } from './event-modal.js';
import { openGoalModal } from './goal-modal.js';
import { openMoodDetail } from './mood.js';
import { switchView } from './today.js';

const SEARCH_TYPE_LABEL = { event: '日程', goal: '目标', mood: '情绪' };
let searchSeq = 0;
let searchTimer = null;
let searchReturnFocus = null;

function isEditableTarget(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

function openSearchModal() {
  const modal = $('#search-modal');
  if (!modal) return;
  if (modal.hidden && document.activeElement && document.activeElement !== document.body) {
    searchReturnFocus = document.activeElement;
  }
  modal.hidden = false;
  const input = $('#search-input');
  input.value = '';
  $('#search-results').innerHTML = '';
  const hint = $('#search-hint');
  hint.textContent = '输入关键词开始搜索';
  hint.hidden = false;
  input.focus({ preventScroll: true });
}

function closeSearchModal() {
  const modal = $('#search-modal');
  if (modal) modal.hidden = true;
  const back = searchReturnFocus;
  searchReturnFocus = null;
  if (back && back.isConnected && !back.closest('[hidden]') && back.getClientRects().length > 0) {
    back.focus({ preventScroll: true });
  }
}

function renderSearchResults(data) {
  const hint = $('#search-hint');
  const box = $('#search-results');
  if (!data.items.length) {
    hint.hidden = false;
    hint.textContent = `没有找到与「${data.query}」相关的内容`;
    box.innerHTML = '';
    return;
  }
  hint.hidden = true;
  box.innerHTML = data.items.map((it) => `
    <button type="button" class="search-item" data-search-type="${it.type}" data-search-id="${escapeHtml(it.id)}">
      <span class="search-type search-type-${it.type}">${SEARCH_TYPE_LABEL[it.type] || it.type}</span>
      <span class="search-main">
        <span class="search-title">${escapeHtml(it.title || '未命名')}${it.completed ? '<span class="search-done">已完成</span>' : ''}</span>
        <span class="search-sub">${escapeHtml(it.subtitle || '')}</span>
      </span>
    </button>`).join('');
}

async function runSearch(query) {
  const q = String(query || '').trim();
  const seq = ++searchSeq;
  const hint = $('#search-hint');
  if (!q) {
    hint.hidden = false;
    hint.textContent = '输入关键词开始搜索';
    $('#search-results').innerHTML = '';
    return;
  }
  hint.hidden = false;
  hint.textContent = '搜索中…';
  try {
    const data = await api('GET', `/search?q=${encodeURIComponent(q)}&limit=30`);
    if (seq !== searchSeq) return; // 只采用最后一次请求的结果
    renderSearchResults(data);
  } catch (e) {
    if (seq !== searchSeq) return;
    hint.hidden = false;
    hint.textContent = e.message || '搜索失败';
    $('#search-results').innerHTML = '';
  }
}

function openSearchResult(type, id) {
  closeSearchModal();
  if (type === 'event') openEventModal(null, id);
  else if (type === 'goal') { switchView('goals'); openGoalModal(id); }
  else if (type === 'mood') { switchView('mood'); openMoodDetail(id); }
}

function initSearch() {
  const input = $('#search-input');
  if (!input) return;
  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = input.value;
    searchTimer = setTimeout(() => runSearch(q), 180);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = $('#search-results .search-item');
      if (first) first.click();
    }
  });
  $('#search-results').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-search-type]');
    if (btn) openSearchResult(btn.dataset.searchType, btn.dataset.searchId);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k') {
      // 正在输入框里打字时不劫持 Ctrl+K（留给输入法 / 编辑场景）
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      const modal = $('#search-modal');
      if (modal && modal.hidden) openSearchModal();
      else $('#search-input')?.focus();
    }
  });
}

export { openSearchModal, closeSearchModal, runSearch, openSearchResult, initSearch };

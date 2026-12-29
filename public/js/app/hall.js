// Mosaic · 目标陈列馆（列表 / 详情 / 挑选展示 / 收录）
import { escapeHtml } from '../shared/util.js';
import { refresh } from './bind.js';
import { $, $$, api, emptyState, fmtStamp, state, toast } from './core.js';
import { loadAll, switchView } from './today.js';

const HALL_PREVIEW_LIMIT = 4;

let hallState = { mode: 'list', goalId: null, picking: false, pickedIds: [] };

let hallReturnFocus = null;

let hallBusy = false;

let hallPickSeq = 0;

function hallGoals() {
  return state.goals
    .filter((g) => g.archived)
    .slice()
    .sort((a, b) => String(b.archivedAt || b.achievedAt || '').localeCompare(String(a.archivedAt || a.achievedAt || '')));
}

function hallFeaturedIds() {
  const ids = state.settings && state.settings.hallFeatured;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

function featuredHallGoals() {
  const all = hallGoals();
  const ids = hallFeaturedIds();
  if (!ids.length) return all.slice(0, HALL_PREVIEW_LIMIT);
  const picked = [];
  for (const id of ids) {
    const g = all.find((x) => x.id === id);
    if (g && !picked.some((x) => x.id === id)) picked.push(g);
    if (picked.length >= HALL_PREVIEW_LIMIT) break;
  }
  return picked.length ? picked : all.slice(0, HALL_PREVIEW_LIMIT);
}

function syncHallEntryBadge() {
  const badge = $('#goals-hall-count');
  if (!badge) return;
  const n = hallGoals().length;
  badge.textContent = String(n);
  badge.hidden = n === 0;
}

function hallTrophyHtml(g, isPicking = false) {
  const dateStr = g.achievedAt ? fmtStamp(g.achievedAt, false) : '已达成';
  if (isPicking) {
    const slot = hallState.pickedIds.indexOf(g.id);
    const picked = slot >= 0;
    const label = picked ? String(slot + 1) : '+';
    return `
    <button type="button" class="hall-trophy is-pickable${picked ? ' is-picked' : ''}" data-hall-pick="${escapeHtml(g.id)}" aria-pressed="${picked}" title="${picked ? '取消展示这座奖杯' : '展示这座奖杯'}" aria-label="${picked ? '取消展示' : '选择展示'}：${escapeHtml(g.title)}">
      <span class="hall-pick-badge" aria-hidden="true">${label}</span>
      <span class="hall-niche" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#ico-trophy"/></svg></span>
      <span class="hall-trophy-name">${escapeHtml(g.title)}</span>
      <span class="hall-trophy-date">${escapeHtml(dateStr)}</span>
    </button>`;
  }
  return `
    <button type="button" class="hall-trophy" data-hall-detail="${escapeHtml(g.id)}" title="查看奖杯：${escapeHtml(g.title)}" aria-label="查看已达成目标：${escapeHtml(g.title)}">
      <span class="hall-niche" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#ico-trophy"/></svg></span>
      <span class="hall-trophy-name">${escapeHtml(g.title)}</span>
      <span class="hall-trophy-date">${escapeHtml(dateStr)}</span>
    </button>`;
}

function renderHallPreview() {
  const box = $('#hall-preview');
  if (!box) return;
  const goals = hallGoals();
  const pill = $('#hall-count-pill');
  if (pill) pill.textContent = `${goals.length} 座`;
  const quick = $('#hall-pick-quick');
  if (quick) quick.hidden = goals.length === 0;
  box.innerHTML = goals.length
    ? `<div class="hall-preview-grid">${featuredHallGoals().map((g) => hallTrophyHtml(g, false)).join('')}</div>`
    : emptyState('陈列馆暂无奖杯');
}

function hallRecordRowsHtml(g) {
  const ms = Array.isArray(g.milestones) ? g.milestones : [];
  const doneCount = ms.filter((m) => m.done).length;
  const goalTime = g.achievedAt ? fmtStamp(g.achievedAt, true) : '已达成';
  const rows = [
    `<div class="hall-record-row is-goal">
      <span class="hall-record-ico goal-medal" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#ico-medal-ceremony"/></svg></span>
      <span class="hall-record-title">${escapeHtml(g.title)}</span>
      <span class="hall-record-time">${escapeHtml(goalTime)}</span>
    </div>`,
  ];
  for (const m of ms) {
    const icon = m.done
      ? '<span class="hall-record-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#ico-trophy-pixel"/></svg></span>'
      : '<span class="hall-record-ico is-pending" aria-hidden="true"><i></i></span>';
    const time = m.done
      ? `<span class="hall-record-time">${escapeHtml(m.doneAt ? fmtStamp(m.doneAt, true) : '已达成')}</span>`
      : '<span class="hall-record-time pending">未完成</span>';
    rows.push(`<div class="hall-record-row${m.done ? '' : ' is-pending'}">${icon}<span class="hall-record-title">${escapeHtml(m.title)}</span>${time}</div>`);
  }
  return `
    <div class="hall-record-list">
      <div class="hall-record-head"><span>完成记录</span><span class="hall-record-count">里程碑 ${doneCount} / ${ms.length}</span></div>
      <div class="hall-record-rows">${rows.join('')}</div>
    </div>`;
}

function renderHallDetailHtml(g) {
  return `
    <div class="hall-hero" aria-hidden="true">
      <span class="ach-rays"></span>
      <span class="ach-spark ach-spark-1"></span>
      <span class="ach-spark ach-spark-2"></span>
      <span class="ach-spark ach-spark-3"></span>
      <span class="hall-hero-medal"><svg viewBox="0 0 24 24"><use href="#ico-trophy"/></svg></span>
    </div>
    <div class="hall-ach-pill">目标达成 · 100%</div>
    <h4 class="hall-detail-title">${escapeHtml(g.title)}</h4>
    ${hallRecordRowsHtml(g)}`;
}

function renderHallModalBody() {
  const isDetail = hallState.mode === 'detail';
  if (isDetail) hallState.picking = false;
  const picking = hallState.picking;
  const goals = hallGoals();
  const listView = $('#hall-view-list');
  const detailView = $('#hall-view-detail');
  listView.hidden = isDetail;
  detailView.hidden = !isDetail;
  $('#hall-title').textContent = isDetail ? '成就详情' : (picking ? '挑选展示奖杯' : '陈列馆');
  const totalPill = $('#hall-total-pill');
  totalPill.hidden = isDetail;
  totalPill.textContent = `${goals.length} 座`;
  const pickBtn = $('#hall-pick-btn');
  pickBtn.hidden = isDetail || !goals.length;
  pickBtn.textContent = picking ? '完成' : '挑选展示';
  pickBtn.classList.toggle('is-active', picking);
  $('#hall-pick-bar').hidden = !picking;

  if (!isDetail) {
    if (picking) {
      hallState.pickedIds = hallState.pickedIds.filter((id) => goals.some((g) => g.id === id)).slice(0, HALL_PREVIEW_LIMIT);
      const n = hallState.pickedIds.length;
      $('#hall-pick-count').textContent = `已选 ${n} / ${HALL_PREVIEW_LIMIT}`;
      Array.from($('#hall-pick-slots').children).forEach((el, i) => el.classList.toggle('on', i < n));
    }
    $('#hall-grid').innerHTML = goals.length
      ? goals.map((g) => hallTrophyHtml(g, picking)).join('')
      : emptyState('陈列馆暂无奖杯');
    return;
  }
  const idx = goals.findIndex((g) => g.id === hallState.goalId);
  const goal = idx >= 0 ? goals[idx] : null;
  if (!goal) {
    hallState.mode = 'list';
    renderHallModalBody();
    return;
  }
  $('#hall-pos').textContent = `${idx + 1} / ${goals.length}`;
  $('#hall-ach-card').innerHTML = renderHallDetailHtml(goal);
}

function openHallModal(mode = 'list', goalId = null, returnEl = null, opts = {}) {
  const modal = $('#hall-modal');
  if (!modal) return;
  if (modal.hidden) hallReturnFocus = returnEl || document.activeElement;
  hallState.mode = mode === 'detail' && goalId ? 'detail' : 'list';
  hallState.goalId = hallState.mode === 'detail' ? goalId : null;
  hallState.picking = Boolean(opts.picking) && hallState.mode === 'list' && hallGoals().length > 0;
  hallState.pickedIds = featuredHallGoals().map((g) => g.id);
  renderHallModalBody();
  modal.hidden = false;
  document.body.classList.add('hall-open');
  const target = hallState.mode === 'detail' ? $('#hall-back') : (hallState.picking ? $('#hall-pick-btn') : $('#hall-close'));
  if (target) target.focus({ preventScroll: true });
}

function showHallListView(focusGoalId = null) {
  hallState.mode = 'list';
  hallState.goalId = null;
  hallState.picking = false;
  renderHallModalBody();
  const focusEl = (focusGoalId && $(`#hall-grid [data-hall-detail="${CSS.escape(focusGoalId)}"]`)) || $('#hall-close');
  if (focusEl) focusEl.focus({ preventScroll: true });
}

function closeHallModal(restoreFocus = true) {
  const modal = $('#hall-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.classList.remove('hall-open');
  hallState.goalId = null;
  hallState.picking = false;
  const back = hallReturnFocus;
  hallReturnFocus = null;
  if (!restoreFocus) return;
  const valid = (el) => el && el.isConnected && el.getClientRects().length > 0 && !el.hidden;
  let target = valid(back) ? back : null;
  if (!target) target = $$('[data-open-hall]').find((el) => valid(el));
  if (target) target.focus({ preventScroll: true });
}

function hallFocusables() {
  const modal = $('#hall-modal');
  if (!modal || modal.hidden) return [];
  return Array.from(modal.querySelectorAll('button')).filter((el) => (
    !el.disabled && !el.hidden && el.getClientRects().length > 0 && el.offsetParent !== null
  ));
}

function setHallPicking(on) {
  hallState.picking = Boolean(on) && hallState.mode === 'list' && hallGoals().length > 0;
  if (hallState.picking) hallState.pickedIds = featuredHallGoals().map((g) => g.id);
  renderHallModalBody();
  const btn = $('#hall-pick-btn');
  if (btn && !btn.hidden) btn.focus({ preventScroll: true });
}

function syncHallPickFromSettings(ids) {
  state.settings = Object.assign({}, state.settings, { hallFeatured: ids.slice() });
}

async function saveHallFeatured(ids) {
  const seq = ++hallPickSeq;
  try {
    const saved = await api('PUT', '/settings', { hallFeatured: ids });
    if (seq !== hallPickSeq) return saved.hallFeatured || ids;
    syncHallPickFromSettings(Array.isArray(saved.hallFeatured) ? saved.hallFeatured : ids);
    renderHallPreview();
    if (!$('#hall-modal').hidden && hallState.mode === 'list') renderHallModalBody();
    return saved.hallFeatured || ids;
  } catch (err) {
    if (seq === hallPickSeq) {
      await loadAll();
      renderHallPreview();
      renderHallModalBody();
      toast(err.message || '保存失败');
    }
    return null;
  }
}

async function toggleHallPick(goalId) {
  const cur = hallState.pickedIds.slice();
  const idx = cur.indexOf(goalId);
  if (idx >= 0) {
    if (cur.length <= 1) { toast('至少保留 1 座展示奖杯'); return; }
    cur.splice(idx, 1);
  } else {
    if (cur.length >= HALL_PREVIEW_LIMIT) { toast('最多展示 4 座，先取消一座'); return; }
    cur.push(goalId);
  }
  hallState.pickedIds = cur;
  syncHallPickFromSettings(cur); // 先乐观更新，后台统计页预览同步刷新
  renderHallPreview();
  renderHallModalBody();
  const gridBtn = $(`#hall-grid [data-hall-pick="${CSS.escape(goalId)}"]`);
  if (gridBtn) gridBtn.focus({ preventScroll: true });
  await saveHallFeatured(cur);
}

async function resetHallPickDefault() {
  if (hallBusy) return;
  hallBusy = true;
  try {
    const saved = await api('PUT', '/settings', { hallFeatured: [] });
    hallPickSeq += 1;
    syncHallPickFromSettings(Array.isArray(saved.hallFeatured) ? saved.hallFeatured : []);
    hallState.pickedIds = hallGoals().slice(0, HALL_PREVIEW_LIMIT).map((g) => g.id);
    renderHallPreview();
    if (!$('#hall-modal').hidden && hallState.mode === 'list') renderHallModalBody();
    toast('已恢复最近 4 座');
  } catch (err) {
    toast(err.message || '恢复失败');
  } finally {
    hallBusy = false;
  }
}

async function archiveGoal(goalId) {
  const btn = $(`[data-archive-goal="${CSS.escape(goalId)}"]`);
  if (btn) btn.disabled = true;
  try {
    await api('POST', `/goals/${goalId}/archive`, { archived: true });
    await refresh();
    toast('已收录进陈列馆');
    if (state.currentView === 'goals' && $('#btn-open-hall-goals')) {
      $('#btn-open-hall-goals').focus({ preventScroll: true });
    }
  } catch (err) {
    toast(err.message || '收录失败');
    if (btn) btn.disabled = false;
  }
}

async function restoreGoalFromHall(goalId) {
  if (hallBusy) return;
  hallBusy = true;
  const restoreBtn = $('#hall-restore');
  if (restoreBtn) restoreBtn.disabled = true;
  try {
    await api('POST', `/goals/${goalId}/archive`, { archived: false });
    closeHallModal(false);
    switchView('goals');
    await refresh();
    toast('已移回目标区');
    const target = $(`[data-edit-goal="${CSS.escape(goalId)}"]`) || $('#btn-open-hall-goals');
    if (target) target.focus({ preventScroll: true });
  } catch (err) {
    toast(err.message || '操作失败');
    if (restoreBtn) restoreBtn.disabled = false;
  } finally {
    hallBusy = false;
  }
}

export { HALL_PREVIEW_LIMIT, hallState, hallReturnFocus, hallBusy, hallPickSeq, hallGoals, hallFeaturedIds, featuredHallGoals, syncHallEntryBadge, hallTrophyHtml, renderHallPreview, hallRecordRowsHtml, renderHallDetailHtml, renderHallModalBody, openHallModal, showHallListView, closeHallModal, hallFocusables, setHallPicking, syncHallPickFromSettings, saveHallFeatured, toggleHallPick, resetHallPickDefault, archiveGoal, restoreGoalFromHall };

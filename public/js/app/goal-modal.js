// Mosaic · 删除确认弹窗、目标 / 里程碑编辑弹窗
import { escapeHtml, formatLeadShort } from '../shared/util.js';
import { celebrateMilestone } from './achievements.js';
import { checkReminders } from './alarm-layer.js';
import { refresh } from './bind.js';
import { $, api, state, toast } from './core.js';
import { closeModal, rememberModalFocus } from './event-modal.js';
import { goalProgress } from './goals.js';
import { isReminderArmed } from './reminder-form.js';
import { closeMosaicSelects, syncMosaicSelect } from './select.js';

let pendingDelete = null;

let deleteConfirmBusy = false;

function openDeleteConfirmModal(kind, ids) {
  const modal = $('#delete-confirm-modal');
  let name = '', kindLabel = 'EVENT', title = '删除事件', kicker = 'REMOVE EVENT', index = '01';
  let chips = [], bricksHtml = '';
  const tones = ['#6c5ce7', '#4d96ff', '#2ecc71', '#ffa94d'];
  const paletteHtml = tones.map((c) => `<i style="--db-c:${c}"></i>`).join('') + '<i class="pick"></i>';

  if (kind === 'event') {
    const ev = state.events.find((e) => e.id === ids.id);
    if (!ev) return;
    name = ev.title;
    const timeText = ev.start && ev.end
      ? `${ev.start.slice(5).replace('T', ' ')} – ${ev.end.slice(0, 10) !== ev.start.slice(0, 10) ? ev.end.slice(5).replace('T', ' ') : ev.end.slice(11)}`
      : '';
    if (timeText) chips.push(timeText);
    if (isReminderArmed(ev)) chips.push(Number(ev.reminderMinutes) === 0 ? '准时提醒' : formatLeadShort(ev.reminderMinutes));
    bricksHtml = paletteHtml;
  } else if (kind === 'goal') {
    const g = state.goals.find((x) => x.id === ids.id);
    if (!g) return;
    const { done, total, pct } = goalProgress(g);
    name = g.title; kindLabel = 'GOAL'; title = '删除目标'; kicker = 'REMOVE GOAL'; index = '03';
    chips.push(`里程碑 ${done} / ${total}`, `完成 ${pct}%`);
    const msTones = ['#6c5ce7', '#4d96ff', '#2ecc71', '#ffa94d', '#ff6b6b'];
    const base = g.milestones.length
      ? g.milestones.map((m, i) => `<i class="${m.done ? '' : 'dim'}" ${m.done ? `style="--db-c:${msTones[i % msTones.length]}"` : ''}></i>`).join('')
      : tones.map((c) => `<i style="--db-c:${c}"></i>`).join('');
    bricksHtml = base + '<i class="pick"></i>';
  } else if (kind === 'milestone') {
    const goal = state.goals.find((g) => g.id === ids.goalId);
    const ms = goal && goal.milestones.find((m) => m.id === ids.id);
    if (!ms) return;
    name = ms.title; kindLabel = 'MILESTONE'; title = '删除里程碑'; kicker = 'REMOVE MILESTONE'; index = '03';
    if (ms.due) chips.push(`截止 ${ms.due}`);
    chips.push(ms.done ? '已完成' : '未完成');
    bricksHtml = paletteHtml;
  } else {
    return;
  }

  pendingDelete = { kind, id: ids.id, goalId: ids.goalId || null, returnEl: ids.returnEl || document.activeElement };
  $('#delete-confirm-index').textContent = index;
  $('#delete-confirm-kicker').textContent = kicker;
  $('#delete-confirm-kind').textContent = kindLabel;
  $('#delete-confirm-title').textContent = title;
  $('#delete-confirm-name').textContent = name;
  $('#delete-confirm-meta').innerHTML = chips.map((c) => `<span class="del-chip">${escapeHtml(c)}</span>`).join('');
  $('#delete-confirm-bricks').innerHTML = bricksHtml;
  $('#delete-confirm-confirm').disabled = false;
  modal.hidden = false;
  // 破坏性操作默认落在「取消」，避免误按回车直接删除
  $('#delete-confirm-cancel').focus({ preventScroll: true });
}

function closeDeleteConfirmModal(restoreFocus = true) {
  const modal = $('#delete-confirm-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  const back = pendingDelete;
  pendingDelete = null;
  if (!restoreFocus) return;
  const el = back && back.returnEl;
  if (el && el.isConnected && !el.closest('[hidden]') && el.getClientRects().length > 0) {
    el.focus({ preventScroll: true });
    return;
  }
  const fallback = (back && back.kind === 'goal' && back.id)
    ? (document.querySelector(`[data-del-goal="${CSS.escape(back.id)}"]`) || $('#btn-add-goal'))
    : $('#btn-add-event');
  if (fallback) fallback.focus({ preventScroll: true });
}

async function confirmPendingDelete() {
  if (!pendingDelete || deleteConfirmBusy) return;
  const job = pendingDelete;
  deleteConfirmBusy = true;
  const btn = $('#delete-confirm-confirm');
  btn.disabled = true;
  try {
    if (job.kind === 'event') {
      await api('DELETE', '/events/' + job.id);
      closeDeleteConfirmModal(false);
      closeModal('event-modal', false);
      state.editingEventId = null;
    } else if (job.kind === 'goal') {
      await api('DELETE', '/goals/' + job.id);
      closeDeleteConfirmModal(false);
    } else if (job.kind === 'milestone') {
      await api('DELETE', `/goals/${job.goalId}/milestones/${job.id}`);
      closeDeleteConfirmModal(false);
      closeModal('milestone-modal', false);
      state.editingMilestone = null;
    }
    toast('已删除');
    await refresh();
    checkReminders();
    const fallback = job.kind === 'event' ? $('#btn-add-event') : $('#btn-add-goal');
    if (fallback) fallback.focus({ preventScroll: true });
  } catch (e) {
    toast(e.message);
    btn.disabled = false;
  } finally {
    deleteConfirmBusy = false;
  }
}

function deleteEvent() {
  const id = state.editingEventId;
  if (!id) return;
  openDeleteConfirmModal('event', { id, returnEl: $('#btn-delete-event') });
}

function addMsBuilderRow(value = '', focus = false, msId = '') {
  const list = $('#goal-ms-list');
  const row = document.createElement('div');
  row.className = 'ms-builder-row';
  row.dataset.msId = msId || '';
  row.innerHTML = `<span class="ms-idx" aria-hidden="true"></span>`
    + `<input class="input" type="text" value="${escapeHtml(value)}">`
    + `<button type="button" class="ms-del" title="删除" aria-label="删除">×</button>`;
  list.appendChild(row);
  refreshMsBuilderLabels();
  if (focus) row.querySelector('input').focus();
}

function refreshMsBuilderLabels() {
  Array.from($('#goal-ms-list').children).forEach((row, idx) => {
    const n = idx + 1;
    row.querySelector('.ms-idx').textContent = n;
    const input = row.querySelector('input');
    input.placeholder = `里程碑${n}`;
    input.setAttribute('aria-label', `里程碑${n}`);
    row.querySelector('.ms-del').setAttribute('aria-label', `删除里程碑${n}`);
  });
}

function renderMsBuilder(items = []) {
  $('#goal-ms-list').innerHTML = '';
  const rows = items.length ? items : [{ id: '', title: '' }];
  rows.forEach((it) => {
    if (it && typeof it === 'object') addMsBuilderRow(it.title || '', false, it.id || '');
    else addMsBuilderRow(String(it), false, '');
  });
}

function getMsBuilderValues() {
  return Array.from($('#goal-ms-list').querySelectorAll('input')).map((el) => el.value.trim()).filter(Boolean);
}

function getMsBuilderItems() {
  return Array.from($('#goal-ms-list').querySelectorAll('.ms-builder-row')).map((row) => ({
    id: row.dataset.msId || null,
    title: row.querySelector('input').value.trim(),
  })).filter((it) => it.title);
}

function openGoalModal(goalId) {
  rememberModalFocus('goal-modal');
  closeMosaicSelects();
  state.editingGoalId = goalId || null;
  const g = goalId ? state.goals.find((x) => x.id === goalId) : null;
  $('#goal-modal-title').textContent = g ? '编辑目标' : '新建目标';
  $('#goal-modal-kicker').textContent = g ? 'EDIT GOAL' : 'NEW GOAL';
  $('#goal-title').value = g ? g.title : '';
  $('#goal-description').value = g ? (g.description || '') : '';
  $('#goal-deadline').value = g ? (g.deadline || '') : '';
  $('#goal-type').value = g ? g.type : 'long';
  syncMosaicSelect('goal-type');
  renderMsBuilder(g ? g.milestones.map((m) => ({ id: m.id, title: m.title })) : []);
  $('#goal-modal').hidden = false;
  $('#goal-title').focus();
}

async function saveGoal() {
  const title = $('#goal-title').value.trim();
  if (!title) { toast('请填写目标标题'); return; }
  const items = getMsBuilderItems();
  const milestones = items.map((it) => it.title);
  try {
    if (state.editingGoalId) {
      const gid = state.editingGoalId;
      const g = state.goals.find((x) => x.id === gid);
      const existing = (g && g.milestones) || [];
      await api('PUT', '/goals/' + gid, {
        title, description: $('#goal-description').value, deadline: $('#goal-deadline').value,
        type: $('#goal-type').value,
      });
      // 里程碑按 id 对比：改名的 PUT（后端部分更新会保留 done / due）、新增的 POST、删掉的 DELETE
      const keep = new Set(items.filter((it) => it.id).map((it) => it.id));
      for (const it of items) {
        if (!it.id) { await api('POST', `/goals/${gid}/milestones`, { title: it.title }); continue; }
        const prev = existing.find((m) => m.id === it.id);
        if (prev && prev.title !== it.title) {
          await api('PUT', `/goals/${gid}/milestones/${it.id}`, { title: it.title });
        }
      }
      for (const m of existing) {
        if (!keep.has(m.id)) await api('DELETE', `/goals/${gid}/milestones/${m.id}`);
      }
      toast('已更新');
    } else {
      await api('POST', '/goals', {
        title, description: $('#goal-description').value, deadline: $('#goal-deadline').value,
        type: $('#goal-type').value,
        milestones: milestones.map((t) => ({ title: t })),
      });
      toast('已创建');
    }
    await refresh();
    closeModal('goal-modal');
  } catch (e) {
    toast(e.message);
    try { await refresh(); } catch (_) { /* 保留弹窗，下次保存按最新数据对比 */ }
  }
}

function openMilestoneModal(goalId, milestoneId) {
  rememberModalFocus('milestone-modal');
  closeMosaicSelects();
  const goal = state.goals.find((g) => g.id === goalId);
  const ms = goal && goal.milestones.find((m) => m.id === milestoneId);
  if (!goal || !ms) { toast('里程碑不存在'); return; }
  state.editingMilestone = { goalId, milestoneId };
  $('#ms-goal-name').textContent = goal.title;
  $('#ms-title').value = ms.title;
  $('#ms-due').value = ms.due || '';
  $('#ms-done').checked = !!ms.done;
  $('#milestone-modal').hidden = false;
  $('#ms-title').focus();
}

async function saveMilestone() {
  const editing = state.editingMilestone;
  if (!editing) return;
  const goalBefore = state.goals.find((g) => g.id === editing.goalId);
  const msBefore = goalBefore && goalBefore.milestones.find((m) => m.id === editing.milestoneId);
  const wasDone = !!(msBefore && msBefore.done);
  const willDone = $('#ms-done').checked;
  const title = $('#ms-title').value.trim();
  if (!title) { toast('请填写里程碑标题'); return; }
  try {
    await api('PUT', `/goals/${editing.goalId}/milestones/${editing.milestoneId}`, {
      title,
      due: $('#ms-due').value,
      done: willDone,
    });
    closeModal('milestone-modal');
    state.editingMilestone = null;
    toast('已更新');
    await refresh();
    if (!wasDone && willDone) celebrateMilestone(editing.goalId, editing.milestoneId);
  } catch (e) { toast(e.message); }
}

async function deleteMilestone() {
  const editing = state.editingMilestone;
  if (!editing) return;
  const goal = state.goals.find((g) => g.id === editing.goalId);
  const ms = goal && goal.milestones.find((m) => m.id === editing.milestoneId);
  if (!goal || !ms) { closeModal('milestone-modal'); return; }
  openDeleteConfirmModal('milestone', { goalId: editing.goalId, id: editing.milestoneId, returnEl: $('#btn-delete-milestone') });
}

export { pendingDelete, deleteConfirmBusy, openDeleteConfirmModal, closeDeleteConfirmModal, confirmPendingDelete, deleteEvent, addMsBuilderRow, refreshMsBuilderLabels, renderMsBuilder, getMsBuilderValues, getMsBuilderItems, openGoalModal, saveGoal, openMilestoneModal, saveMilestone, deleteMilestone };

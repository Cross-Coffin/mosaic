// Mosaic · 事件绑定与刷新
import { playAchievementSfx, previewAlarmChime } from '../shared/audio.js';
import { celebrateMilestone, closeAchievement } from './achievements.js';
import { bindReminderControls, checkReminders, stopAlarmFromPopup } from './alarm-layer.js';
import { closeCalDayPop, openCalDayPop, renderCalendar } from './calendar.js';
import { $, $$, api, eventOnDate, state, toast, todayStr } from './core.js';
import { bindRepeatControls } from './repeat-form.js';
import { checkConflicts, closeModal, openEventModal, refreshEventMoreSummary, saveEvent, setEventMoreOpen } from './event-modal.js';
import { addMsBuilderRow, closeDeleteConfirmModal, confirmPendingDelete, deleteEvent, deleteMilestone, openDeleteConfirmModal, openGoalModal, openMilestoneModal, refreshMsBuilderLabels, saveGoal, saveMilestone } from './goal-modal.js';
import { closeGoalAchieveModal, confirmGoalAchieve, openGoalAchieveModal } from './goals.js';
import { archiveGoal, closeHallModal, hallFocusables, hallState, openHallModal, resetHallPickDefault, restoreGoalFromHall, setHallPicking, showHallListView, toggleHallPick } from './hall.js';
import { closeMoodDetail, extraMood, openMoodDetail, renderMoodPicker } from './mood.js';
import { closeMosaicDetail, visibleMosaicDetail } from './mosaic-detail.js';
import { initMosaic, initMosaicEntry } from './mosaic.js';
import { closeMosaicSelects } from './select.js';
import { applyPersistedUi, chooseImportFile, closeSettingsModal, confirmImportData, exportAllData, onImportFileChosen, onVolumeCommit, onVolumeInput, openSettingsModal, resetImportConfirm } from './settings.js';
import { applySavedSidebarWidth } from './sidebar.js';
import { closeSearchModal, initSearch, openSearchModal } from './search.js';
import { setStatsRange, updateStatsRangeUI } from './stats.js';
import { closeTrashModal, initTrash, openTrashModal } from './trash.js';
import { loadAll, loadEvents, renderView, switchView } from './today.js';

async function refresh() {
  await loadAll();
  renderView(state.currentView);
  applyPersistedUi();
  applySavedSidebarWidth();
  updateStatsRangeUI();
}

function bind() {
  // 导航
  $$('.nav-item').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));

  // 新建事件
  $('#btn-add-event').addEventListener('click', () => openEventModal());
  $('#btn-add-goal').addEventListener('click', () => openGoalModal());

  // 弹窗关闭
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.close === 'mosaic-detail') closeMosaicDetail(true);
    else closeModal(b.dataset.close);
  }));
  $$('.modal-backdrop').forEach((b) => b.addEventListener('click', (e) => {
    if (e.target !== b) return;
    if (b.id === 'mosaic-detail') { closeMosaicDetail(true); return; }
    if (b.id === 'delete-confirm-modal') { closeDeleteConfirmModal(true); return; }
    if (b.id === 'goal-achieve-modal') { closeGoalAchieveModal(true); return; }
    if (b.id === 'settings-modal') { closeSettingsModal(true); return; }
    if (b.id === 'search-modal') { closeSearchModal(); return; }
    if (b.id === 'trash-modal') { closeTrashModal(true); return; }
    closeModal(b.id);
  }));
  $('#delete-confirm-close').addEventListener('click', () => closeDeleteConfirmModal(true));
  $('#delete-confirm-cancel').addEventListener('click', () => closeDeleteConfirmModal(true));
  $('#delete-confirm-confirm').addEventListener('click', confirmPendingDelete);
  $('#goal-achieve-close').addEventListener('click', () => closeGoalAchieveModal(true));
  $('#goal-achieve-cancel').addEventListener('click', () => closeGoalAchieveModal(true));
  $('#goal-achieve-confirm').addEventListener('click', confirmGoalAchieve);

  // 设置浮层：左下角入口 + 声音设置（闹钟提醒 / 成就系统 独立音量）
  $('#btn-open-settings').addEventListener('click', openSettingsModal);
  $('#btn-open-search').addEventListener('click', openSearchModal);
  $('#search-close').addEventListener('click', closeSearchModal);
  $('#btn-open-trash').addEventListener('click', openTrashModal);
  $('#trash-close').addEventListener('click', () => closeTrashModal(true));
  $('#trash-done').addEventListener('click', () => closeTrashModal(true));
  initSearch();
  initTrash();
  $$('.range-btn[data-stats-days]').forEach((b) => b.addEventListener('click', () => setStatsRange(b.dataset.statsDays)));
  $('#settings-close').addEventListener('click', () => closeSettingsModal(true));
  $('#settings-done').addEventListener('click', () => closeSettingsModal(true));
  $('#alarm-volume').addEventListener('input', (e) => onVolumeInput('alarm', e.target.value));
  $('#achievement-volume').addEventListener('input', (e) => onVolumeInput('ach', e.target.value));
  $('#alarm-volume').addEventListener('change', () => onVolumeCommit('alarm'));
  $('#achievement-volume').addEventListener('change', () => onVolumeCommit('ach'));
  $('#alarm-volume-try').addEventListener('click', previewAlarmChime);
  $('#achievement-volume-try').addEventListener('click', () => playAchievementSfx(false, true));
  // 设置浮层 · 数据：导出全部数据 / 导入恢复（选中文件 → 摘要确认 → 整库替换 → 刷新界面）
  $('#btn-export-data').addEventListener('click', exportAllData);
  $('#btn-import-data').addEventListener('click', chooseImportFile);
  $('#import-data-file').addEventListener('change', (e) => {
    onImportFileChosen(e.target.files && e.target.files[0]);
  });
  $('#import-cancel').addEventListener('click', () => resetImportConfirm(true));
  $('#import-confirm').addEventListener('click', async () => {
    const ok = await confirmImportData();
    if (!ok) return;
    await refresh();
    closeSettingsModal(true);
  });

  // 保存
  $('#btn-save-event').addEventListener('click', saveEvent);
  $('#btn-save-goal').addEventListener('click', saveGoal);
  $('#goal-ms-add').addEventListener('click', () => addMsBuilderRow('', true));
  $('#goal-ms-list').addEventListener('click', (e) => {
    const del = e.target.closest('.ms-del');
    if (!del) return;
    const list = $('#goal-ms-list');
    if (list.children.length <= 1) { list.querySelector('input').value = ''; return; }
    del.closest('.ms-builder-row').remove();
    refreshMsBuilderLabels();
  });
  $('#goal-ms-list').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    addMsBuilderRow('', true);
  });
  $('#btn-delete-event').addEventListener('click', deleteEvent);
  $('#btn-save-milestone').addEventListener('click', saveMilestone);
  $('#btn-delete-milestone').addEventListener('click', deleteMilestone);

  // 事件时间变化 → 冲突预检
  $('#ev-start').addEventListener('change', checkConflicts);
  $('#ev-end').addEventListener('change', checkConflicts);
  bindReminderControls();
  bindRepeatControls();

  // 事件弹窗「更多选项」：折叠 / 展开，折叠时摘要仍显示已填的地点 / 描述
  $('#ev-more-toggle').addEventListener('click', () => setEventMoreOpen($('#ev-more-panel').hidden));
  ['#ev-location', '#ev-description'].forEach((sel) => {
    const el = $(sel);
    el.addEventListener('input', refreshEventMoreSummary);
    el.addEventListener('change', refreshEventMoreSummary);
  });

  // 日历导航：翻月时按新的可见范围重新拉一次事件（重复日程在区间内展开）
  const shiftCalendar = async (anchor) => {
    state.calAnchor = anchor;
    try { await loadEvents(); } catch (err) { toast(err.message || '加载失败，请再试一次'); }
    renderCalendar();
  };
  $('#cal-prev').addEventListener('click', () => { shiftCalendar(new Date(state.calAnchor.getFullYear(), state.calAnchor.getMonth() - 1, 1)); });
  $('#cal-next').addEventListener('click', () => { shiftCalendar(new Date(state.calAnchor.getFullYear(), state.calAnchor.getMonth() + 1, 1)); });
  $('#cal-today').addEventListener('click', () => { shiftCalendar(new Date()); });

  // 情绪选择
  $('#mood-buttons').addEventListener('click', (e) => {
    const btn = e.target.closest('.mood-btn');
    if (!btn) return;
    if (btn.dataset.mood === 'other') {
      // 「其他」：展开 / 收起额外表情托盘
      state.extraOpen = !state.extraOpen;
      renderMoodPicker();
      const target = state.extraOpen ? $('#mood-extras-grid .extra-btn') : $('.mood-other');
      if (target) target.focus();
      return;
    }
    state.selectedMood = btn.dataset.mood;
    state.extraOpen = false;
    renderMoodPicker();
  });
  $('#mood-extras-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-extra-pick]');
    if (!btn) return;
    const x = extraMood(btn.dataset.extraPick);
    if (!x) return;
    state.selectedExtra = x.id;
    state.selectedMood = 'other';
    state.extraOpen = false;
    renderMoodPicker();
    const otherBtn = $('.mood-other');
    if (otherBtn) otherBtn.focus();
  });
  $('#btn-save-mood').addEventListener('click', async () => {
    if (!state.selectedMood) { toast('先选一个心情吧'); return; }
    const picked = state.selectedMood === 'other' ? extraMood(state.selectedExtra) : null;
    if (state.selectedMood === 'other' && !picked) { toast('再挑一个表情吧'); return; }
    const note = $('#mood-note').value;
    try {
      const payload = { date: todayStr(), mood: state.selectedMood, note };
      if (picked) payload.extra = picked.id;
      await api('POST', '/moods', payload);
      toast(picked ? `已记下 · ${picked.label}` : '已记下');
      $('#mood-note').value = '';
      await refresh();
    } catch (e) { toast(e.message); }
  });

  // 里程碑成就浮层：关闭按钮 / 继续按钮 / 点遮罩 / Esc
  $('#ach-close').addEventListener('click', closeAchievement);
  $('#ach-ok').addEventListener('click', closeAchievement);
  $('#achievement').addEventListener('click', (e) => { if (e.target === $('#achievement')) closeAchievement(); });

  // 删除当前打开的情绪记录
  $('#mood-detail-del').addEventListener('click', async () => {
    if ($('#mood-detail-card').classList.contains('is-readonly')) return;
    const id = $('#mood-detail-card').dataset.id;
    if (!id) return;
    try {
      await api('DELETE', '/moods/' + id);
      toast('已删除');
      closeMoodDetail();
      await refresh();
    } catch (e) { toast(e.message); }
  });

  // 情绪详情浮层 + 展开/收起整天
  document.addEventListener('click', (e) => {
    // 点「其他」托盘以外的区域时收起托盘
    if (state.extraOpen && !e.target.closest('#mood-extras') && !e.target.closest('.mood-other')) {
      state.extraOpen = false;
      renderMoodPicker();
    }
    const expand = e.target.closest('[data-day-expand]');
    if (expand) {
      const day = expand.closest('.mood-day');
      if (day) day.classList.toggle('expanded');
      return;
    }
    const detail = e.target.closest('[data-mood-detail]');
    if (detail) { openMoodDetail(detail.dataset.moodDetail); return; }
    if (e.target.closest('[data-close-mood]') || e.target === $('#mood-detail')) {
      closeMoodDetail();
      return;
    }
  });

  // 陈列馆：入口、奖杯详情、二级页返回/移回目标区、背板与关闭按钮
  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-open-hall]');
    if (openBtn) {
      openHallModal('list', null, openBtn);
      return;
    }
    const pickTrophy = e.target.closest('[data-hall-pick]');
    if (pickTrophy && !$('#hall-modal').hidden && hallState.picking) {
      toggleHallPick(pickTrophy.dataset.hallPick);
      return;
    }
    const trophyBtn = e.target.closest('[data-hall-detail]');
    if (trophyBtn) {
      openHallModal('detail', trophyBtn.dataset.hallDetail, trophyBtn);
    }
  });
  $('#hall-pick-btn').addEventListener('click', () => setHallPicking(!hallState.picking));
  $('#hall-pick-quick').addEventListener('click', (e) => openHallModal('list', null, e.currentTarget, { picking: true }));
  $('#hall-pick-reset').addEventListener('click', () => resetHallPickDefault());
  $('#hall-close').addEventListener('click', () => closeHallModal(true));
  $('#hall-back').addEventListener('click', () => showHallListView(hallState.goalId));
  $('#hall-restore').addEventListener('click', () => {
    if (hallState.goalId) restoreGoalFromHall(hallState.goalId);
  });
  $('#hall-modal').addEventListener('click', (e) => {
    if (e.target === $('#hall-modal')) closeHallModal(true);
  });

  // 浮层打开时：Tab 焦点锁定在浮层内
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !$('#alarm-modal').hidden) return;
    if (!$('#hall-modal').hidden) {
      const items = hallFocusables();
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      const outside = !$('#hall-modal').contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || outside)) {
        e.preventDefault(); last.focus({ preventScroll: true });
      } else if (!e.shiftKey && (document.activeElement === last || outside)) {
        e.preventDefault(); first.focus({ preventScroll: true });
      }
      return;
    }
    let focusables = null;
    if (!$('#delete-confirm-modal').hidden) {
      focusables = [$('#delete-confirm-close'), $('#delete-confirm-cancel'), $('#delete-confirm-confirm')];
    } else if (!$('#achievement').hidden) {
      focusables = [$('#ach-close'), $('#ach-ok')];
    } else if (!$('#goal-achieve-modal').hidden) {
      focusables = [$('#goal-achieve-close'), $('#goal-achieve-cancel'), $('#goal-achieve-confirm')];
    } else if (!$('#settings-modal').hidden) {
      // 设置浮层内容会随「导入确认」增减，按当前可见控件动态取焦点环
      focusables = $$('#settings-modal button, #settings-modal input, #settings-modal select, #settings-modal textarea')
        .filter((el) => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
    } else if (!$('#search-modal').hidden) {
      focusables = [$('#search-input'), $('#search-close'), ...$$('#search-results .search-item')].filter(Boolean);
    } else if (!$('#trash-modal').hidden) {
      focusables = $$('#trash-modal button').filter((el) => !el.disabled && el.offsetParent !== null);
    } else if (visibleMosaicDetail()) {
      focusables = $$('#mosaic-detail button').filter((el) => !el.disabled && el.offsetParent !== null);
    } else if (!$('#event-modal').hidden || !$('#goal-modal').hidden || !$('#milestone-modal').hidden) {
      const openId = !$('#event-modal').hidden ? 'event-modal' : (!$('#goal-modal').hidden ? 'goal-modal' : 'milestone-modal');
      focusables = $$(`#${openId} button, #${openId} input, #${openId} select, #${openId} textarea, #${openId} [tabindex]`)
        .filter((el) => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
    }
    if (!focusables) return;
    focusables = focusables.filter((el) => el && !el.disabled);
    const idx = focusables.indexOf(document.activeElement);
    if (idx === -1 || (!e.shiftKey && idx === focusables.length - 1) || (e.shiftKey && idx === 0)) {
      e.preventDefault();
      const next = e.shiftKey ? focusables[focusables.length - 1] : focusables[0];
      if (next) next.focus({ preventScroll: true });
    }
  });

  // Esc：优先关成就浮层，其次情绪详情，最后收起「其他」托盘
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (!$('#alarm-modal').hidden) { stopAlarmFromPopup(); return; }
    if (!$('#delete-confirm-modal').hidden) { e.preventDefault(); closeDeleteConfirmModal(true); return; }
    if (!$('#hall-modal').hidden) {
      e.preventDefault();
      if (hallState.picking) setHallPicking(false); else closeHallModal(true);
      return;
    }
    if (!$('#achievement').hidden) { closeAchievement(); return; }
    if (!$('#goal-achieve-modal').hidden) { closeGoalAchieveModal(true); return; }
    if (!$('#settings-modal').hidden) { e.preventDefault(); closeSettingsModal(true); return; }
    if (!$('#search-modal').hidden) { e.preventDefault(); closeSearchModal(); return; }
    if (!$('#trash-modal').hidden) { e.preventDefault(); closeTrashModal(true); return; }
    if (visibleMosaicDetail()) { e.preventDefault(); e.stopImmediatePropagation(); closeMosaicDetail(true); return; }
    if (!$('#event-modal').hidden) { e.preventDefault(); closeModal('event-modal'); state.editingEventId = null; return; }
    if (!$('#goal-modal').hidden) { e.preventDefault(); closeModal('goal-modal'); state.editingGoalId = null; return; }
    if (!$('#milestone-modal').hidden) { e.preventDefault(); closeModal('milestone-modal'); state.editingMilestone = null; return; }
    if (!$('#mood-detail').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeMoodDetail(); return; }
    if ($('#cal-day-pop') && !$('#cal-day-pop').hidden) { closeCalDayPop(); return; }
    if (state.extraOpen) {
      state.extraOpen = false;
      renderMoodPicker();
      const otherBtn = $('.mood-other');
      if (otherBtn) otherBtn.focus();
    }
  });

  // 事件委托：点击事件项/完成/日历格子/目标操作
  document.addEventListener('click', async (e) => {
    if ($('#cal-day-pop') && !$('#cal-day-pop').hidden &&
        !e.target.closest('#cal-day-pop') && !e.target.closest('[data-cal-more]')) {
      closeCalDayPop();
    }
    // 先判断完成按钮：它嵌在带 data-edit 的时间线条目里
    const complete = e.target.closest('[data-complete]');
    if (complete) {
      const ev = state.events.find((x) => x.id === complete.dataset.complete);
      if (ev) {
        try {
          await api('PATCH', `/events/${ev.id}/complete`, { completed: !ev.completed });
          await refresh();
          checkReminders();
        } catch (err) { toast(err.message || '操作失败，请再试一次'); }
      }
      return;
    }

    const deferBtn = e.target.closest('[data-defer]');
    if (deferBtn) {
      try {
        await api('POST', `/events/${deferBtn.dataset.defer}/defer`, { date: todayStr(), deferred: true });
        toast('今日已延期 · 明天继续显示');
        await refresh();
      } catch (err) { toast(err.message || '延期失败'); }
      return;
    }
    const undeferBtn = e.target.closest('[data-undefer]');
    if (undeferBtn) {
      try {
        await api('POST', `/events/${undeferBtn.dataset.undefer}/defer`, { date: todayStr(), deferred: false });
        toast('已恢复在今日显示');
        await refresh();
      } catch (err) { toast(err.message || '恢复失败'); }
      return;
    }
    // 重复日程的「这一次」：顺延到明天 / 撤销顺延 / 跳过 / 恢复（只影响该次，整个系列在编辑弹窗里改）
    const deferOccBtn = e.target.closest('[data-defer-occ]');
    if (deferOccBtn) {
      try {
        await api('POST', `/events/${encodeURIComponent(deferOccBtn.dataset.deferOcc)}/defer`, { deferred: true });
        toast('这一次已顺延到明天');
        await refresh();
        checkReminders();
      } catch (err) { toast(err.message || '顺延失败'); }
      return;
    }
    const undeferOccBtn = e.target.closest('[data-undefer-occ]');
    if (undeferOccBtn) {
      try {
        await api('POST', `/events/${encodeURIComponent(undeferOccBtn.dataset.undeferOcc)}/defer`, { deferred: false });
        toast('已撤销顺延，回到原日期');
        await refresh();
        checkReminders();
      } catch (err) { toast(err.message || '撤销失败'); }
      return;
    }
    const skipOccBtn = e.target.closest('[data-skip-occ]');
    if (skipOccBtn) {
      try {
        await api('POST', `/events/${encodeURIComponent(skipOccBtn.dataset.skipOcc)}/skip`, { skipped: true });
        toast('这一次已跳过 · 可在「今日调整」里恢复');
        await refresh();
        checkReminders();
      } catch (err) { toast(err.message || '跳过失败'); }
      return;
    }
    const unskipOccBtn = e.target.closest('[data-unskip-occ]');
    if (unskipOccBtn) {
      try {
        await api('POST', `/events/${encodeURIComponent(unskipOccBtn.dataset.unskipOcc)}/skip`, { skipped: false });
        toast('已恢复今天的这一次');
        await refresh();
        checkReminders();
      } catch (err) { toast(err.message || '恢复失败'); }
      return;
    }
    const calMore = e.target.closest('[data-cal-more]');
    if (calMore && state.currentView === 'calendar') {
      openCalDayPop(calMore.dataset.calMore, calMore);
      return;
    }
    const calNew = e.target.closest('[data-cal-new]');
    if (calNew) { closeCalDayPop(); openEventModal(calNew.dataset.calNew); return; }
    if (e.target.closest('[data-cdp-close]')) { closeCalDayPop(); return; }

    const edit = e.target.closest('[data-edit]');
    if (edit) { openEventModal(null, edit.dataset.edit); return; }

    const calCell = e.target.closest('.cal-cell');
    if (calCell && state.currentView === 'calendar') {
      const has = state.events.filter((x) => eventOnDate(x, calCell.dataset.date));
      if (has.length === 0) openEventModal(calCell.dataset.date);
      else if (has.length === 1 && !has[0].achievementKind) openEventModal(null, has[0].id);
      // 成就条只读：当天只有成就时不打开编辑，改为日期详情浮层
      else openCalDayPop(calCell.dataset.date, calCell);
      return;
    }

    const editGoal = e.target.closest('[data-edit-goal]');
    if (editGoal) { openGoalModal(editGoal.dataset.editGoal); return; }

    const achieveGoal = e.target.closest('[data-achieve-goal]');
    if (achieveGoal) { openGoalAchieveModal(achieveGoal.dataset.achieveGoal); return; }

    const archiveBtn = e.target.closest('[data-archive-goal]');
    if (archiveBtn) { archiveGoal(archiveBtn.dataset.archiveGoal); return; }

    const editMs = e.target.closest('[data-edit-ms]');
    if (editMs) { openMilestoneModal(editMs.dataset.goal, editMs.dataset.editMs); return; }

    const delGoal = e.target.closest('[data-del-goal]');
    if (delGoal) {
      openDeleteConfirmModal('goal', { id: delGoal.dataset.delGoal, returnEl: delGoal });
      return;
    }

    const msChk = e.target.closest('[data-ms]');
    if (msChk) {
      const goal = state.goals.find((x) => x.id === msChk.dataset.goal);
      const m = goal?.milestones.find((x) => x.id === msChk.dataset.ms);
      if (goal && m) {
        const willDone = !m.done;
        await api('PUT', `/goals/${goal.id}/milestones/${m.id}`, { done: willDone });
        await refresh();
        if (willDone) celebrateMilestone(goal.id, m.id);
      }
      return;
    }
  });

  // 里程碑输入回车添加
  document.addEventListener('keydown', async (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-edit][role="button"], [data-ms][role="checkbox"], [data-complete][role="checkbox"], [data-defer][role="button"], [data-defer-occ][role="button"], [data-undefer-occ][role="button"], [data-skip-occ][role="button"], [data-unskip-occ][role="button"]')) {
      e.preventDefault();
      e.target.click();
      return;
    }
    if (e.key !== 'Enter') return;
    const input = e.target.closest('[data-add-ms]');
    if (input) {
      const goalId = input.dataset.addMs;
      const title = input.value.trim();
      if (!title) return;
      await api('POST', `/goals/${goalId}/milestones`, { title });
      input.value = '';
      await refresh();
    }
  });

  // MOSAIC 时间砖带：周期切换、悬停、导出，以及右上角五色砖 / 左上角字标的入口彩蛋（只绑定一次）
  initMosaic();
  initMosaicEntry(switchView);
}

// ---------- 启动 ----------

export { refresh, bind };

// Mosaic · 事件新建 / 编辑弹窗与时间冲突检测
import { TYPE_LABEL, escapeHtml } from '../shared/util.js';
import { checkReminders } from './alarm-layer.js';
import { refresh } from './bind.js';
import { closeCalDayPop } from './calendar.js';
import { $, api, fmtDate, pad, state, toast, todayStr, saveUiPref } from './core.js';
import { getTrackLeadMinutes, initEventReminderFields, isMultiDayForm, isTrackEnabled } from './reminder-form.js';
import { getRepeatFromForm, initRepeatFields, refreshRepeatUI } from './repeat-form.js';
import { closeMosaicSelects, syncMosaicSelect } from './select.js';

const EVENT_TYPE_KEY = 'mosaic.lastEventType';

// 弹窗关闭后把焦点还给打开它的元素（弹窗内操作导致元素被重绘时回退到新建按钮）
const modalReturnFocus = new Map();

function rememberModalFocus(id) {
  const active = document.activeElement;
  const valid = active instanceof HTMLElement && active !== document.body && active !== document.documentElement;
  modalReturnFocus.set(id, valid ? active : null);
}

function lastEventType() {
  try {
    const v = (state.settings && state.settings.ui && state.settings.ui.lastEventType) || localStorage.getItem(EVENT_TYPE_KEY);
    if (v && Array.from($('#ev-type').options).some((o) => o.value === v)) return v;
  } catch (_) {}
  return 'work';
}

function eventMoreSummary() {
  const items = [];
  if ($('#ev-location').value.trim()) items.push('地点');
  const type = $('#ev-type').value;
  if (type && type !== 'work') items.push(TYPE_LABEL[type] || '类型');
  if ($('#ev-description').value.trim()) items.push('描述');
  if ($('#ev-important').checked) items.push('重要');
  if ($('#ev-urgent').checked) items.push('紧急');
  if ($('#ev-allday').checked) items.push('全天');
  return items;
}

function refreshEventMoreSummary() {
  const items = eventMoreSummary();
  const count = $('#ev-more-count');
  count.textContent = items.join(' · ');
  count.hidden = items.length === 0;
}

function setEventMoreOpen(open) {
  const isOpen = !!open;
  if (!isOpen) closeMosaicSelects();
  $('#ev-more-panel').hidden = !isOpen;
  $('#ev-more-toggle').setAttribute('aria-expanded', String(isOpen));
}

function openEventModal(dateStr, eventId) {
  rememberModalFocus('event-modal');
  closeMosaicSelects();
  closeCalDayPop();
  state.conflictCache = [];
  // 点开的是重复日程的某一次 → 编辑的是整条系列（主记录）
  const clicked = eventId ? state.events.find((e) => e.id === eventId) : null;
  const ev = clicked && clicked.seriesId ? (state.series.find((m) => m.id === clicked.seriesId) || clicked) : clicked;
  state.editingEventId = ev ? ev.id : null;

  $('#event-modal-title').textContent = ev ? (ev.repeat ? '编辑重复日程' : '编辑事件') : '新建事件';
  $('#event-modal-kicker').textContent = ev ? 'EDIT EVENT' : 'NEW EVENT';
  $('#ev-title').value = ev ? ev.title : '';
  $('#ev-description').value = ev ? (ev.description || '') : '';
  $('#ev-location').value = ev ? (ev.location || '') : '';
  $('#ev-type').value = ev ? ev.type : lastEventType();
  syncMosaicSelect('ev-type');
  $('#ev-important').checked = ev ? ev.important : false;
  $('#ev-urgent').checked = ev ? ev.urgent : false;
  $('#ev-allday').checked = ev ? ev.allDay : false;
  // 更多选项：新建默认收起；编辑已有事件且带可选内容时自动展开，避免漏看已存信息
  refreshEventMoreSummary();
  setEventMoreOpen(!!ev && eventMoreSummary().length > 0);

  // 默认时间：开始取「下一个整点且不早于 now+30min」，结束 = 开始 + 1h（跨天由 Date 进位）
  const baseDate = dateStr || todayStr();
  if (ev) {
    $('#ev-start').value = ev.start.slice(0, 16);
    $('#ev-end').value = ev.end.slice(0, 16);
  } else {
    let start;
    if (baseDate === todayStr()) {
      // 向上取整到整点（不早于 now+30min），跨午夜自然落到次日 00:00 / 01:00
      start = new Date(Math.ceil((Date.now() + 30 * 60000) / 3600000) * 3600000);
    } else {
      const [y, m, d] = baseDate.split('-').map(Number);
      start = new Date(y, m - 1, d, 9, 0, 0, 0);
    }
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    $('#ev-start').value = `${fmtDate(start)}T${pad(start.getHours())}:${pad(start.getMinutes())}`;
    $('#ev-end').value = `${fmtDate(end)}T${pad(end.getHours())}:${pad(end.getMinutes())}`;
  }

  initRepeatFields(ev);
  syncMosaicSelect('ev-repeat');
  initEventReminderFields(ev);
  $('#ev-conflicts').hidden = true;
  $('#btn-delete-event').hidden = !ev;
  $('#event-modal').hidden = false;
  $('#ev-title').focus();
}

function closeModal(id, restoreFocus = true) {
  closeMosaicSelects();
  const modal = $(`#${id}`);
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  const back = modalReturnFocus.get(id) || null;
  modalReturnFocus.delete(id);
  if (!restoreFocus) return;
  if (back && back.isConnected && !back.closest('[hidden]') && back.getClientRects().length > 0) {
    back.focus({ preventScroll: true });
    return;
  }
  const fallback = id === 'event-modal' ? $('#btn-add-event')
    : (id === 'goal-modal' || id === 'milestone-modal') ? $('#btn-add-goal') : null;
  if (fallback) fallback.focus({ preventScroll: true });
}

async function checkConflicts() {
  const start = $('#ev-start').value;
  const end = $('#ev-end').value;
  if (!start || !end) return;
  // 前端本地预检（后端保存时仍会再检测）
  const conflicts = state.events.filter((e) => {
    if (e.id === state.editingEventId) return false;
    // 正在编辑的重复日程：它自己展开出的各次不算冲突
    if (state.editingEventId && e.seriesId === state.editingEventId) return false;
    if (e.completed) return false;
    return start < e.end && e.start < end;
  });
  state.conflictCache = conflicts;
  const box = $('#ev-conflicts');
  if (conflicts.length) {
    box.innerHTML = `<b>⚠ 与以下 ${conflicts.length} 个日程冲突：</b>` +
      conflicts.map((c) => `· ${escapeHtml(c.title)}（${c.start.slice(0, 16)} → ${c.end.slice(0, 16)}）`).join('<br>');
    box.hidden = false;
  } else {
    box.hidden = true;
  }
}

async function saveEvent() {
  const multi = isMultiDayForm();
  const repeat = getRepeatFromForm();
  const body = {
    title: $('#ev-title').value,
    description: $('#ev-description').value,
    start: $('#ev-start').value,
    end: $('#ev-end').value,
    allDay: $('#ev-allday').checked,
    location: $('#ev-location').value,
    type: $('#ev-type').value,
    important: $('#ev-important').checked,
    urgent: $('#ev-urgent').checked,
    repeat,
    reminderEnabled: multi ? false : isTrackEnabled('single'),
    reminderMinutes: multi ? getTrackLeadMinutes('start') : getTrackLeadMinutes('single'),
  };
  if (multi) {
    body.reminderTracks = {
      start: { enabled: isTrackEnabled('start'), minutes: getTrackLeadMinutes('start') },
      due: { enabled: isTrackEnabled('due'), minutes: getTrackLeadMinutes('due') },
    };
  }
  const anyRemind = multi ? (body.reminderTracks.start.enabled || body.reminderTracks.due.enabled) : body.reminderEnabled;
  if (!body.title.trim()) { toast('请填写标题'); return; }
  if (!body.start || !body.end) { toast('请填写起止时间'); return; }
  if (body.end <= body.start) { toast('结束时间需晚于开始时间'); return; }
  if (repeat && multi) { toast('重复日程暂只支持单日事件'); return; }
  if (repeat && repeat.freq === 'weekly' && (!repeat.weekdays || !repeat.weekdays.length)) { toast('请选择每周重复的星期'); return; }
  if (repeat && repeat.until && repeat.until < body.start.slice(0, 10)) { toast('重复截止日不能早于开始日期'); return; }
  try { localStorage.setItem(EVENT_TYPE_KEY, body.type); } catch (_) {}
  saveUiPref({ lastEventType: body.type });

  try {
    if (state.editingEventId) {
      const r = await api('PUT', '/events/' + state.editingEventId, body);
      if (r.conflicts && r.conflicts.length) toast(`已保存，但与 ${r.conflicts.length} 个日程冲突`);
      else toast(anyRemind ? '已更新 · 闹钟已排好' : '已更新');
    } else {
      const r = await api('POST', '/events', body);
      if (r.conflicts && r.conflicts.length) toast(`已创建，检测到 ${r.conflicts.length} 个时间冲突`);
      else toast(anyRemind ? '已创建 · 闹钟已设好' : '已创建');
    }
    await refresh();
    closeModal('event-modal');
    checkReminders();
  } catch (e) { toast(e.message); }
}

export { EVENT_TYPE_KEY, lastEventType, eventMoreSummary, refreshEventMoreSummary, setEventMoreOpen, openEventModal, rememberModalFocus, closeModal, checkConflicts, saveEvent };

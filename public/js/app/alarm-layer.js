// Mosaic · 页内闹钟浮层（浏览器模式）、提醒轮询与队列
import { isAlarmSoundOn, setAlarmAudible, setAlarmSound, startAlarmChime, stopAlarmChime } from '../shared/audio.js';
import { OPTION_COLOR, REMINDER_LEAD_DEFAULT, SNOOZE_DEFAULT, SNOOZE_MAX, TYPE_COLOR, TYPE_LABEL, clampLeadMin, clampSnoozeMin, escapeHtml, fmtTime, formatLeadBare, formatLeadCn } from '../shared/util.js';
import { refresh } from './bind.js';
import { $, $$, api, eventOnDate, isDeferredOn, state, toast, todayStr } from './core.js';
import { getTrackLeadMinutes, isMultiDayForm, isTrackEnabled, normalizeTrackInputs, refreshMasterRemindUI, remindCustomOpen, remindOpenTrack, setRemindTrackOpen, setTrackEnabledUI, setTrackLeadUI, syncReminderModeUI, syncTrackUI } from './reminder-form.js';
import { closeMosaicSelects } from './select.js';
import { renderToday } from './today.js';

// 页内浮层打开时才允许出声（与共享音频模块的轻响轮次检查配合）
setAlarmAudible(() => {
  const layer = document.getElementById('alarm-modal');
  return !!(layer && !layer.hidden);
});

function syncSoundBtnUI() {
  const btn = $('#alarm-sound-btn');
  if (!btn) return;
  const on = isAlarmSoundOn();
  btn.setAttribute('aria-pressed', String(on));
  $('#alarm-sound-label').textContent = on ? '轻响开' : '已静音';
}

let currentAlarm = null;

let alarmQueue = [];

let alarmBusy = false;

const seenAlarmKeys = new Map();

let reminderEngineStarted = false;

function renderAlarmQuest() {
  const t = todayStr();
  const todayAll = state.events.filter((e) => !e.achievementKind && eventOnDate(e, t) && !isDeferredOn(e, t));
  const total = todayAll.length;
  const done = todayAll.filter((e) => e.completed).length;
  const slots = total > 0 ? Math.min(6, total) : 3;
  const lit = total > 0 ? Math.round((done / total) * slots) : 0;
  let html = '';
  for (let i = 0; i < slots; i++) {
    const cls = i < lit ? 'on' : (i === lit ? 'next' : '');
    html += `<i class="${cls}"></i>`;
  }
  $('#alarm-quest-bricks').innerHTML = html;
  $('#alarm-quest-text').textContent = `${done} / ${total}`;
}

function updateAlarmQueuePill() {
  const pill = $('#alarm-queue-pill');
  const extra = currentAlarm && !currentAlarm.preview ? alarmQueue.length : 0;
  pill.hidden = extra === 0;
  pill.textContent = extra > 0 ? `还有 ${extra} 个` : '';
}

function syncSnoozeUI() {
  const input = $('#alarm-snooze-min');
  const raw = input.value.trim();
  const n = Number(raw);
  const isBlank = raw === '';
  const validNum = !isBlank && Number.isFinite(n) && n > 0 && n <= SNOOZE_MAX && Number.isInteger(n);
  let effMin = SNOOZE_DEFAULT;
  let warn = false;

  if (isBlank || validNum) {
    effMin = isBlank ? SNOOZE_DEFAULT : n;
  } else {
    effMin = clampSnoozeMin(n);
    warn = true;
  }

  input.setAttribute('aria-invalid', String(warn));
  $$('#alarm-snooze-presets .snooze-chip').forEach((btn) => {
    const match = !warn && Number(btn.dataset.min) === effMin;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-pressed', String(match));
  });
  const hintEl = $('#alarm-snooze-hint');
  hintEl.textContent = warn ? `范围 1–${SNOOZE_MAX} 分钟` : '';
  hintEl.hidden = !warn;
  hintEl.classList.toggle('warn', warn);
  $('#alarm-snooze-btn').textContent = `${effMin} 分钟后提醒我`;
  return effMin;
}

function alarmLeadPillText(item, preview) {
  const lead = clampLeadMin(item.reminderMinutes, REMINDER_LEAD_DEFAULT);
  const count = Number(item.reminderCount || 1);
  if (!preview && count > 1) return '稍后提醒';
  if (item.track === 'start') return lead === 0 ? '开始准时提醒' : `开始前 ${formatLeadBare(lead)}`;
  if (item.track === 'due') return lead === 0 ? '截止时间到' : `截止前 ${formatLeadBare(lead)}`;
  return lead === 0 ? '准时提醒' : formatLeadCn(lead);
}

function alarmTimeChipText(item) {
  const s = item.start || '', e = item.end || '';
  if (item.track === 'due' && e) {
    const sameDay = !s || s.slice(0, 10) === e.slice(0, 10);
    const dPart = sameDay || e.slice(0, 10) === todayStr() ? '' : `${e.slice(5, 10)} `;
    return `截止 ${dPart}${item.allDay ? '全天' : fmtTime(e)}`;
  }
  if (item.track === 'start' && s) {
    const crossDay = e && e.slice(0, 10) !== s.slice(0, 10);
    const dPart = crossDay && s.slice(0, 10) !== todayStr() ? `${s.slice(5, 10)} ` : '';
    return `${item.allDay ? '全天开始' : '开始'} ${dPart}${item.allDay ? '' : fmtTime(s)}`.trim();
  }
  return item.allDay ? '全天日程' : (s ? (fmtTime(s) + (e ? ' – ' + fmtTime(e) : '')) : '未设置时间');
}

function openAlarmLayer(item, opts = {}) {
  const preview = !!opts.preview;
  const layer = $('#alarm-modal');
  const alreadyOpen = !layer.hidden && currentAlarm;
  const returnFocus = alreadyOpen ? currentAlarm.returnFocus : (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  closeMosaicSelects();
  // 若成就浮层也在展示，不销毁它，只在闹钟之上叠放；闹钟关闭后焦点逻辑自然回到闹钟触发前
  currentAlarm = {
    id: item.id,
    itemKey: item.reminderKey || item.id,
    key: preview ? 'preview' : `${item.reminderKey || item.id}:${item.reminderLastFiredAt || ''}`,
    preview,
    data: item,
    returnFocus,
  };

  const lead = clampLeadMin(item.reminderMinutes, REMINDER_LEAD_DEFAULT);
  const count = Number(item.reminderCount || 1);
  $('#alarm-eyebrow').textContent = preview ? '闹钟预览 · PREVIEW' : '时光补给 · TIME CHECKPOINT';
  $('#alarm-lead-pill').textContent = alarmLeadPillText(item, preview);

  const titleEl = $('#alarm-title');
  titleEl.textContent = item.title || '日程小事';
  titleEl.title = item.title || '';

  const s = item.start || '';
  const e = item.end || '';
  const timeStr = alarmTimeChipText(item);
  const typeColor = OPTION_COLOR[item.type] || TYPE_COLOR[item.type] || '#a8b0bf';
  const typeLabel = TYPE_LABEL[item.type] || '其他';
  $('#alarm-meta').innerHTML =
    `<span class="alarm-time-chip">${escapeHtml(timeStr)}</span>` +
    `<span class="alarm-type-chip" style="--opt:${typeColor}">${escapeHtml(typeLabel)}</span>` +
    (item.location ? `<span class="alarm-loc-text">· ${escapeHtml(item.location)}</span>` : '');

  // 稍后分钟数：默认 10 分钟；若该事件之前调过稍后，则沿用上次选择，最多 24h（1440 分钟）
  const snoozeInit = Number.isInteger(Number(item.reminderSnoozeMin)) && Number(item.reminderSnoozeMin) >= 1 && Number(item.reminderSnoozeMin) <= SNOOZE_MAX
    ? Number(item.reminderSnoozeMin)
    : SNOOZE_DEFAULT;
  $('#alarm-snooze-min').value = snoozeInit;

  $('#alarm-done-btn').hidden = preview;
  $('#alarm-modal').classList.toggle('is-preview', preview);

  renderAlarmQuest();
  updateAlarmQueuePill();
  syncSnoozeUI();
  syncSoundBtnUI();

  layer.hidden = false;
  document.body.classList.add('alarm-open');
  // 输入框聚焦主按钮（回车 = 默认 10 分钟后再提醒，温和默认项）
  const focusTarget = $('#alarm-snooze-btn');
  if (focusTarget) focusTarget.focus({ preventScroll: true });

  startAlarmChime();
}

function closeAlarmLayer(opts = {}) {
  const layer = $('#alarm-modal');
  if (layer.hidden) return;
  stopAlarmChime();
  layer.hidden = true;
  layer.classList.remove('is-preview');
  document.body.classList.remove('alarm-open');
  const back = currentAlarm ? currentAlarm.returnFocus : null;
  currentAlarm = null;
  if (opts.restoreFocus !== false && back && back.isConnected && typeof back.focus === 'function') {
    try { back.focus({ preventScroll: true }); } catch (_) {}
  }
  if (opts.pump !== false && !alarmBusy) {
    alarmQueueActionTimer = setTimeout(() => pumpAlarmQueue(), 360);
  }
}

let alarmQueueActionTimer = null;

function pumpAlarmQueue() {
  if (alarmBusy) return;
  if (currentAlarm) { updateAlarmQueuePill(); return; }
  const next = alarmQueue.shift();
  if (next) openAlarmLayer(next, { preview: false });
  updateAlarmQueuePill();
}

async function stopAlarmFromPopup() {
  if (!currentAlarm || alarmBusy) return;
  const cur = currentAlarm;
  if (cur.preview) {
    closeAlarmLayer({ pump: false });
    return;
  }
  alarmBusy = true;
  clearTimeout(alarmQueueActionTimer);
  stopAlarmChime();
  try {
    await api('POST', '/events/' + cur.id + '/reminder', { action: 'stop', track: (cur.data && cur.data.track) || undefined });
    // 当前已停止的实例加入已见集合，避免慢请求期间重排进队列
    seenAlarmKeys.set(cur.key, Date.now());
    alarmQueue = alarmQueue.filter((q) => q.key !== cur.key);
    closeAlarmLayer({ pump: false, restoreFocus: true });
    toast('已停止该事件的提醒');
    await refresh();
  } catch (err) {
    toast(err.message || '操作失败，请再试一次');
  } finally {
    alarmBusy = false;
    pumpAlarmQueue();
    checkReminders();
  }
}

async function snoozeAlarmFromPopup() {
  if (!currentAlarm || alarmBusy) return;
  const cur = currentAlarm;
  const min = syncSnoozeUI();
  $('#alarm-snooze-min').value = min;
  if (cur.preview) {
    closeAlarmLayer({ pump: false });
    return;
  }
  alarmBusy = true;
  clearTimeout(alarmQueueActionTimer);
  stopAlarmChime();
  try {
    await api('POST', '/events/' + cur.id + '/reminder', { action: 'snooze', minutes: min, track: (cur.data && cur.data.track) || undefined });
    seenAlarmKeys.set(cur.key, Date.now());
    alarmQueue = alarmQueue.filter((q) => q.key !== cur.key);
    closeAlarmLayer({ pump: false, restoreFocus: true });
    toast(`${min} 分钟后提醒`);
    await refresh();
  } catch (err) {
    toast(err.message || '操作失败，请再试一次');
  } finally {
    alarmBusy = false;
    pumpAlarmQueue();
  }
}

async function completeAlarmEventFromPopup() {
  if (!currentAlarm || currentAlarm.preview || alarmBusy) return;
  const cur = currentAlarm;
  alarmBusy = true;
  clearTimeout(alarmQueueActionTimer);
  stopAlarmChime();
  try {
    await api('PATCH', '/events/' + cur.id + '/complete', { completed: true });
    seenAlarmKeys.set(cur.key, Date.now());
    alarmQueue = alarmQueue.filter((q) => q.key !== cur.key);
    closeAlarmLayer({ pump: false, restoreFocus: true });
    toast('已点亮一块拼图');
    await refresh();
  } catch (err) {
    toast(err.message || '操作失败，请再试一次');
  } finally {
    alarmBusy = false;
    pumpAlarmQueue();
    checkReminders();
  }
}

// 全天勾选已从界面移除：预览沿用被编辑事件原来的全天值（新建事件为 false）
function editingEventAllDay() {
  if (!state.editingEventId) return false;
  const ev = state.events.find((e) => e.id === state.editingEventId)
    || (state.series || []).find((m) => m.id === state.editingEventId);
  return !!(ev && ev.allDay);
}

function openAlarmPreviewFromModal(trackKind = 'single') {
  const start = $('#ev-start').value;
  const end = $('#ev-end').value;
  const kind = trackKind === 'start' || trackKind === 'due' ? trackKind : 'single';
  openAlarmLayer({
    id: '__preview__',
    title: $('#ev-title').value.trim() || '一杯热咖啡，慢慢进入状态',
    start,
    end,
    allDay: editingEventAllDay(),
    location: $('#ev-location').value.trim(),
    type: $('#ev-type').value,
    track: kind === 'single' ? null : kind,
    reminderMinutes: getTrackLeadMinutes(kind),
    reminderSnoozeMin: SNOOZE_DEFAULT,
    reminderCount: 1,
  }, { preview: true });
}

async function checkReminders() {
  if (alarmBusy) return;
  let data;
  try {
    data = await api('GET', '/reminders');
  } catch (_) {
    return; // 本地服务未就绪或正在重启时，下一轮自动重试
  }
  if (!data || !Array.isArray(data.active)) return;
  if (alarmBusy) return; // 请求期间用户点击了按钮

  // Electron 桌面端：真实到点提醒由主进程「屏幕右上角独立置顶悬浮窗」统一弹出，主窗口只刷新徽标与列表；
  // 浏览器打开时（无 mosaicHost）仍使用页内 #alarm-modal 队列弹窗；预览闹钟两条路径共用浮层不受影响。
  const isDesktopHost = !!(window.mosaicHost && window.mosaicHost.isDesktop);

  if (!isDesktopHost) {
    const remId = (x) => x.reminderKey || x.id;
    const activeMap = new Map(data.active.map((a) => [remId(a), a]));
    const nowMs = Date.now();
    for (const [k, ts] of seenAlarmKeys) {
      if (nowMs - ts > 12 * 3600000) seenAlarmKeys.delete(k);
    }

    // 已在展示的弹窗若已在别处停止 / 完成 / 删除，自动收起
    if (currentAlarm && !currentAlarm.preview && !activeMap.has(currentAlarm.itemKey)) {
      alarmQueue = alarmQueue.filter((q) => activeMap.has(remId(q)));
      closeAlarmLayer({ restoreFocus: true, pump: true });
    }

    // 清理队列里已失效的项
    alarmQueue = alarmQueue.filter((q) => activeMap.has(remId(q)));

    for (const item of data.active) {
      const key = `${remId(item)}:${item.reminderLastFiredAt || ''}`;
      if (currentAlarm && !currentAlarm.preview && currentAlarm.itemKey === remId(item)) {
        currentAlarm.data = item; // 只更新引用，不动用户正在改的分钟输入，也不重播音效
        continue;
      }
      const existingIdx = alarmQueue.findIndex((q) => q.key === key);
      if (existingIdx >= 0) { alarmQueue[existingIdx] = { key, ...item }; continue; }
      if (seenAlarmKeys.has(key)) continue;
      seenAlarmKeys.set(key, nowMs);
      alarmQueue.push({ key, ...item });
    }

    pumpAlarmQueue();
    updateAlarmQueuePill();
  }

  // 只有提醒徽标状态真的变化时才重绘今日列表，避免每 5 秒重建 DOM 打断键盘焦点
  if (state.currentView === 'today') {
    const tk = todayStr();
    const sig = tk + '|' + state.events.filter((e) => eventOnDate(e, tk))
      .map((e) => e.id + ':' + (e.reminderEnabled ? 1 : 0) + ':' + (e.reminderStatus || '') +
        ':d' + (Array.isArray(e.deferredDates) ? e.deferredDates.join(',') : '') +
        (e.reminderTracks ? ':t' + ['start', 'due'].map((k) => {
          const t = e.reminderTracks[k];
          return t ? `${t.enabled ? 1 : 0}${t.status || ''}` : '';
        }).join(',') : ''))
      .join('|');
    if (sig !== lastTodayRemSig) { lastTodayRemSig = sig; renderToday(); }
  }
}

let lastTodayRemSig = '';

function bindReminderControls() {
  // 事件弹窗：开关、预设砖、小时分钟输入、时刻联动、预览
  $('#ev-remind-enabled').addEventListener('click', () => {
    if (isMultiDayForm()) {
      const sOn = isTrackEnabled('start'), dOn = isTrackEnabled('due');
      if (sOn || dOn) { setTrackEnabledUI('start', false); setTrackEnabledUI('due', false); }
      else setTrackEnabledUI('start', true);
      refreshMasterRemindUI();
    } else {
      setTrackEnabledUI('single', !isTrackEnabled('single'));
    }
  });
  ['start', 'due'].forEach((kind) => {
    $('#ev-' + kind + '-remind-enabled').addEventListener('click', () => {
      setTrackEnabledUI(kind, !isTrackEnabled(kind));
      refreshMasterRemindUI();
    });
  });
  $('#ev-remind').addEventListener('click', (e) => {
    const chip = e.target.closest('.remind-chip');
    if (chip) {
      const kind = chip.closest('#ev-start-remind-body') ? 'start' : (chip.closest('#ev-due-remind-body') ? 'due' : 'single');
      setTrackLeadUI(kind, Number(chip.dataset.lead));
      return;
    }
    // 跨天轨道摘要行：点标题展开 / 收起；轨道未开启时点它 = 开启并展开
    const rtToggle = e.target.closest('.rt-toggle');
    if (rtToggle) {
      const kind = rtToggle.id.startsWith('ev-start-remind') ? 'start' : 'due';
      if (!isTrackEnabled(kind)) setTrackEnabledUI(kind, true);
      else setRemindTrackOpen(remindOpenTrack === kind ? null : kind);
      return;
    }
    // 自定义小时 / 分钟按需展开
    const customBtn = e.target.closest('.remind-custom-toggle');
    if (customBtn) {
      const kind = customBtn.dataset.customTrack || 'single';
      remindCustomOpen[kind] = !remindCustomOpen[kind];
      syncTrackUI(kind);
      return;
    }
    const prev = e.target.closest('[data-preview-track]');
    if (prev) openAlarmPreviewFromModal(prev.dataset.previewTrack || 'single');
  });
  $$('#ev-remind .remind-num').forEach((input) => {
    const kind = input.id.startsWith('ev-start-remind') ? 'start' : (input.id.startsWith('ev-due-remind') ? 'due' : 'single');
    input.addEventListener('input', () => syncTrackUI(kind));
    input.addEventListener('change', () => { normalizeTrackInputs(kind); syncTrackUI(kind); });
  });
  ['#ev-start', '#ev-end'].forEach((sel) => {
    const onTimeEdit = () => {
      syncReminderModeUI(false);
      syncTrackUI('single');
      syncTrackUI('start');
      syncTrackUI('due');
    };
    $(sel).addEventListener('input', onTimeEdit);
    $(sel).addEventListener('change', onTimeEdit);
  });

  // 闹钟弹窗按钮与交互
  $('#alarm-stop-btn').addEventListener('click', stopAlarmFromPopup);
  $('#alarm-close').addEventListener('click', stopAlarmFromPopup);
  $('#alarm-snooze-btn').addEventListener('click', snoozeAlarmFromPopup);
  $('#alarm-done-btn').addEventListener('click', completeAlarmEventFromPopup);

  // 点遮罩 = 停止本次（明确不玩「藏起来的关闭」），预览模式点遮罩仅关闭预览
  $('#alarm-modal').addEventListener('click', (e) => {
    if (e.target === $('#alarm-modal')) stopAlarmFromPopup();
  });

  $('#alarm-sound-btn').addEventListener('click', () => {
    const on = setAlarmSound(!isAlarmSoundOn());
    syncSoundBtnUI();
    if (on) startAlarmChime();
  });

  $$('#alarm-snooze-presets .snooze-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('#alarm-snooze-min').value = btn.dataset.min;
      syncSnoozeUI();
    });
  });
  $('#alarm-snooze-dec').addEventListener('click', () => {
    const cur = clampSnoozeMin($('#alarm-snooze-min').value);
    $('#alarm-snooze-min').value = Math.max(1, cur - 5);
    syncSnoozeUI();
  });
  $('#alarm-snooze-inc').addEventListener('click', () => {
    const cur = clampSnoozeMin($('#alarm-snooze-min').value);
    $('#alarm-snooze-min').value = Math.min(SNOOZE_MAX, cur + 5);
    syncSnoozeUI();
  });
  $('#alarm-snooze-min').addEventListener('input', syncSnoozeUI);
  $('#alarm-snooze-min').addEventListener('change', () => {
    const raw = $('#alarm-snooze-min').value.trim();
    $('#alarm-snooze-min').value = raw === '' ? SNOOZE_DEFAULT : clampSnoozeMin(raw);
    syncSnoozeUI();
  });
  $('#alarm-snooze-min').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      snoozeAlarmFromPopup();
    }
  });

  // 闹钟弹窗 Tab 焦点锁定（包含所有可见的按钮与输入框）
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || $('#alarm-modal').hidden) return;
    const list = Array.from($('#alarm-modal').querySelectorAll('button, input'))
      .filter((el) => !el.disabled && !el.hidden && el.getClientRects().length > 0 && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || !$('#alarm-modal').contains(document.activeElement))) {
      e.preventDefault(); last.focus({ preventScroll: true });
    } else if (!e.shiftKey && (document.activeElement === last || !$('#alarm-modal').contains(document.activeElement))) {
      e.preventDefault(); first.focus({ preventScroll: true });
    }
  });
}

function startReminderEngine() {
  if (reminderEngineStarted) return;
  reminderEngineStarted = true;
  syncSoundBtnUI();
  if (window.mosaicHost && typeof window.mosaicHost.onRemindersChanged === 'function') {
    window.mosaicHost.onRemindersChanged(() => {
      refresh().then(() => checkReminders()).catch(() => {});
    });
  }
  checkReminders();
  setInterval(checkReminders, 5000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkReminders();
  });
  window.addEventListener('focus', () => checkReminders());
}

export { syncSoundBtnUI, currentAlarm, alarmQueue, alarmBusy, seenAlarmKeys, reminderEngineStarted, renderAlarmQuest, updateAlarmQueuePill, syncSnoozeUI, alarmLeadPillText, alarmTimeChipText, openAlarmLayer, closeAlarmLayer, alarmQueueActionTimer, pumpAlarmQueue, stopAlarmFromPopup, snoozeAlarmFromPopup, completeAlarmEventFromPopup, openAlarmPreviewFromModal, checkReminders, lastTodayRemSig, bindReminderControls, startReminderEngine };

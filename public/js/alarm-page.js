// Mosaic 屏幕右上角像素闹钟悬浮窗脚本（独立窗口 / 浏览器回退双模式，ES module）
import { ALARM_SOUND_KEY, ALARM_VOLUME_KEY, applyAlarmVolumeLive, isAlarmSoundOn, setAlarmAudible, setAlarmSound, startAlarmChime, stopAlarmChime } from './shared/audio.js';
import { mountSprite } from './shared/sprite.js';
import { OPTION_COLOR, SNOOZE_DEFAULT, SNOOZE_MAX, TYPE_COLOR, TYPE_LABEL, clampLeadMin, clampSnoozeMin, escapeHtml, fmtTime, formatLeadBare, formatLeadCn } from './shared/util.js';

mountSprite();

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

// 共享音频模块的轻响轮次检查：悬浮窗还有待播提醒时才出声
setAlarmAudible(() => visibleItems().length > 0);

function syncSoundBtnUI() {
  const on = isAlarmSoundOn();
  $('#alarm-sound-btn').setAttribute('aria-pressed', String(on));
  $('#alarm-sound-label').textContent = on ? '轻响开' : '已静音';
}

// ---------- 队列与渲染 ----------
let serverItems = [];
let todayQuest = { done: 0, total: 0 };
let currentKey = null;
let busy = false;
const dismissed = new Map(); // 本地已处理项的短暂抑制，避免并发轮询瞬间回闪

function itemKey(it) {
  return `${it.reminderKey || it.id}:${it.reminderLastFiredAt || it.reminderNextAt || ''}`;
}

function visibleItems() {
  const now = Date.now();
  for (const [k, ts] of dismissed) {
    if (now - ts > 15000) dismissed.delete(k);
  }
  return serverItems.filter((it) => !dismissed.has(itemKey(it)));
}

function renderAlarmQuest() {
  const total = Math.max(0, Number(todayQuest && todayQuest.total) || 0);
  const done = Math.max(0, Number(todayQuest && todayQuest.done) || 0);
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

function updateAlarmQueuePill(extra) {
  const pill = $('#alarm-queue-pill');
  pill.hidden = extra <= 0;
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

function renderCurrent(items) {
  const item = items[0];
  const key = itemKey(item);
  const isNewItem = key !== currentKey;
  currentKey = key;

  const lead = clampLeadMin(item.reminderMinutes, 10);
  const count = Number(item.reminderCount || 1);
  let pill;
  if (count > 1) pill = '稍后提醒';
  else if (item.track === 'start') pill = lead === 0 ? '开始准时提醒' : `开始前 ${formatLeadBare(lead)}`;
  else if (item.track === 'due') pill = lead === 0 ? '截止时间到' : `截止前 ${formatLeadBare(lead)}`;
  else pill = lead === 0 ? '准时提醒' : formatLeadCn(lead);
  $('#alarm-lead-pill').textContent = pill;

  const titleEl = $('#alarm-title');
  titleEl.textContent = item.title || '日程小事';
  titleEl.title = item.title || '';

  const s = item.start || '';
  const e = item.end || '';
  let timeStr = item.allDay ? '全天日程' : (s ? (fmtTime(s) + (e ? ' – ' + fmtTime(e) : '')) : '未设置时间');
  if (item.track === 'due' && e) {
    const dPart = (s && s.slice(0, 10) === e.slice(0, 10)) ? '' : `${e.slice(5, 10)} `;
    timeStr = `截止 ${dPart}${item.allDay ? '全天' : fmtTime(e)}`;
  } else if (item.track === 'start' && s && e && e.slice(0, 10) !== s.slice(0, 10)) {
    timeStr = `开始 ${s.slice(5, 10)} ${item.allDay ? '全天' : fmtTime(s)}`;
  }
  const typeColor = OPTION_COLOR[item.type] || TYPE_COLOR[item.type] || '#a8b0bf';
  const typeLabel = TYPE_LABEL[item.type] || '其他';
  $('#alarm-meta').innerHTML =
    `<span class="alarm-time-chip">${escapeHtml(timeStr)}</span>` +
    `<span class="alarm-type-chip" style="--opt:${escapeHtml(typeColor)}">${escapeHtml(typeLabel)}</span>` +
    (item.location ? `<span class="alarm-loc-text">· ${escapeHtml(item.location)}</span>` : '');

  if (isNewItem) {
    const snoozeInit = Number.isInteger(Number(item.reminderSnoozeMin)) && Number(item.reminderSnoozeMin) >= 1 && Number(item.reminderSnoozeMin) <= SNOOZE_MAX
      ? Number(item.reminderSnoozeMin)
      : SNOOZE_DEFAULT;
    $('#alarm-snooze-min').value = snoozeInit;
  }

  renderAlarmQuest();
  updateAlarmQueuePill(items.length - 1);
  syncSnoozeUI();
  syncSoundBtnUI();

  if (isNewItem) {
    setActionError('');
    startAlarmChime();
    const focusTarget = $('#alarm-snooze-btn');
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }
  scheduleReportHeight();
}

function applyPayload(payload) {
  serverItems = payload && Array.isArray(payload.active) ? payload.active : [];
  if (payload && payload.todayQuest) todayQuest = payload.todayQuest;
  const items = visibleItems();
  if (!items.length) {
    if (currentKey !== null) {
      currentKey = null;
      stopAlarmChime();
    }
    return;
  }
  renderCurrent(items);
}

function clearEverything() {
  serverItems = [];
  currentKey = null;
  stopAlarmChime();
}

// 动作失败的可见提示（闹钟窗口里没有别的地方能告诉用户「这一下没生效」）
function setActionError(msg) {
  const el = $('#alarm-error');
  if (!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
  if (msg) scheduleReportHeight();
}

// ---------- 动作：停止 / 稍后提醒 / 点亮这块拼图（绝不静默失败） ----------
function notifyAction() {
  if (window.mosaicHost && typeof window.mosaicHost.notifyPopupAction === 'function') {
    window.mosaicHost.notifyPopupAction();
  } else {
    setTimeout(pollLocal, 60);
  }
}

async function doAction(kind) {
  if (busy) return;
  const item = visibleItems()[0];
  if (!item) return;

  if (kind === 'snooze') {
    const raw = $('#alarm-snooze-min').value.trim();
    const n = Number(raw);
    if (raw === '' || !Number.isInteger(n) || n < 1 || n > SNOOZE_MAX) {
      syncSnoozeUI();
      $('#alarm-snooze-min').focus({ preventScroll: true });
      return;
    }
  }

  busy = true;
  setActionError('');
  try {
    let url, method, body;
    if (kind === 'snooze') {
      url = `/api/events/${encodeURIComponent(item.id)}/reminder`;
      method = 'POST';
      body = { action: 'snooze', minutes: Number($('#alarm-snooze-min').value), track: item.track || undefined };
    } else if (kind === 'done') {
      url = `/api/events/${encodeURIComponent(item.id)}/complete`;
      method = 'PATCH';
      body = { completed: true };
    } else {
      url = `/api/events/${encodeURIComponent(item.id)}/reminder`;
      method = 'POST';
      body = { action: 'stop', track: item.track || undefined };
    }
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let detail = '';
      try { const e = await res.json(); if (e && e.error) detail = String(e.error); } catch (_) {}
      throw new Error(detail || `HTTP ${res.status}`);
    }

    dismissed.set(itemKey(item), Date.now());
    serverItems = serverItems.filter((x) => itemKey(x) !== itemKey(item));
    const next = visibleItems();
    if (next.length) {
      renderCurrent(next); // 下一条作为新项渲染，自动重置稍后分钟并轻响
    } else {
      currentKey = null;
      stopAlarmChime();
    }
    notifyAction();
  } catch (err) {
    console.error('[mosaic alarm] 操作失败:', err);
    const detail = err && err.message ? String(err.message) : '';
    setActionError(detail && !/^HTTP /.test(detail) ? `操作没有生效：${detail}` : '操作没有生效，请再试一次');
  } finally {
    busy = false;
  }
}

// ---------- 高度自适应与按键 ----------
let resizeRaf = 0;
function reportHeight() {
  if (!window.mosaicHost || typeof window.mosaicHost.reportPopupHeight !== 'function') return;
  const card = $('#alarm-card');
  if (!card || !visibleItems().length) return;
  const h = Math.ceil(card.getBoundingClientRect().height) + 24; // 上下各 12px 阴影留白
  window.mosaicHost.reportPopupHeight(h);
}
function scheduleReportHeight() {
  if (resizeRaf) return;
  resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; reportHeight(); });
}

function bindEvents() {
  $('#alarm-stop-btn').addEventListener('click', () => doAction('stop'));
  $('#alarm-close').addEventListener('click', () => doAction('stop'));
  $('#alarm-snooze-btn').addEventListener('click', () => doAction('snooze'));
  $('#alarm-done-btn').addEventListener('click', () => doAction('done'));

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
      doAction('snooze');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      doAction('stop');
      return;
    }
    if (e.key !== 'Tab') return;
    const card = $('#alarm-card');
    const list = Array.from(card.querySelectorAll('button, input'))
      .filter((el) => !el.disabled && !el.hidden && el.getClientRects().length > 0 && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || !card.contains(document.activeElement))) {
      e.preventDefault(); last.focus({ preventScroll: true });
    } else if (!e.shiftKey && (document.activeElement === last || !card.contains(document.activeElement))) {
      e.preventDefault(); first.focus({ preventScroll: true });
    }
  });

  if (window.ResizeObserver) {
    new ResizeObserver(() => scheduleReportHeight()).observe($('#alarm-card'));
  }
}

async function pollLocal() {
  try {
    const res = await fetch('/api/reminders');
    if (!res.ok) return;
    applyPayload(await res.json());
  } catch (_) {}
}

bindEvents();
syncSoundBtnUI();
syncSnoozeUI();
// 主窗口设置里改动音量 / 静音开关时，正在响铃的悬浮窗实时跟随
window.addEventListener('storage', (e) => {
  if (e.key === ALARM_VOLUME_KEY) applyAlarmVolumeLive();
  else if (e.key === ALARM_SOUND_KEY) {
    const on = setAlarmSound(e.newValue !== '0');
    syncSoundBtnUI();
    if (on) { if (visibleItems().length) startAlarmChime(); } else stopAlarmChime();
  }
});

if (window.mosaicHost && typeof window.mosaicHost.onAlarmUpdate === 'function') {
  window.mosaicHost.onAlarmUpdate((payload) => applyPayload(payload));
  window.mosaicHost.onAlarmHide(() => clearEverything());
} else {
  // 非 Electron（如直接浏览器访问 /alarm.html）时自行轮询，便于独立调试
  pollLocal();
  setInterval(pollLocal, 2000);
}

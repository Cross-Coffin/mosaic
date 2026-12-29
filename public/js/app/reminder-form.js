// Mosaic · 事件弹窗里的闹钟提醒表单（单轨 / 跨天双轨）与提醒徽标
import { REMINDER_LEAD_DEFAULT, REMINDER_LEAD_MAX, clampLeadMin, escapeHtml, formatLeadCn, formatLeadShort } from '../shared/util.js';
import { $, $$, REMINDER_LEAD_PRESETS, isMultiDayEvent, pad } from './core.js';

function fmtFireLabel(ms) {
  const d = new Date(ms);
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - dayStart) / 86400000);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (diffDays === 0) return `今天 ${hm}`;
  if (diffDays === 1) return `明天 ${hm}`;
  if (diffDays === -1) return `昨天 ${hm}`;
  if (diffDays > -7 && diffDays < 7) return `${d.getMonth() + 1}月${d.getDate()}日（周${'日一二三四五六'[d.getDay()]}） ${hm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

function singleTrackStatusText(status, nextAt, plannedMs) {
  if (status === 'ringing') return '正在响铃';
  if (status === 'scheduled' && nextAt) return `将于 ${fmtFireLabel(Number(nextAt))} 提醒`;
  if (Number.isFinite(plannedMs) && status !== 'stopped') return `计划 ${fmtFireLabel(plannedMs)} 提醒`;
  if (status === 'stopped') return '本次已停止';
  if (status === 'expired') return '提醒时刻已过';
  if (status === 'missed') return '已错过提醒';
  return '';
}

function multiArmedTracks(e) {
  if (!e || !e.reminderTracks || !isMultiDayEvent(e)) return [];
  return ['start', 'due'].filter((k) => {
    const t = e.reminderTracks[k];
    return t && t.enabled && !e.completed && (!t.status || t.status === 'scheduled' || t.status === 'ringing');
  }).map((k) => ({ key: k, t: e.reminderTracks[k] }));
}

function reminderBadgeTitle(e) {
  const armedTracks = multiArmedTracks(e);
  if (armedTracks.length) {
    return armedTracks.map(({ key, t }) => {
      const lead = clampLeadMin(t.minutes, REMINDER_LEAD_DEFAULT);
      const baseMs = new Date(key === 'start' ? e.start : e.end).getTime();
      const planned = Number.isFinite(baseMs) ? baseMs - lead * 60000 : NaN;
      const st = singleTrackStatusText(t.status, t.nextAt, planned);
      return `${key === 'start' ? '开始前' : '截止前'}：${formatLeadCn(lead)}${st ? ' · ' + st : ''}`;
    }).join(' ｜ ');
  }
  const lead = clampLeadMin(e.reminderMinutes, REMINDER_LEAD_DEFAULT);
  const startMs = new Date(e.start).getTime();
  const planned = Number.isFinite(startMs) ? startMs - lead * 60000 : NaN;
  const st = singleTrackStatusText(e.reminderStatus, e.reminderNextAt, planned);
  return `闹钟提醒：${formatLeadCn(lead)}${st ? ' · ' + st : ''}`;
}

function isReminderArmed(e) {
  if (e && e.reminderTracks && isMultiDayEvent(e)) return multiArmedTracks(e).length > 0;
  return !!(e && e.reminderEnabled && !e.completed &&
    (!e.reminderStatus || e.reminderStatus === 'scheduled' || e.reminderStatus === 'ringing'));
}

function reminderQuadBadge(e) {
  if (!isReminderArmed(e)) return '';
  const ring = e.reminderTracks
    ? multiArmedTracks(e).some((x) => x.t.status === 'ringing')
    : e.reminderStatus === 'ringing';
  return `<span class="quad-bell${ring ? ' ringing' : ''}" title="${escapeHtml(reminderBadgeTitle(e))}" aria-label="已设闹钟提醒"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-bell"/></svg></span>`;
}

function reminderTlBadge(e) {
  if (!isReminderArmed(e)) return '';
  const armedTracks = multiArmedTracks(e);
  const ring = armedTracks.length ? armedTracks.some((x) => x.t.status === 'ringing') : e.reminderStatus === 'ringing';
  const txt = ring ? '提醒中' : (armedTracks.length > 1 ? '2 个闹钟' : formatLeadShort(armedTracks.length ? armedTracks[0].t.minutes : e.reminderMinutes));
  return `<span class="tl-remind${ring ? ' ringing' : ''}" title="${escapeHtml(reminderBadgeTitle(e))}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-bell"/></svg>${escapeHtml(txt)}</span>`;
}

const TRACK_UI_CFG = {
  single: { prefix: 'ev-remind', body: '#ev-remind-single', switchSel: '#ev-remind-enabled', bodyWrapSel: '#ev-remind-body', chipsScope: '#ev-remind-single', cardSel: '#ev-remind', subSel: '#ev-remind-sub', defLead: 10 },
  start: { prefix: 'ev-start-remind', body: '#ev-start-remind-body', switchSel: '#ev-start-remind-enabled', bodyWrapSel: '#ev-start-remind-body', chipsScope: '#ev-start-remind-body', cardSel: '#ev-remind-track-start', subSel: '#ev-start-remind-sub', defLead: 10 },
  due: { prefix: 'ev-due-remind', body: '#ev-due-remind-body', switchSel: '#ev-due-remind-enabled', bodyWrapSel: '#ev-due-remind-body', chipsScope: '#ev-due-remind-body', cardSel: '#ev-remind-track-due', subSel: '#ev-due-remind-sub', defLead: 60 },
};

const remindCustomOpen = { single: false, start: false, due: false };

let remindOpenTrack = null;

function isMultiDayForm() {
  const s = $('#ev-start').value, e = $('#ev-end').value;
  return !!s && !!e && e.slice(0, 10) > s.slice(0, 10);
}

function isTrackEnabled(kind) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  return $(cfg.switchSel).getAttribute('aria-checked') === 'true';
}

function getTrackLeadMinutes(kind) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  const hRaw = Number($( `#${cfg.prefix}-hours` ).value);
  const mRaw = Number($( `#${cfg.prefix}-mins` ).value);
  const h = Number.isFinite(hRaw) ? Math.max(0, hRaw) : 0;
  const m = Number.isFinite(mRaw) ? Math.max(0, mRaw) : 0;
  return clampLeadMin(h * 60 + m, cfg.defLead);
}

function normalizeTrackInputs(kind) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  const hEl = $(`#${cfg.prefix}-hours`), mEl = $(`#${cfg.prefix}-mins`);
  let h = Number(hEl.value), m = Number(mEl.value);
  h = Number.isFinite(h) ? Math.max(0, Math.round(h)) : 0;
  m = Number.isFinite(m) ? Math.max(0, Math.round(m)) : 0;
  h += Math.floor(m / 60);
  m = m % 60;
  if (h > 72) { h = 72; m = 0; }
  hEl.value = h;
  mEl.value = m;
}

function setTrackLeadUI(kind, lead) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  const mTotal = clampLeadMin(lead, cfg.defLead);
  $(`#${cfg.prefix}-hours`).value = Math.floor(mTotal / 60);
  $(`#${cfg.prefix}-mins`).value = mTotal % 60;
  remindCustomOpen[kind] = !REMINDER_LEAD_PRESETS.includes(mTotal);
  syncTrackUI(kind);
}

function setRemindTrackOpen(kind) {
  remindOpenTrack = (kind === 'start' || kind === 'due') ? kind : null;
  ['start', 'due'].forEach((k) => {
    const open = remindOpenTrack === k && isTrackEnabled(k);
    const body = $(`#ev-${k}-remind-body`);
    const toggle = $(`#ev-${k}-remind-toggle`);
    if (body) body.hidden = !open;
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
    const track = $('#ev-remind-track-' + k);
    if (track) track.classList.toggle('is-open', open);
  });
}

function setTrackEnabledUI(kind, on) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  const enabled = !!on;
  $(cfg.switchSel).setAttribute('aria-checked', String(enabled));
  $(cfg.cardSel).classList.toggle('is-on', enabled);
  if (kind === 'single') {
    $(cfg.bodyWrapSel).hidden = !enabled;
  } else {
    // 跨天轨道：开启即展开该轨（另一轨收起），关闭则收起
    if (enabled) remindOpenTrack = kind;
    else if (remindOpenTrack === kind) remindOpenTrack = null;
    setRemindTrackOpen(remindOpenTrack);
  }
  syncTrackUI(kind);
}

function formatTrackSub(kind, lead) {
  if (lead === 0) return '准时';
  if (lead < 60) return `提前${lead}分`;
  const h = Math.floor(lead / 60), r = lead % 60;
  return r ? `提前${h}小时${r}分` : `提前${h}小时`;
}

function refreshMasterRemindUI() {
  const multi = isMultiDayForm();
  const box = $('#ev-remind');
  if (!multi) {
    const on = isTrackEnabled('single');
    $('#ev-remind-enabled').setAttribute('aria-checked', String(on));
    box.classList.toggle('is-on', on);
    const lead = getTrackLeadMinutes('single');
    $('#ev-remind-sub').textContent = !on ? '未开启' : (lead === 0 ? '准时提醒' : formatTrackSub('single', lead));
  } else {
    const sOn = isTrackEnabled('start'), dOn = isTrackEnabled('due');
    const any = sOn || dOn;
    $('#ev-remind-enabled').setAttribute('aria-checked', String(any));
    box.classList.toggle('is-on', any);
    const parts = [];
    if (sOn) parts.push('开始 ' + formatTrackSub('start', getTrackLeadMinutes('start')));
    if (dOn) parts.push('截止 ' + formatTrackSub('due', getTrackLeadMinutes('due')));
    $('#ev-remind-sub').textContent = any ? parts.join(' · ') : '未开启';
  }
}

function syncTrackUI(kind) {
  const cfg = TRACK_UI_CFG[kind] || TRACK_UI_CFG.single;
  const enabled = isTrackEnabled(kind);
  const hVal = Number($(`#${cfg.prefix}-hours`).value) || 0;
  const mVal = Number($(`#${cfg.prefix}-mins`).value) || 0;
  const overMax = hVal * 60 + mVal > REMINDER_LEAD_MAX;
  const lead = getTrackLeadMinutes(kind);

  $$(cfg.chipsScope + ' .remind-chip').forEach((btn) => {
    const match = enabled && !overMax && Number(btn.dataset.lead) === lead;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  const customRow = $(`#${cfg.prefix}-custom`);
  const customBtn = $(`.remind-custom-toggle[data-custom-track="${kind}"]`);
  const customShown = enabled && !!remindCustomOpen[kind];
  if (customRow) customRow.hidden = !customShown;
  if (customBtn) {
    customBtn.setAttribute('aria-expanded', String(customShown));
    customBtn.textContent = customShown ? '收起自定义' : '自定义…';
  }

  const summary = $(`#${cfg.prefix}-summary`);
  if (summary) {
    summary.textContent = '';
    summary.classList.remove('warn');
    if (enabled) {
      const baseVal = kind === 'due' ? $('#ev-end').value : $('#ev-start').value;
      const baseMs = new Date(baseVal).getTime();
      let text = '', warn = overMax;
      if (overMax) text = '上限 72 小时';
      else if (!Number.isFinite(baseMs)) text = kind === 'due' ? '待设截止时间' : '待设开始时间';
      else if (baseMs <= Date.now()) {
        text = kind === 'due' ? '截止时间已过 · 不提醒' : '事件已开始 · 不提醒';
        warn = true;
      } else {
        const fireMs = baseMs - lead * 60000;
        if (fireMs <= Date.now()) { text = '保存后立即响铃'; warn = true; }
        else text = `${fmtFireLabel(fireMs)} 响铃`;
      }
      summary.textContent = text;
      summary.classList.toggle('warn', warn);
    }
  }

  if (kind !== 'single') {
    $(cfg.subSel).textContent = enabled ? formatTrackSub(kind, lead) : '未开启';
  }
  refreshMasterRemindUI();
}

function syncReminderModeUI(isInitial = false) {
  const box = $('#ev-remind');
  const prevMode = box.dataset.mode || (isMultiDayForm() ? 'multi' : 'single');
  const multi = isMultiDayForm();
  const nextMode = multi ? 'multi' : 'single';
  box.dataset.mode = nextMode;
  $('#ev-remind-single').hidden = multi;
  $('#ev-remind-multi').hidden = !multi;

  if (!isInitial && prevMode !== nextMode) {
    if (multi) {
      // 单日切到跨天：若原单闹钟开着，带入「开始前提醒」
      if (isTrackEnabled('single')) {
        setTrackLeadUI('start', getTrackLeadMinutes('single'));
        setTrackEnabledUI('start', true);
      }
    } else {
      // 跨天切回单日：优先取开始前提醒，其次截止前提醒
      if (isTrackEnabled('start')) {
        setTrackLeadUI('single', getTrackLeadMinutes('start'));
        setTrackEnabledUI('single', true);
      } else if (isTrackEnabled('due')) {
        setTrackLeadUI('single', getTrackLeadMinutes('due'));
        setTrackEnabledUI('single', true);
      } else {
        setTrackEnabledUI('single', false);
      }
    }
  }
  // 同步各轨道展开状态与摘要
  $('#ev-remind-body').hidden = false;
  if (!multi) $('#ev-remind-body').hidden = !isTrackEnabled('single');
  if (!multi) remindOpenTrack = null;
  setRemindTrackOpen(remindOpenTrack);
  syncTrackUI('single');
  syncTrackUI('start');
  syncTrackUI('due');
  refreshMasterRemindUI();
}

function initEventReminderFields(ev) {
  const tracks = ev && ev.reminderTracks;
  const sLead = tracks
    ? (tracks.start && tracks.start.minutes != null ? tracks.start.minutes : (tracks.due && tracks.due.minutes) || REMINDER_LEAD_DEFAULT)
    : (ev && ev.reminderMinutes != null ? ev.reminderMinutes : REMINDER_LEAD_DEFAULT);
  const sEnabled = tracks ? !!(tracks.start && tracks.start.enabled) || !!(tracks.due && tracks.due.enabled) : !!(ev && ev.reminderEnabled);
  $('#ev-remind').dataset.mode = isMultiDayForm() ? 'multi' : 'single';
  setTrackLeadUI('single', sLead);
  setTrackEnabledUI('single', sEnabled);
  setTrackLeadUI('start', tracks && tracks.start && tracks.start.minutes != null ? tracks.start.minutes : (ev && !tracks ? REMINDER_LEAD_DEFAULT : 10));
  setTrackEnabledUI('start', tracks ? !!(tracks.start && tracks.start.enabled) : false);
  setTrackLeadUI('due', tracks && tracks.due && tracks.due.minutes != null ? tracks.due.minutes : 60);
  setTrackEnabledUI('due', tracks ? !!(tracks.due && tracks.due.enabled) : false);
  syncReminderModeUI(true);
  // 打开弹窗时双轨都只看摘要行，点哪条再展开哪条
  remindOpenTrack = null;
  setRemindTrackOpen(null);
}

export { fmtFireLabel, singleTrackStatusText, multiArmedTracks, reminderBadgeTitle, isReminderArmed, reminderQuadBadge, reminderTlBadge, TRACK_UI_CFG, remindCustomOpen, remindOpenTrack, isMultiDayForm, isTrackEnabled, getTrackLeadMinutes, normalizeTrackInputs, setTrackLeadUI, setRemindTrackOpen, setTrackEnabledUI, formatTrackSub, refreshMasterRemindUI, syncTrackUI, syncReminderModeUI, initEventReminderFields };

// Mosaic · 设置浮层（左下角入口 → 声音设置 + 数据备份）
import { ACH_VOLUME_KEY, ALARM_VOLUME_KEY, applyAlarmVolumeLive, readVolumePct, saveVolumePct } from '../shared/audio.js';
import { $, api, state, toast, saveUiPref } from './core.js';

let settingsReturnFocus = null;
let pendingImport = null;

const SETTINGS_VOLUMES = [
  { kind: 'alarm', key: ALARM_VOLUME_KEY, input: '#alarm-volume', value: '#alarm-volume-value', tryBtn: '#alarm-volume-try' },
  { kind: 'ach', key: ACH_VOLUME_KEY, input: '#achievement-volume', value: '#achievement-volume-value', tryBtn: '#achievement-volume-try' },
];

function volumePrefKey(kind) { return kind === 'alarm' ? 'alarmVolume' : 'achievementVolume'; }

// 0–100 的百分比；null / 缺省表示「还没保存过偏好」，要回退到 localStorage / 默认值
function prefPct(ui, key) {
  const raw = ui && ui[key];
  if (raw === null || raw === undefined || raw === '') return null;
  const v = Number(raw);
  if (!Number.isFinite(v)) return null;
  return Math.min(100, Math.max(0, Math.round(v)));
}

// 数据层 settings.ui 是音量的权威来源；localStorage 只作首屏与闹钟悬浮窗的缓存
function applyPersistedUi() {
  const ui = (state.settings && state.settings.ui) || {};
  for (const item of SETTINGS_VOLUMES) {
    const v = prefPct(ui, volumePrefKey(item.kind));
    if (v !== null) saveVolumePct(item.key, v);
  }
  syncSettingsUI();
}

function syncSettingsUI() {
  for (const item of SETTINGS_VOLUMES) {
    const input = $(item.input);
    if (!input) continue;
    const pref = prefPct(state.settings && state.settings.ui, volumePrefKey(item.kind));
    const pct = pref !== null ? pref : readVolumePct(item.key);
    input.value = String(pct);
    input.style.setProperty('--vol-fill', pct + '%');
    input.setAttribute('aria-valuetext', pct + '%');
    const out = $(item.value);
    if (out) out.textContent = pct + '%';
    const tryBtn = $(item.tryBtn);
    if (tryBtn) tryBtn.disabled = pct === 0;
  }
}

function onVolumeInput(kind, value) {
  const key = kind === 'alarm' ? ALARM_VOLUME_KEY : ACH_VOLUME_KEY;
  saveVolumePct(key, value);
  syncSettingsUI();
  if (kind === 'alarm') applyAlarmVolumeLive();
}

// 拖动过程只改本地缓存与实时音量，松手（change）才提交到数据层，避免每次 input 都发 PUT
function onVolumeCommit(kind) {
  const key = kind === 'alarm' ? ALARM_VOLUME_KEY : ACH_VOLUME_KEY;
  saveUiPref({ [volumePrefKey(kind)]: readVolumePct(key) });
}

// ---------- 数据备份：导出全部数据 / 导入恢复 ----------

function resetImportConfirm(focusImport = false) {
  pendingImport = null;
  const box = $('#data-import-confirm');
  if (box) box.hidden = true;
  const file = $('#import-data-file');
  if (file) file.value = '';
  if (focusImport) {
    const btn = $('#btn-import-data');
    if (btn) btn.focus({ preventScroll: true });
  }
}

function exportStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function exportAllData() {
  const btn = $('#btn-export-data');
  if (btn) btn.disabled = true;
  try {
    const bundle = await api('GET', '/backup');
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mosaic-backup-${exportStamp()}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (Array.isArray(bundle.warnings) && bundle.warnings.length) {
      toast('已导出，但部分数据处于隔离状态');
    } else {
      toast('已导出全部数据');
    }
  } catch (e) {
    toast(e.message || '导出失败');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function chooseImportFile() {
  const file = $('#import-data-file');
  if (!file) return;
  file.value = '';
  file.click();
}

async function onImportFileChosen(file) {
  if (!file) return;
  try {
    const text = await file.text();
    let bundle;
    try { bundle = JSON.parse(text); } catch (_) { throw new Error('文件不是有效的 JSON'); }
    if (!bundle || bundle.format !== 'mosaic-backup' || !bundle.data) throw new Error('不是 Mosaic 备份文件');
    pendingImport = bundle;
    const d = bundle.data;
    const count = (v) => (Array.isArray(v) ? v.length : 0);
    const summary = $('#data-import-summary');
    if (summary) summary.textContent = `日程 ${count(d.events)} · 目标 ${count(d.goals)} · 情绪 ${count(d.moods)} · 回收站 ${count(d.trash)}`;
    const box = $('#data-import-confirm');
    if (box) box.hidden = false;
    const confirmBtn = $('#import-confirm');
    if (confirmBtn) confirmBtn.focus({ preventScroll: true });
  } catch (e) {
    resetImportConfirm();
    toast(e.message || '无法读取备份文件');
  }
}

async function confirmImportData() {
  if (!pendingImport) return false;
  const btn = $('#import-confirm');
  if (btn) btn.disabled = true;
  try {
    const result = await api('POST', '/backup', pendingImport);
    pendingImport = null;
    const box = $('#data-import-confirm');
    if (box) box.hidden = true;
    const file = $('#import-data-file');
    if (file) file.value = '';
    const c = result.imported || {};
    toast(`已恢复：日程 ${c.events || 0} · 目标 ${c.goals || 0} · 情绪 ${c.moods || 0} · 回收站 ${c.trash || 0}`);
    return true;
  } catch (e) {
    toast(e.message || '导入失败');
    return false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function openSettingsModal() {
  const modal = $('#settings-modal');
  if (!modal || !modal.hidden) return;
  const active = document.activeElement;
  settingsReturnFocus = active && active !== document.body ? active : $('#btn-open-settings');
  resetImportConfirm();
  syncSettingsUI();
  modal.hidden = false;
  $('#alarm-volume').focus({ preventScroll: true });
}

function closeSettingsModal(restoreFocus = true) {
  const modal = $('#settings-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  resetImportConfirm();
  const back = settingsReturnFocus;
  settingsReturnFocus = null;
  if (restoreFocus) {
    const target = back && back.isConnected ? back : $('#btn-open-settings');
    if (target) target.focus({ preventScroll: true });
  }
}

export {
  settingsReturnFocus, SETTINGS_VOLUMES, syncSettingsUI, onVolumeInput, onVolumeCommit, openSettingsModal, closeSettingsModal,
  exportAllData, chooseImportFile, onImportFileChosen, confirmImportData, resetImportConfirm, applyPersistedUi,
};

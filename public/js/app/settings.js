// Mosaic · 设置浮层（左下角入口 → 声音设置）
import { ACH_VOLUME_KEY, ALARM_VOLUME_KEY, applyAlarmVolumeLive, readVolumePct, saveVolumePct } from '../shared/audio.js';
import { $ } from './core.js';

let settingsReturnFocus = null;

const SETTINGS_VOLUMES = [
  { kind: 'alarm', key: ALARM_VOLUME_KEY, input: '#alarm-volume', value: '#alarm-volume-value', tryBtn: '#alarm-volume-try' },
  { kind: 'ach', key: ACH_VOLUME_KEY, input: '#achievement-volume', value: '#achievement-volume-value', tryBtn: '#achievement-volume-try' },
];

function syncSettingsUI() {
  for (const item of SETTINGS_VOLUMES) {
    const input = $(item.input);
    if (!input) continue;
    const pct = readVolumePct(item.key);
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

function openSettingsModal() {
  const modal = $('#settings-modal');
  if (!modal || !modal.hidden) return;
  const active = document.activeElement;
  settingsReturnFocus = active && active !== document.body ? active : $('#btn-open-settings');
  syncSettingsUI();
  modal.hidden = false;
  $('#alarm-volume').focus({ preventScroll: true });
}

function closeSettingsModal(restoreFocus = true) {
  const modal = $('#settings-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  const back = settingsReturnFocus;
  settingsReturnFocus = null;
  if (restoreFocus) {
    const target = back && back.isConnected ? back : $('#btn-open-settings');
    if (target) target.focus({ preventScroll: true });
  }
}

export { settingsReturnFocus, SETTINGS_VOLUMES, syncSettingsUI, onVolumeInput, openSettingsModal, closeSettingsModal };

// Mosaic 共享音频模块：闹钟轻响 + 成就轻音效 + 音量读写
// 主窗口（public/js/app/*）与闹钟悬浮窗（public/js/alarm-page.js）共用同一套合成逻辑与 localStorage 键。
'use strict';

// 静音开关（独立于音量）与音量（0–100，localStorage 持久化，主窗口与闹钟悬浮窗同源共享；默认 100）
export const ALARM_SOUND_KEY = 'mosaic.alarmSound';
export const ACH_SOUND_KEY = 'mosaic.achievementSound';
export const ALARM_VOLUME_KEY = 'mosaic.alarmVolume';
export const ACH_VOLUME_KEY = 'mosaic.achievementVolume';
export const ALARM_BASE_GAIN = 0.13;
export const ACH_BASE_GAIN = 0.075;
export const VOLUME_DEFAULT = 100;

// --- 音量设置：0–100 整数，空值 / 非法值回退到默认 100 ---
export function clampVolumePct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return VOLUME_DEFAULT;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function readVolumePct(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') return VOLUME_DEFAULT;
    const n = Number(raw);
    return Number.isFinite(n) ? clampVolumePct(n) : VOLUME_DEFAULT;
  } catch (_) { return VOLUME_DEFAULT; }
}

export function saveVolumePct(key, value) {
  const pct = clampVolumePct(value);
  try { localStorage.setItem(key, String(pct)); } catch (_) {}
  return pct;
}

// --- 闹钟轻响：Web Audio 合成柔和的像素风钟声，最多 3 轮后彻底安静 ---
let alarmAudioCtx = null;
let alarmMasterGain = null;
let alarmChimeTimers = [];
let alarmPreview = null; // { ctx, master, timer }：设置页「试听」的一次性音频上下文
let alarmSoundEnabled = (() => {
  try { return localStorage.getItem(ALARM_SOUND_KEY) !== '0'; } catch (_) { return true; }
})();

// 调用方注入「当前是否应该出声」：主窗口看闹钟浮层是否可见，悬浮窗看是否还有待播提醒
let alarmAudible = () => true;
export function setAlarmAudible(fn) {
  alarmAudible = typeof fn === 'function' ? fn : () => true;
}

export function isAlarmSoundOn() { return alarmSoundEnabled; }
export function isAchSoundOn() { return achSoundEnabled; }

// 切换静音开关；关闭时立即停掉正在播放的轻响。返回新的开关状态
export function setAlarmSound(on) {
  alarmSoundEnabled = !!on;
  try { localStorage.setItem(ALARM_SOUND_KEY, alarmSoundEnabled ? '1' : '0'); } catch (_) {}
  if (!alarmSoundEnabled) stopAlarmChime();
  return alarmSoundEnabled;
}

export function setAchSound(on) {
  achSoundEnabled = !!on;
  try { localStorage.setItem(ACH_SOUND_KEY, achSoundEnabled ? '1' : '0'); } catch (_) {}
  return achSoundEnabled;
}

export function stopAlarmChime() {
  alarmChimeTimers.forEach((id) => clearTimeout(id));
  alarmChimeTimers = [];
  if (alarmMasterGain && alarmAudioCtx) {
    try {
      const g = alarmMasterGain;
      const t = alarmAudioCtx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      const ctx = alarmAudioCtx;
      setTimeout(() => { try { g.disconnect(); } catch (_) {} }, 160);
    } catch (_) {}
    alarmMasterGain = null;
  }
}

// 把一轮 C5–E5–G5–C6 上行琶音排进指定 ctx（正式响铃与设置页试听共用）
function scheduleChimeRound(ctx, master) {
  const t0 = ctx.currentTime + 0.03;
  // C5 - E5 - G5 - C6：上行大三和弦琶音，像游戏里的「补给点开启」音效
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const start = t0 + i * 0.32;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(0.42, start + 0.016);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
    osc.connect(env);
    env.connect(master);
    osc.start(start);
    osc.stop(start + 0.9);
    // 轻轻叠一层高八度泛音，带一点 8-bit 铃感
    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, start);
    oGain.gain.setValueAtTime(0.0001, start);
    oGain.gain.exponentialRampToValueAtTime(0.08, start + 0.012);
    oGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    overtone.connect(oGain);
    oGain.connect(master);
    overtone.start(start);
    overtone.stop(start + 0.46);
  });
}

function playChimeRound() {
  if (!alarmSoundEnabled || !alarmAudioCtx || !alarmMasterGain || !alarmAudible()) return;
  try {
    if (alarmAudioCtx.state === 'suspended') alarmAudioCtx.resume().catch(() => {});
    scheduleChimeRound(alarmAudioCtx, alarmMasterGain);
  } catch (_) {}
}

// 正在响铃（或正在试听）时拖动音量滑块：主增益实时跟随
export function applyAlarmVolumeLive() {
  const gainValue = ALARM_BASE_GAIN * (readVolumePct(ALARM_VOLUME_KEY) / 100);
  const pairs = [[alarmAudioCtx, alarmMasterGain]];
  if (alarmPreview) pairs.push([alarmPreview.ctx, alarmPreview.master]);
  for (const [ctx, master] of pairs) {
    if (!ctx || !master) continue;
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(gainValue, ctx.currentTime);
    } catch (_) {}
  }
}

export function startAlarmChime() {
  stopAlarmChime();
  if (!alarmSoundEnabled) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!alarmAudioCtx) alarmAudioCtx = new AC();
    const master = alarmAudioCtx.createGain();
    master.gain.setValueAtTime(ALARM_BASE_GAIN * (readVolumePct(ALARM_VOLUME_KEY) / 100), alarmAudioCtx.currentTime);
    master.connect(alarmAudioCtx.destination);
    alarmMasterGain = master;
    // 只奏 3 轮（0s / 4.4s / 8.8s），约 10 秒后彻底安静，绝不一直吵
    for (let r = 0; r < 3; r++) {
      alarmChimeTimers.push(setTimeout(playChimeRound, r * 4400));
    }
  } catch (_) {}
}

// 设置页「试听」：独立的一次性上下文，只奏 1 轮，不打断正在进行的正式响铃
export function previewAlarmChime() {
  const vol = readVolumePct(ALARM_VOLUME_KEY);
  if (vol <= 0) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (alarmPreview) {
      clearTimeout(alarmPreview.timer);
      try { alarmPreview.master.disconnect(); alarmPreview.ctx.close(); } catch (_) {}
      alarmPreview = null;
    }
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const master = ctx.createGain();
    master.gain.setValueAtTime(ALARM_BASE_GAIN * (vol / 100), ctx.currentTime);
    master.connect(ctx.destination);
    const timer = setTimeout(() => {
      if (alarmPreview && alarmPreview.ctx === ctx) alarmPreview = null;
      try { master.disconnect(); ctx.close(); } catch (_) {}
    }, 2100);
    alarmPreview = { ctx, master, timer };
    scheduleChimeRound(ctx, master);
  } catch (_) {}
}

// --- 成就轻音效：轻量 8-bit 得分感，音量很低、带低通柔化，不突兀 ---
let achAudioCtx = null;
let achSoundEnabled = (() => {
  try { return localStorage.getItem(ACH_SOUND_KEY) !== '0'; } catch (_) { return true; }
})();

// complete=true：目标达成四音上行小凯歌 + 轻柔尾和弦；否则里程碑两声上行短音。preview=true 无视静音开关（设置页试听）
export function playAchievementSfx(complete, preview = false) {
  if (!preview && !achSoundEnabled) return;
  const vol = readVolumePct(ACH_VOLUME_KEY);
  if (vol <= 0) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!achAudioCtx) achAudioCtx = new AC();
    if (achAudioCtx.state === 'suspended') achAudioCtx.resume().catch(() => {});
    const ctx = achAudioCtx;
    const t0 = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.setValueAtTime(ACH_BASE_GAIN * (vol / 100), t0);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t0);
    lp.Q.setValueAtTime(0.5, t0);
    lp.connect(master);
    master.connect(ctx.destination);

    const notes = complete
      ? [[523.25, 0, 0.15, 0.30], [659.25, 0.075, 0.15, 0.30], [783.99, 0.15, 0.17, 0.30], [1046.5, 0.225, 0.34, 0.32]]
      : [[659.25, 0, 0.13, 0.30], [880.0, 0.085, 0.20, 0.32]];
    let lastEnd = 0;
    for (const [freq, off, dur, peak] of notes) {
      const start = t0 + off;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(env);
      env.connect(lp);
      osc.start(start);
      osc.stop(start + dur + 0.02);
      lastEnd = Math.max(lastEnd, start + dur);
      // 轻泛音点缀，像像素游戏里的清脆拾取音
      const hi = ctx.createOscillator();
      const hiGain = ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(freq * 2, start);
      hiGain.gain.setValueAtTime(0.0001, start);
      hiGain.gain.exponentialRampToValueAtTime(peak * 0.18, start + 0.006);
      hiGain.gain.exponentialRampToValueAtTime(0.0001, start + Math.min(dur, 0.16));
      hi.connect(hiGain);
      hiGain.connect(lp);
      hi.start(start);
      hi.stop(start + Math.min(dur, 0.16) + 0.02);
    }
    if (complete) {
      const start = t0 + 0.24;
      for (const freq of [523.25, 659.25, 783.99]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(0.075, start + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
        osc.connect(env);
        env.connect(lp);
        osc.start(start);
        osc.stop(start + 0.38);
      }
      lastEnd = Math.max(lastEnd, start + 0.38);
    }
    setTimeout(() => { try { master.disconnect(); lp.disconnect(); } catch (_) {} }, Math.ceil((lastEnd - ctx.currentTime) * 1000) + 120);
  } catch (_) {}
}

// Mosaic 共享纯函数与常量：主窗口与闹钟悬浮窗共用（ES module，无依赖）
'use strict';

export const TYPE_LABEL = { work: '工作', study: '学习', life: '生活', health: '健康', other: '其他' };
export const TYPE_COLOR = { work: '#6c5ce7', study: '#4d96ff', life: '#2ecc71', health: '#ff6b6b', other: '#a8b0bf' };
export const OPTION_COLOR = { ...TYPE_COLOR, long: '#6c5ce7', short: '#2ecc71' };

// 闹钟提醒常量（分钟）：提前 0（准时）~ 4320（72 小时）；稍后提醒默认 10，上限 1440（24 小时）
export const REMINDER_LEAD_MAX = 72 * 60;
export const REMINDER_LEAD_DEFAULT = 10;
export const SNOOZE_DEFAULT = 10;
export const SNOOZE_MAX = 24 * 60;

export function fmtTime(s) { return s && s.slice(11, 16) || ''; }

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function clampLeadMin(v, fallback) {
  const fb = Number.isFinite(Number(fallback)) ? Number(fallback) : REMINDER_LEAD_DEFAULT;
  if (v === undefined || v === null || v === '') return Math.min(REMINDER_LEAD_MAX, Math.max(0, Math.round(fb)));
  const n = Number(v);
  if (!Number.isFinite(n)) return Math.min(REMINDER_LEAD_MAX, Math.max(0, Math.round(fb)));
  return Math.min(REMINDER_LEAD_MAX, Math.max(0, Math.round(n)));
}

export function formatLeadCn(min) {
  const m = clampLeadMin(min, 0);
  if (m === 0) return '准时（0 分钟）';
  if (m < 60) return `提前 ${m} 分钟`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `提前 ${h} 小时 ${r} 分钟` : `提前 ${h} 小时`;
}

export function formatLeadShort(min) {
  const m = clampLeadMin(min, 0);
  if (m === 0) return '准时';
  if (m < 60 || m % 60 !== 0) return `提前${m}分`;
  return `提前${m / 60}小时`;
}

export function formatLeadBare(min) {
  const m = clampLeadMin(min, 0);
  if (m === 0) return '0 分钟';
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} 小时 ${r} 分钟` : `${h} 小时`;
}

export function clampSnoozeMin(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return SNOOZE_DEFAULT;
  return Math.min(SNOOZE_MAX, Math.max(1, Math.round(num)));
}

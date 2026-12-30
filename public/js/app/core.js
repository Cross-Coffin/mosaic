// Mosaic · 核心状态、常量与通用小工具

const state = {
  events: [], // 当前展开窗口内的事件（重复日程按规则展开成一次次）
  series: [], // 重复日程主记录（未展开）：今日调整条 / 搜索定位 / 弹窗回填用
  goals: [],
  moods: [],
  settings: {},
  stats: null,
  health: null, // /api/health：只读保护、数据资源隔离等健康摘要
  currentView: 'today',
  calAnchor: new Date(), // 日历当前月份锚点
  selectedMood: null,
  selectedExtra: null, // 「其他」托盘里选中的额外表情 id
  extraOpen: false, // 「其他」托盘是否展开
  editingEventId: null,
  editingGoalId: null,
  editingMilestone: null, // { goalId, milestoneId }
  conflictCache: [], // 当前编辑事件与现有事件的冲突
  statsDays: 30, // 统计时间范围：7 / 30 / 90 / 0(全部)
  mosaicRange: 'week', // MOSAIC 拼图视角：week(近7天) / month(近28天) / year(当年至今)，独立滚动不持久化
  mosaicMode: 'art', // 砖墙视图：art=纯色艺术墙 / aligned=日期对齐墙（持久化到 settings.ui）
  mosaicPoster: 'classic', // 海报模板：classic / annual（持久化到 settings.ui）
  mosaicReturnView: 'stats', // 从哪个视图点进 MOSAIC 彩蛋，「返回」就回到哪里
  trashItems: [],
};

const MOODS = [
  { id: 'happy', label: '开心', emo: '😊' },
  { id: 'calm', label: '平静', emo: '😌' },
  { id: 'neutral', label: '一般', emo: '😐' },
  { id: 'sad', label: '难过', emo: '😢' },
  { id: 'angry', label: '生气', emo: '😠' },
  { id: 'anxious', label: '焦虑', emo: '😰' },
];

const EXTRA_MOODS = [
  { id: 'excited', label: '兴奋', emo: '🤩', tone: '#ffa94d' },
  { id: 'proud', label: '得意', emo: '😎', tone: '#6c5ce7' },
  { id: 'loved', label: '心动', emo: '🥰', tone: '#ff6b6b' },
  { id: 'wronged', label: '委屈', emo: '🥺', tone: '#4d96ff' },
  { id: 'tired', label: '疲惫', emo: '😪', tone: '#a8b0bf' },
  { id: 'healed', label: '治愈', emo: '🌱', tone: '#2ecc71' },
];

const OTHER_MOOD = { label: '其他', emo: '✨', tone: '#a8b0bf' };

const REMINDER_LEAD_PRESETS = [0, 5, 10, 30, 60, 120, 1440, 4320];

const $ = (sel) => document.querySelector(sel);

const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// 界面偏好（音量 / 侧栏宽度 / 上次事件类型）写入 settings.ui（JSON 数据），localStorage 只作首屏缓存
// 串行发送，且每次执行时基于最新 state 合并，避免连续修改时后发先至覆盖新值
let uiPrefChain = Promise.resolve();
function saveUiPref(patch) {
  uiPrefChain = uiPrefChain.then(async () => {
    const ui = Object.assign({}, (state.settings && state.settings.ui) || {}, patch);
    state.settings = Object.assign({}, state.settings, { ui });
    try {
      const saved = await api('PUT', '/settings', { ui });
      state.settings = Object.assign({}, state.settings, saved);
    } catch (_) { /* 数据被锁定等情况下静默失败，localStorage 缓存仍生效 */ }
    return ui;
  });
  return uiPrefChain;
}

async function api(method, path, body) {
  const opt = { method, headers: {} };
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  const res = await fetch('/api' + path, opt);
  if (!res.ok) {
    let msg = `请求失败（${res.status}）`;
    try { const e = await res.json(); if (e.error) msg = e.error; } catch (_) {}
    throw new Error(msg);
  }
  return res.json();
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, 2200);
}

function pad(n) { return String(n).padStart(2, '0'); }

function fmtDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

function todayStr() { return fmtDate(new Date()); }

function eventStartDay(e) { return String(e && e.start || '').slice(0, 10); }

function eventEndDay(e) { return String(e && (e.end || e.start) || '').slice(0, 10); }

function isMultiDayEvent(e) { return eventEndDay(e) > eventStartDay(e); }

function eventOnDate(e, ds) { return eventStartDay(e) <= ds && eventEndDay(e) >= ds; }

function isDeferredOn(e, ds) { return Array.isArray(e.deferredDates) && e.deferredDates.includes(ds); }

function dayDiff(fromDs, toDs) {
  if (!fromDs || !toDs) return 0;
  return Math.round((new Date(toDs + 'T00:00:00') - new Date(fromDs + 'T00:00:00')) / 86400000);
}

function fmtDateCn(s) {
  if (!s) return '';
  const d = new Date(s.slice(0, 10) + 'T00:00:00');
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function fmtStamp(s, withTime = true) {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s).slice(0, withTime ? 16 : 10);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}

function weekDayCn(s) {
  const d = new Date(s.slice(0, 10) + 'T00:00:00');
  return '日一二三四五六'[d.getDay()];
}

function mosaicTiles() {
  return '<span class="empty-mosaic" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
}

function emptyState(text) {
  return `<div class="empty-state">${mosaicTiles()}<span class="empty-text">${text}</span></div>`;
}

// 日期字符串加减天数（本地日历，YYYY-MM-DD）
function addDaysStr(ds, n) {
  const [y, m, d] = ds.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return fmtDate(dt);
}

// 重复日程「这一次」的 id → 主记录 id
function occurrenceMasterId(id) {
  const s = String(id || '');
  const i = s.lastIndexOf('~');
  return i < 0 ? s : s.slice(0, i);
}

// 重复规则的人话摘要（徽标 / 调整条 / 编辑提示共用）
function repeatLabel(ev) {
  const r = ev && ev.repeat;
  if (!r) return '';
  let s;
  if (r.freq === 'daily') s = '每天';
  else if (r.freq === 'weekly') s = '每周' + (Array.isArray(r.weekdays) ? r.weekdays : []).map((w) => '日一二三四五六'[w]).join('、');
  else s = `每月${Number(String(ev.seriesStart || ev.start || '').slice(8, 10))}日`;
  if (r.until) s += `，至 ${r.until.slice(5).replace('-', '/')}`;
  return s;
}

// 某一天在重复主记录里的「这一次」虚拟 id
function occurrenceId(masterId, dateStr) { return `${masterId}~${dateStr}`; }

export { state, MOODS, EXTRA_MOODS, OTHER_MOOD, REMINDER_LEAD_PRESETS, $, $$, api, toast, pad, fmtDate, todayStr, eventStartDay, eventEndDay, isMultiDayEvent, eventOnDate, isDeferredOn, dayDiff, fmtDateCn, fmtStamp, weekDayCn, mosaicTiles, emptyState, saveUiPref, addDaysStr, occurrenceMasterId, repeatLabel, occurrenceId };

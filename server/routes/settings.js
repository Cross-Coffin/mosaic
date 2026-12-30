// 设置路由：GET / PUT（hallFeatured 清洗去重，只保留已归档目标 id，最多 4 个）
'use strict';

const { store, persist } = require('../store');
const { sendJson, readBody } = require('../http');
const { isValidTimeStr, LIMITS } = require('../dates');

// 界面偏好：只接受已知字段与合法范围，未知/非法值丢弃，缺省字段用默认值补齐
const DEFAULT_UI = {
  alarmVolume: null, achievementVolume: null, sidebarWidth: null, lastEventType: null,
  mosaicMode: 'art', mosaicPoster: 'classic',
};
function sanitizeUi(raw, base) {
  const out = Object.assign({}, DEFAULT_UI, base && typeof base === 'object' ? base : {});
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['alarmVolume', 'achievementVolume']) {
    // 音量为 0–100 的百分比整数（与 localStorage 缓存同单位）
    if (raw[k] === null || (typeof raw[k] === 'number' && raw[k] >= 0 && raw[k] <= 100)) out[k] = Math.round(raw[k]);
  }
  if (raw.sidebarWidth === null || (typeof raw.sidebarWidth === 'number' && raw.sidebarWidth >= 180 && raw.sidebarWidth <= 600)) {
    out.sidebarWidth = raw.sidebarWidth === null ? null : Math.round(raw.sidebarWidth);
  }
  if (raw.lastEventType === null || typeof raw.lastEventType === 'string') out.lastEventType = raw.lastEventType;
  if (raw.mosaicMode === 'art' || raw.mosaicMode === 'aligned') out.mosaicMode = raw.mosaicMode;
  if (raw.mosaicPoster === 'classic' || raw.mosaicPoster === 'annual') out.mosaicPoster = raw.mosaicPoster;
  return out;
}

module.exports = async function handleSettings({ method, req, res }) {
  if (method === 'GET') return sendJson(res, 200, store.settings);
  if (method === 'PUT') {
    const b = await readBody(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      return sendJson(res, 400, { error: '请求体格式不正确' });
    }
    const prev = store.settings;
    const prevUi = prev.ui;
    // 白名单合并：未知键一律丢弃，已知字段按各自规则校验，非法值保留原值
    const next = Object.assign({}, prev);
    if (typeof b.userName === 'string') {
      const name = b.userName.trim();
      if (name && name.length <= LIMITS.userName) next.userName = name;
    }
    if (b.weekStart === 0 || b.weekStart === 1) next.weekStart = b.weekStart;
    if (isValidTimeStr(b.workStart)) next.workStart = b.workStart;
    if (isValidTimeStr(b.workEnd)) next.workEnd = b.workEnd;
    next.ui = sanitizeUi(Object.prototype.hasOwnProperty.call(b, 'ui') ? b.ui : undefined, prevUi);
    if (Object.prototype.hasOwnProperty.call(b, 'hallFeatured')) {
      const raw = Array.isArray(b.hallFeatured) ? b.hallFeatured : [];
      const ids = [];
      for (const v of raw) {
        if (typeof v !== 'string' || ids.includes(v)) continue;
        if (!store.goals.some((g) => g.id === v && g.archived)) continue;
        ids.push(v);
        if (ids.length >= 4) break;
      }
      next.hallFeatured = ids;
    }
    store.settings = next;
    persist('settings');
    return sendJson(res, 200, store.settings);
  }
  return false;
};

module.exports.sanitizeUi = sanitizeUi;
module.exports.DEFAULT_UI = DEFAULT_UI;

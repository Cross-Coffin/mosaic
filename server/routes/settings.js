// 设置路由：GET / PUT（hallFeatured 清洗去重，只保留已归档目标 id，最多 4 个）
'use strict';

const { store, persist } = require('../store');
const { sendJson, readBody } = require('../http');

// 界面偏好：只接受已知字段与合法范围，未知/非法值丢弃，缺省字段用默认值补齐
const DEFAULT_UI = { alarmVolume: null, achievementVolume: null, sidebarWidth: null, lastEventType: null };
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
  return out;
}

module.exports = async function handleSettings({ method, req, res }) {
  if (method === 'GET') return sendJson(res, 200, store.settings);
  if (method === 'PUT') {
    const b = await readBody(req);
    const prevUi = store.settings.ui;
    store.settings = Object.assign({}, store.settings, b || {});
    store.settings.ui = sanitizeUi(b && b.ui, prevUi);
    if (b && Object.prototype.hasOwnProperty.call(b, 'hallFeatured')) {
      const raw = Array.isArray(b.hallFeatured) ? b.hallFeatured : [];
      const ids = [];
      for (const v of raw) {
        if (typeof v !== 'string' || ids.includes(v)) continue;
        if (!store.goals.some((g) => g.id === v && g.archived)) continue;
        ids.push(v);
        if (ids.length >= 4) break;
      }
      store.settings.hallFeatured = ids;
    }
    persist('settings');
    return sendJson(res, 200, store.settings);
  }
  return false;
};

module.exports.sanitizeUi = sanitizeUi;
module.exports.DEFAULT_UI = DEFAULT_UI;

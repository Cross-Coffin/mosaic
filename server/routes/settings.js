// 设置路由：GET / PUT（hallFeatured 清洗去重，只保留已归档目标 id，最多 4 个）
'use strict';

const { store, persist } = require('../store');
const { sendJson, readBody } = require('../http');

module.exports = async function handleSettings({ method, req, res }) {
  if (method === 'GET') return sendJson(res, 200, store.settings);
  if (method === 'PUT') {
    const b = await readBody(req);
    store.settings = Object.assign({}, store.settings, b || {});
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

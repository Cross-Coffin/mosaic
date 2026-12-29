// 回收站路由：软删除的日程 / 目标 / 情绪在这里保留 TRASH_RETENTION_DAYS 天，可恢复或彻底删除
'use strict';

const { store, persist, uid, now, TRASH_RETENTION_DAYS } = require('../store');
const { sendJson } = require('../http');
const { ACHIEVEMENT_ERROR, isAchievement, syncAchievements } = require('../achievements');

const COLLECTION = { event: 'events', goal: 'goals', mood: 'moods' };

function trashLabel(type, data) {
  if (type === 'mood') return data.note || data.mood || '情绪记录';
  return data.title || '未命名';
}

// 把一条数据移入回收站（调用方负责从原集合移除并 persist 原集合）
function moveToTrash(type, data) {
  const deletedAt = now();
  const expiresAt = new Date(Date.now() + TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const item = {
    id: uid(),
    type,
    label: trashLabel(type, data),
    deletedAt,
    expiresAt,
    data: JSON.parse(JSON.stringify(data)),
  };
  store.trash.unshift(item);
  return item;
}

function purgeExpiredTrash() {
  const nowIso = now();
  const kept = store.trash.filter((it) => !it.expiresAt || it.expiresAt > nowIso);
  if (kept.length !== store.trash.length) {
    store.trash = kept;
    persist('trash');
  }
}

module.exports = async function handleTrash({ method, id, sub, res }) {
  if (method === 'GET' && !id) {
    purgeExpiredTrash();
    const items = store.trash.slice().sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
    return sendJson(res, 200, { items, retentionDays: TRASH_RETENTION_DAYS });
  }
  if (method === 'POST' && id && sub === 'restore') {
    const idx = store.trash.findIndex((it) => it.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '回收站里没有这条记录' });
    const item = store.trash[idx];
    const collection = COLLECTION[item.type];
    if (!collection) return sendJson(res, 400, { error: '未知的回收站条目类型' });
    if (store[collection].some((x) => x.id === item.data.id)) {
      return sendJson(res, 409, { error: '同一条数据已经存在，无法重复恢复' });
    }
    if (item.type === 'event' && isAchievement(item.data)) {
      return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    }
    store[collection].unshift(item.data);
    persist(collection);
    store.trash.splice(idx, 1);
    persist('trash');
    if (item.type === 'goal') syncAchievements();
    return sendJson(res, 200, { ok: true, type: item.type, item: item.data });
  }
  if (method === 'DELETE' && id) {
    const idx = store.trash.findIndex((it) => it.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '回收站里没有这条记录' });
    store.trash.splice(idx, 1);
    persist('trash');
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'DELETE' && !id) {
    const n = store.trash.length;
    store.trash = [];
    persist('trash');
    return sendJson(res, 200, { ok: true, cleared: n });
  }
  return sendJson(res, 405, { error: 'Method Not Allowed' });
};

module.exports.moveToTrash = moveToTrash;
module.exports.purgeExpiredTrash = purgeExpiredTrash;

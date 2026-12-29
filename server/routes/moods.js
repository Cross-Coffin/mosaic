// 情绪路由：列表(?days=N) + 新增（一天可多条）+ 删除单条
'use strict';

const { store, persist, uid, now } = require('../store');
const { todayStr, localTimeStr, timeFromIso, dateStrDaysAgo, sortMoods, validateMoodBody, LIMITS } = require('../dates');
const { sendJson, readBody } = require('../http');
const { moveToTrash } = require('./trash');

module.exports = async function handleMoods({ method, id, url, req, res }) {
  if (method === 'GET' && !id) {
    const days = Number(url.searchParams.get('days') || 0);
    let list = sortMoods(store.moods);
    if (days > 0) {
      const cutoff = dateStrDaysAgo(days);
      list = list.filter((m) => m.date >= cutoff);
    }
    // 统一补齐 time 字段（旧数据无 time 时从 createdAt 推导）
    return sendJson(res, 200, list.map((m) => ({ ...m, time: m.time || timeFromIso(m.createdAt) })));
  }

  if (method === 'POST' && !id) {
    const b = await readBody(req);
    const problem = validateMoodBody(b);
    if (problem) return sendJson(res, 400, { error: problem });
    const date = b.date || todayStr();
    const mood = b.mood;
    // 「其他」心情可选一个额外表情：只存短 id，文案与配色在前端 EXTRA_MOODS 里维护
    const extra = mood === 'other' ? String(b.extra || '').trim().slice(0, LIMITS.moodExtra) : '';
    // 一天可多次记录：每次新增一条（便签随笔），不覆盖
    const entry = {
      id: uid(),
      date,
      mood,
      note: (b.note || '').trim(),
      time: localTimeStr(),
      createdAt: now(),
    };
    if (extra) entry.extra = extra;
    store.moods.push(entry);
    persist('moods');
    return sendJson(res, 201, entry);
  }

  if (id && method === 'DELETE') {
    const idx = store.moods.findIndex((m) => m.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '记录不存在' });
    const item = moveToTrash('mood', store.moods[idx]);
    store.moods.splice(idx, 1);
    persist('moods');
    persist('trash');
    return sendJson(res, 200, { ok: true, trashId: item.id });
  }

  return false;
};

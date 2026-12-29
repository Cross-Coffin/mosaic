// 目标路由：CRUD + 达成(achieve) + 陈列馆收录(archive) + 里程碑子资源
'use strict';

const { store, persist, uid, now } = require('../store');
const { sendJson, readBody } = require('../http');
const { moveToTrash } = require('./trash');
const { syncAchievements } = require('../achievements');

module.exports = async function handleGoals({ method, id, sub, subId, req, res }) {
  if (method === 'GET' && !id) return sendJson(res, 200, store.goals);

  if (method === 'POST' && !id) {
    const b = await readBody(req);
    if (!b || typeof b.title !== 'string' || !b.title.trim()) {
      return sendJson(res, 400, { error: '目标标题不能为空' });
    }
    const g = {
      id: uid(),
      title: b.title.trim(),
      description: (b.description || '').trim(),
      deadline: b.deadline || '',
      type: b.type || 'long',
      done: false,
      archived: false,
      milestones: (b.milestones || []).map((m) => ({
        id: uid(), title: (m.title || '').trim(), done: false, due: m.due || '',
      })),
      createdAt: now(),
    };
    store.goals.push(g);
    persist('goals');
    syncAchievements();
    return sendJson(res, 201, g);
  }

  if (id && method === 'PUT' && !sub) {
    const idx = store.goals.findIndex((g) => g.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '目标不存在' });
    const b = await readBody(req);
    const prev = store.goals[idx];
    store.goals[idx] = Object.assign({}, prev, {
      title: (b.title || prev.title).trim(),
      description: (b.description != null ? b.description : prev.description).trim(),
      deadline: b.deadline != null ? b.deadline : prev.deadline,
      type: b.type || prev.type,
      updatedAt: now(),
    });
    persist('goals');
    syncAchievements();
    return sendJson(res, 200, store.goals[idx]);
  }

  if (id && method === 'DELETE' && !sub) {
    const idx = store.goals.findIndex((g) => g.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '目标不存在' });
    const item = moveToTrash('goal', store.goals[idx]);
    store.goals.splice(idx, 1);
    persist('goals');
    persist('trash');
    if (Array.isArray(store.settings.hallFeatured) && store.settings.hallFeatured.includes(id)) {
      store.settings.hallFeatured = store.settings.hallFeatured.filter((x) => x !== id);
      persist('settings');
    }
    syncAchievements();
    return sendJson(res, 200, { ok: true, trashId: item.id });
  }

  // 最后一步「达成目标」：里程碑只是阶段性结果，确认达成后才把目标本身标为完成（100%）
  if (id && sub === 'achieve' && method === 'POST' && !subId) {
    const gi = store.goals.findIndex((g) => g.id === id);
    if (gi < 0) return sendJson(res, 404, { error: '目标不存在' });
    const goal = store.goals[gi];
    goal.done = true;
    if (!goal.achievedAt) goal.achievedAt = now();
    goal.updatedAt = now();
    persist('goals');
    syncAchievements();
    return sendJson(res, 200, goal);
  }

  // 陈列馆收录：已达成（100%）的目标收入陈列馆后从目标区移除，可随时移回目标区
  if (id && sub === 'archive' && method === 'POST' && !subId) {
    const gi = store.goals.findIndex((g) => g.id === id);
    if (gi < 0) return sendJson(res, 404, { error: '目标不存在' });
    const b = await readBody(req);
    const goal = store.goals[gi];
    const toArchive = !b || b.archived !== false;
    if (toArchive && !goal.done) return sendJson(res, 400, { error: '目标达成后才能收入陈列馆' });
    goal.archived = toArchive;
    if (toArchive) {
      if (!goal.archivedAt) goal.archivedAt = now();
    } else {
      delete goal.archivedAt;
    }
    goal.updatedAt = now();
    persist('goals');
    if (!toArchive && Array.isArray(store.settings.hallFeatured) && store.settings.hallFeatured.includes(id)) {
      store.settings.hallFeatured = store.settings.hallFeatured.filter((x) => x !== id);
      persist('settings');
    }
    syncAchievements();
    return sendJson(res, 200, goal);
  }

  if (id && sub === 'milestones') {
    const gi = store.goals.findIndex((g) => g.id === id);
    if (gi < 0) return sendJson(res, 404, { error: '目标不存在' });
    const goal = store.goals[gi];
    if (method === 'POST' && !subId) {
      const b = await readBody(req);
      if (!b || !(b.title || '').trim()) return sendJson(res, 400, { error: '里程碑标题不能为空' });
      const m = { id: uid(), title: b.title.trim(), done: false, due: b.due || '' };
      goal.milestones.push(m);
      persist('goals');
      syncAchievements();
      return sendJson(res, 201, m);
    }
    if (subId && method === 'PUT') {
      const mi = goal.milestones.findIndex((m) => m.id === subId);
      if (mi < 0) return sendJson(res, 404, { error: '里程碑不存在' });
      const b = await readBody(req);
      const prev = goal.milestones[mi];
      const nextDone = b.done != null ? !!b.done : prev.done;
      const next = Object.assign({}, prev, {
        title: b.title != null ? b.title.trim() : prev.title,
        done: nextDone,
        due: b.due != null ? b.due : prev.due,
      });
      // 达成时间：只在「未完成 → 完成」这一刻盖章，供成就奖杯展示
      if (nextDone && !prev.done) next.doneAt = now();
      if (!nextDone) delete next.doneAt;
      goal.milestones[mi] = next;
      persist('goals');
      syncAchievements();
      return sendJson(res, 200, goal.milestones[mi]);
    }
    if (subId && method === 'DELETE') {
      const before = goal.milestones.length;
      goal.milestones = goal.milestones.filter((m) => m.id !== subId);
      if (goal.milestones.length === before) return sendJson(res, 404, { error: '里程碑不存在' });
      persist('goals');
      syncAchievements();
      return sendJson(res, 200, { ok: true });
    }
  }

  return false;
};

// 目标路由：CRUD + 达成(achieve) + 陈列馆收录(archive) + 里程碑子资源
'use strict';

const { store, persist, uid, now } = require('../store');
const { sendJson, readBody } = require('../http');
const { moveToTrash } = require('./trash');
const { syncAchievements } = require('../achievements');
const { LIMITS, isValidDateStr } = require('../dates');

const GOAL_TYPES = ['long', 'short'];
const GOAL_LIMITS = { title: LIMITS.eventTitle, description: LIMITS.eventDescription, milestoneTitle: LIMITS.eventTitle };

// 校验并规整目标公共字段（只处理请求里出现的键）；返回 { error } 或 { patch }
function normalizeGoalFields(b, prev, requireTitle) {
  const patch = {};
  if (b.title !== undefined) {
    if (typeof b.title !== 'string' || !b.title.trim()) return { error: '目标标题不能为空' };
    const title = b.title.trim();
    if (title.length > GOAL_LIMITS.title) return { error: `目标标题不能超过 ${GOAL_LIMITS.title} 字` };
    patch.title = title;
  } else if (requireTitle) {
    return { error: '目标标题不能为空' };
  }
  if (b.description !== undefined) {
    if (b.description !== null && typeof b.description !== 'string') return { error: '目标描述格式不正确' };
    const description = (b.description || '').trim();
    if (description.length > GOAL_LIMITS.description) return { error: `目标描述不能超过 ${GOAL_LIMITS.description} 字` };
    patch.description = description;
  }
  if (b.deadline !== undefined) {
    if (b.deadline !== null && b.deadline !== '' && !isValidDateStr(b.deadline)) {
      return { error: '截止日期格式不正确（应为 YYYY-MM-DD）' };
    }
    patch.deadline = b.deadline || '';
  }
  if (b.type !== undefined) {
    if (b.type !== null && b.type !== '' && !GOAL_TYPES.includes(b.type)) return { error: '目标类型不合法' };
    patch.type = b.type || (prev && prev.type) || 'long';
  }
  return { patch };
}

// 整表校验里程碑输入（数组项可为字符串或 { id?, title, due? }）
function normalizeMilestonesInput(list) {
  if (!Array.isArray(list)) return { error: '里程碑列表格式不正确' };
  const items = [];
  for (const raw of list) {
    const obj = raw && typeof raw === 'object' ? raw : { title: raw };
    if (typeof obj.title !== 'string' || !obj.title.trim()) return { error: '里程碑标题不能为空' };
    const title = obj.title.trim();
    if (title.length > GOAL_LIMITS.milestoneTitle) return { error: `里程碑标题不能超过 ${GOAL_LIMITS.milestoneTitle} 字` };
    let due = '';
    if (obj.due !== undefined && obj.due !== null && obj.due !== '') {
      if (!isValidDateStr(obj.due)) return { error: '里程碑截止日期格式不正确（应为 YYYY-MM-DD）' };
      due = obj.due;
    }
    items.push({ id: typeof obj.id === 'string' && obj.id ? obj.id : null, title, due });
  }
  return { items };
}

module.exports = async function handleGoals({ method, id, sub, subId, req, res }) {
  if (method === 'GET' && !id) return sendJson(res, 200, store.goals);

  if (method === 'POST' && !id) {
    const b = await readBody(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(res, 400, { error: '请求体格式不正确' });
    const { patch, error } = normalizeGoalFields(b, null, true);
    if (error) return sendJson(res, 400, { error });
    let msItems = [];
    if (b.milestones !== undefined) {
      const ms = normalizeMilestonesInput(b.milestones);
      if (ms.error) return sendJson(res, 400, { error: ms.error });
      msItems = ms.items;
    }
    const g = {
      id: uid(),
      title: patch.title,
      description: patch.description || '',
      deadline: patch.deadline || '',
      type: patch.type || 'long',
      done: false,
      archived: false,
      milestones: msItems.map((it) => ({ id: uid(), title: it.title, done: false, due: it.due })),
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
    if (!b || typeof b !== 'object' || Array.isArray(b)) return sendJson(res, 400, { error: '请求体格式不正确' });
    const prev = store.goals[idx];
    const { patch, error } = normalizeGoalFields(b, prev, false);
    if (error) return sendJson(res, 400, { error });
    const next = Object.assign({}, prev, patch);
    // 编辑弹窗一次提交完整里程碑表：在同一个请求里增 / 改 / 删，任一校验失败则整体不生效
    if (b.milestones !== undefined) {
      const ms = normalizeMilestonesInput(b.milestones);
      if (ms.error) return sendJson(res, 400, { error: ms.error });
      const prevById = new Map((prev.milestones || []).map((m) => [m.id, m]));
      const seen = new Set();
      next.milestones = ms.items.map((it) => {
        const old = it.id ? prevById.get(it.id) : null;
        if (old) {
          if (seen.has(old.id)) return null;
          seen.add(old.id);
          return Object.assign({}, old, { title: it.title });
        }
        return { id: uid(), title: it.title, done: false, due: it.due };
      });
      if (next.milestones.includes(null)) return sendJson(res, 400, { error: '里程碑重复' });
    }
    next.updatedAt = now();
    store.goals[idx] = next;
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
      if (!b || typeof b.title !== 'string' || !b.title.trim()) return sendJson(res, 400, { error: '里程碑标题不能为空' });
      if (b.title.trim().length > GOAL_LIMITS.milestoneTitle) return sendJson(res, 400, { error: `里程碑标题不能超过 ${GOAL_LIMITS.milestoneTitle} 字` });
      if (b.due !== undefined && b.due !== null && b.due !== '' && !isValidDateStr(b.due)) {
        return sendJson(res, 400, { error: '里程碑截止日期格式不正确（应为 YYYY-MM-DD）' });
      }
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
      if (b.title !== undefined) {
        if (typeof b.title !== 'string' || !b.title.trim()) return sendJson(res, 400, { error: '里程碑标题不能为空' });
        if (b.title.trim().length > GOAL_LIMITS.milestoneTitle) return sendJson(res, 400, { error: `里程碑标题不能超过 ${GOAL_LIMITS.milestoneTitle} 字` });
      }
      if (b.due !== undefined && b.due !== null && b.due !== '' && !isValidDateStr(b.due)) {
        return sendJson(res, 400, { error: '里程碑截止日期格式不正确（应为 YYYY-MM-DD）' });
      }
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

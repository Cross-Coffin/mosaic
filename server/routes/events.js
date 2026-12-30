// 事件路由：CRUD + 完成态 + 闹钟动作(stop/snooze) + 今日延期
'use strict';

const { store, persist, uid, now } = require('../store');
const { todayStr, validateEventBody, isMultiDaySpan, eventStartDay, eventEndDay } = require('../dates');
const {
  REMINDER_LEAD_DEFAULT_MIN, SNOOZE_MAX_MIN,
  clampReminderLead, buildReminderTracks, initialReminderFields, initialTrackFields,
} = require('../reminders');
const { sendJson, readBody } = require('../http');
const { moveToTrash } = require('./trash');
const { ACHIEVEMENT_ERROR, isAchievement } = require('../achievements');

// 区间重叠判断：[s1,e1) 与 [s2,e2) 重叠 <=> s1<e2 && s2<e1
function overlap(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}

// 时间冲突检测：找出与 [start,end) 重叠的其它未完成事件
function findConflicts(start, end, excludeId) {
  return store.events.filter((ev) => {
    if (ev.id === excludeId) return false;
    if (ev.completed || ev.achievementKind) return false;
    return overlap(start, end, ev.start, ev.end);
  });
}

module.exports = async function handleEvents({ method, id, sub, subId, url, req, res }) {
  if (method === 'GET' && !id) {
    // 可选 ?from=&to= 过滤（按日期，闭区间相交）
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    let list = store.events;
    if (from || to) {
      list = list.filter((ev) => {
        if (from && eventEndDay(ev) < from) return false;
        if (to && eventStartDay(ev) > to) return false;
        return true;
      });
    }
    return sendJson(res, 200, list);
  }

  if (method === 'POST' && !id) {
    const b = await readBody(req);
    const problem = validateEventBody(b);
    if (problem) return sendJson(res, 400, { error: problem });
    const conflicts = findConflicts(b.start, b.end, null);
    const ev = {
      id: uid(),
      title: b.title.trim(),
      description: (b.description || '').trim(),
      start: b.start,
      end: b.end,
      allDay: !!b.allDay,
      location: (b.location || '').trim(),
      type: b.type || 'other',
      important: !!b.important,
      urgent: !!b.urgent,
      completed: false,
      deferredDates: [],
      createdAt: now(),
      updatedAt: now(),
    };
    if (isMultiDaySpan(b.start, b.end)) {
      ev.reminderTracks = buildReminderTracks(b, null, b.start, b.end, false);
      Object.assign(ev, initialReminderFields(false, REMINDER_LEAD_DEFAULT_MIN, b.start, false));
    } else {
      ev.reminderTracks = null;
      Object.assign(ev, initialReminderFields(b.reminderEnabled, b.reminderMinutes, b.start, false, b.reminderSnoozeMin));
    }
    store.events.push(ev);
    persist('events');
    return sendJson(res, 201, { event: ev, conflicts });
  }

  if (id && method === 'PUT' && !sub) {
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '事件不存在' });
    if (isAchievement(store.events[idx])) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req);
    const problem = validateEventBody(b);
    if (problem) return sendJson(res, 400, { error: problem });
    const conflicts = findConflicts(b.start, b.end, id);
    const prev = store.events[idx];
    const nextEnabled = b.reminderEnabled !== undefined ? !!b.reminderEnabled : !!prev.reminderEnabled;
    const nextLead = clampReminderLead(b.reminderMinutes !== undefined ? b.reminderMinutes : prev.reminderMinutes, prev.reminderMinutes);
    const configChanged = nextEnabled !== !!prev.reminderEnabled ||
      (nextEnabled && nextLead !== clampReminderLead(prev.reminderMinutes, REMINDER_LEAD_DEFAULT_MIN)) ||
      b.start !== prev.start || !prev.reminderStatus;
    const reminderPatch = { reminderEnabled: nextEnabled, reminderMinutes: nextLead };
    if (isMultiDaySpan(b.start, b.end)) {
      reminderPatch.reminderTracks = buildReminderTracks(b, prev, b.start, b.end, prev.completed);
      Object.assign(reminderPatch, initialReminderFields(false, REMINDER_LEAD_DEFAULT_MIN, b.start, true));
    } else {
      reminderPatch.reminderTracks = null;
      if (prev.reminderTracks) {
        // 从跨天切回单日：优先沿用开始前提醒开关
        const st = prev.reminderTracks.start || {};
        reminderPatch.reminderEnabled = b.reminderEnabled !== undefined ? nextEnabled : !!st.enabled;
        reminderPatch.reminderMinutes = clampReminderLead(b.reminderMinutes !== undefined ? b.reminderMinutes : (st.minutes != null ? st.minutes : nextLead), nextLead);
        Object.assign(reminderPatch, initialReminderFields(reminderPatch.reminderEnabled, reminderPatch.reminderMinutes, b.start, prev.completed, st.snoozeMin || prev.reminderSnoozeMin));
      } else if (configChanged) {
        Object.assign(reminderPatch, initialReminderFields(nextEnabled, nextLead, b.start, prev.completed, prev.reminderSnoozeMin));
      }
    }
    store.events[idx] = Object.assign({}, prev, {
      title: b.title.trim(),
      description: (b.description || '').trim(),
      start: b.start,
      end: b.end,
      allDay: !!b.allDay,
      location: (b.location || '').trim(),
      type: b.type || 'other',
      important: !!b.important,
      urgent: !!b.urgent,
      updatedAt: now(),
    }, reminderPatch);
    persist('events');
    return sendJson(res, 200, { event: store.events[idx], conflicts });
  }

  // 闹钟动作：stop = 停止本次提醒；snooze = N 分钟后再提醒（1–1440 分钟，上限 24h）；track = start / due（跨天双提醒）
  if (id && sub === 'reminder' && method === 'POST') {
    const ev = store.events.find((e) => e.id === id);
    if (!ev) return sendJson(res, 404, { error: '事件不存在' });
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    const trkKey = (b.track === 'start' || b.track === 'due') && ev.reminderTracks ? b.track : null;
    if (trkKey) {
      const t = ev.reminderTracks[trkKey];
      if (b.action === 'stop') {
        t.enabled = false;
        t.status = 'off';
        t.nextAt = null;
      } else if (b.action === 'snooze') {
        const m = Number(b.minutes);
        if (!Number.isInteger(m) || m < 1 || m > SNOOZE_MAX_MIN) {
          return sendJson(res, 400, { error: '稍后提醒分钟数需为 1–1440（24 小时）之间的整数' });
        }
        t.enabled = true;
        t.status = 'scheduled';
        t.nextAt = Date.now() + m * 60000;
        t.snoozeMin = m;
      } else {
        return sendJson(res, 400, { error: '不支持的提醒操作（仅支持 stop / snooze）' });
      }
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { ok: true, event: ev });
    }
    if (b.action === 'stop') {
      ev.reminderEnabled = false;
      ev.reminderStatus = 'off';
      ev.reminderNextAt = null;
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { ok: true, event: ev });
    }
    if (b.action === 'snooze') {
      const m = Number(b.minutes);
      if (!Number.isInteger(m) || m < 1 || m > SNOOZE_MAX_MIN) {
        return sendJson(res, 400, { error: '稍后提醒分钟数需为 1–1440（24 小时）之间的整数' });
      }
      ev.reminderEnabled = true;
      ev.reminderStatus = 'scheduled';
      ev.reminderNextAt = Date.now() + m * 60000;
      ev.reminderSnoozeMin = m;
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { ok: true, event: ev });
    }
    return sendJson(res, 400, { error: '不支持的提醒操作（仅支持 stop / snooze）' });
  }

  // 今日延期：date 当天不再在今日列表显示、不触发提醒（轨道状态保留），次日及截止前自动恢复
  if (id && sub === 'defer' && method === 'POST') {
    const ev = store.events.find((e) => e.id === id);
    if (!ev) return sendJson(res, 404, { error: '事件不存在' });
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    const ds = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : todayStr();
    const set = new Set(Array.isArray(ev.deferredDates) ? ev.deferredDates : []);
    if (b.deferred === false) set.delete(ds); else set.add(ds);
    ev.deferredDates = Array.from(set).sort();
    ev.updatedAt = now();
    persist('events');
    return sendJson(res, 200, { ok: true, event: ev });
  }

  if (id && method === 'DELETE' && !sub) {
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '事件不存在' });
    if (isAchievement(store.events[idx])) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const item = moveToTrash('event', store.events[idx]);
    store.events.splice(idx, 1);
    persist('events');
    persist('trash');
    return sendJson(res, 200, { ok: true, trashId: item.id });
  }

  if (id && sub === 'complete' && method === 'PATCH') {
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx < 0) return sendJson(res, 404, { error: '事件不存在' });
    if (isAchievement(store.events[idx])) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    const ev = store.events[idx];
    ev.completed = !!b.completed;
    if (ev.completed) ev.completedAt = now();
    else delete ev.completedAt;
    if (ev.completed) {
      // 完成即停：单日轨与跨天双轨里待响 / 正在响的提醒都停止
      if (ev.reminderStatus === 'scheduled' || ev.reminderStatus === 'ringing') {
        ev.reminderStatus = 'stopped';
        ev.reminderNextAt = null;
      }
      if (ev.reminderTracks) {
        for (const k of ['start', 'due']) {
          const t = ev.reminderTracks[k];
          if (t && (t.status === 'scheduled' || t.status === 'ringing')) { t.status = 'stopped'; t.nextAt = null; }
        }
      }
    } else {
      // 取消完成：把「因完成而停止」的提醒按当前时间重新排程（时刻已过的会自然变成 expired）；
      // 已错过 / 已过期 / 用户手动停止（enabled=false）的提醒不复活
      if (ev.reminderTracks) {
        for (const k of ['start', 'due']) {
          const t = ev.reminderTracks[k];
          if (t && t.enabled && t.status === 'stopped') {
            const baseTime = k === 'start' ? ev.start : ev.end;
            Object.assign(t, initialTrackFields(true, t.minutes, baseTime, false, t.snoozeMin));
          }
        }
      } else if (ev.reminderEnabled && ev.reminderStatus === 'stopped') {
        Object.assign(ev, initialReminderFields(true, ev.reminderMinutes, ev.start, false, ev.reminderSnoozeMin));
      }
    }
    ev.updatedAt = now();
    persist('events');
    return sendJson(res, 200, { event: ev });
  }

  return false;
};

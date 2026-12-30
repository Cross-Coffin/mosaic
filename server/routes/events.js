// 事件路由：CRUD + 完成态 + 闹钟动作(stop/snooze) + 今日延期 + 重复日程（单次跳过 / 顺延）
'use strict';

const { store, persist, uid, now } = require('../store');
const { todayStr, validateEventBody, isMultiDaySpan, eventStartDay, eventEndDay, isValidDateStr } = require('../dates');
const {
  REMINDER_LEAD_DEFAULT_MIN, SNOOZE_MAX_MIN,
  clampReminderLead, buildReminderTracks, initialReminderFields, initialTrackFields,
} = require('../reminders');
const { sendJson, readBody } = require('../http');
const { moveToTrash } = require('./trash');
const { ACHIEVEMENT_ERROR, isAchievement } = require('../achievements');
const {
  normalizeRepeat, expandEvents, resolveEvent, splitOccurrenceId, addDays,
} = require('../recurrence');

// 区间重叠判断：[s1,e1) 与 [s2,e2) 重叠 <=> s1<e2 && s2<e1
function overlap(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}

// 时间冲突检测：找出与 [start,end) 重叠的其它未完成事件
// 重复日程：候选按规则展开未来 90 天（或到截止日），与现有事件展开结果逐一比对；excludeId 传主记录 id 可排除整个系列
function findConflicts(start, end, excludeId, repeat) {
  const excludeMaster = excludeId ? splitOccurrenceId(excludeId).masterId : null;
  const startDay = eventStartDay({ start });
  const endDay = eventEndDay({ end });
  let candidates = [{ start, end }];
  if (repeat) {
    const horizon = addDays(startDay, 90);
    const until = repeat.until && repeat.until < horizon ? repeat.until : horizon;
    const candidate = { id: '__candidate__', start, end, repeat };
    const expanded = expandEvents([candidate], startDay, addDays(until, 2));
    candidates = expanded.map((o) => ({ start: o.start, end: o.end }));
    if (!candidates.length) candidates = [{ start, end }];
  }
  const lastDay = candidates.reduce((m, c) => (eventEndDay(c) > m ? eventEndDay(c) : m), endDay);
  const existing = expandEvents(store.events, startDay, lastDay);
  const seen = new Set();
  const out = [];
  for (const c of candidates) {
    for (const ev of existing) {
      if (ev.achievementKind || ev.completed) continue;
      if (excludeMaster && (ev.id === excludeMaster || ev.seriesId === excludeMaster)) continue;
      if (!overlap(c.start, c.end, ev.start, ev.end)) continue;
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      out.push(ev);
    }
  }
  return out;
}

module.exports = async function handleEvents({ method, id, sub, subId, url, req, res }) {
  if (method === 'GET' && !id) {
    // ?scope=series：只返回重复日程的主记录（模板），供前端编辑/撤销单次调整
    if (url.searchParams.get('scope') === 'series') {
      return sendJson(res, 200, store.events.filter((ev) => ev.repeat && !ev.achievementKind));
    }
    // 可选 ?from=&to= 过滤（按日期，闭区间相交）；重复日程展开为区间内的每一次
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    return sendJson(res, 200, expandEvents(store.events, from || null, to || null));
  }

  if (method === 'POST' && !id) {
    const b = await readBody(req);
    const problem = validateEventBody(b);
    if (problem) return sendJson(res, 400, { error: problem });
    const rep = normalizeRepeat(b.repeat, b.start, b.end);
    if (rep.error) return sendJson(res, 400, { error: rep.error });
    const repeat = rep.repeat;
    const conflicts = findConflicts(b.start, b.end, null, repeat);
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
      repeat: null,
      createdAt: now(),
      updatedAt: now(),
    };
    if (repeat) {
      // 重复主记录：开始/结束是系列的锚点，单次状态按 occurrenceDate 存在主记录上
      ev.repeat = repeat;
      ev.skippedOccurrences = [];
      ev.occurrenceMoves = {};
      ev.completedOccurrences = [];
      ev.completedAtOccurrences = {};
      ev.occurrenceReminders = {};
      ev.reminderTracks = null;
      Object.assign(ev, initialReminderFields(b.reminderEnabled, b.reminderMinutes, b.start, false, b.reminderSnoozeMin));
    } else if (isMultiDaySpan(b.start, b.end)) {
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
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const idx = store.events.findIndex((e) => e.id === resolved.master.id);
    const prev = store.events[idx];
    if (isAchievement(prev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req);
    const problem = validateEventBody(b);
    if (problem) return sendJson(res, 400, { error: problem });
    const repeatInput = Object.prototype.hasOwnProperty.call(b, 'repeat') ? b.repeat : (prev.repeat || null);
    const rep = normalizeRepeat(repeatInput, b.start, b.end);
    if (rep.error) return sendJson(res, 400, { error: rep.error });
    const repeat = rep.repeat;
    const conflicts = findConflicts(b.start, b.end, prev.id, repeat);
    const nextEnabled = b.reminderEnabled !== undefined ? !!b.reminderEnabled : !!prev.reminderEnabled;
    const nextLead = clampReminderLead(b.reminderMinutes !== undefined ? b.reminderMinutes : prev.reminderMinutes, prev.reminderMinutes);
    const baseCompleted = repeat ? false : prev.completed;
    const configChanged = nextEnabled !== !!prev.reminderEnabled ||
      (nextEnabled && nextLead !== clampReminderLead(prev.reminderMinutes, REMINDER_LEAD_DEFAULT_MIN)) ||
      b.start !== prev.start || !prev.reminderStatus ||
      (!!repeat && (!!prev.completed || !prev.repeat));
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
        Object.assign(reminderPatch, initialReminderFields(reminderPatch.reminderEnabled, reminderPatch.reminderMinutes, b.start, baseCompleted, st.snoozeMin || prev.reminderSnoozeMin));
      } else if (configChanged) {
        Object.assign(reminderPatch, initialReminderFields(nextEnabled, nextLead, b.start, baseCompleted, prev.reminderSnoozeMin));
      }
    }
    const next = Object.assign({}, prev, {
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
    if (repeat) {
      next.repeat = repeat;
      next.completed = false;
      delete next.completedAt;
      next.skippedOccurrences = Array.isArray(prev.skippedOccurrences) ? prev.skippedOccurrences : [];
      next.occurrenceMoves = prev.occurrenceMoves && typeof prev.occurrenceMoves === 'object' && !Array.isArray(prev.occurrenceMoves) ? prev.occurrenceMoves : {};
      next.completedOccurrences = Array.isArray(prev.completedOccurrences) ? prev.completedOccurrences : [];
      next.completedAtOccurrences = prev.completedAtOccurrences && typeof prev.completedAtOccurrences === 'object' && !Array.isArray(prev.completedAtOccurrences) ? prev.completedAtOccurrences : {};
      next.occurrenceReminders = prev.occurrenceReminders && typeof prev.occurrenceReminders === 'object' && !Array.isArray(prev.occurrenceReminders) ? prev.occurrenceReminders : {};
      const repeatChanged = !prev.repeat || JSON.stringify(prev.repeat) !== JSON.stringify(repeat);
      const timeChanged = String(prev.start || '').slice(11, 16) !== String(b.start || '').slice(11, 16) ||
        String(prev.end || '').slice(11, 16) !== String(b.end || '').slice(11, 16);
      if (repeatChanged || timeChanged || configChanged) next.occurrenceReminders = {};
    } else {
      next.repeat = null;
      if (prev.repeat) {
        // 重复系列改回单次：按新的开始时间重新排单次提醒，单次完成态从零开始
        next.completed = false;
        delete next.completedAt;
        Object.assign(next, initialReminderFields(next.reminderEnabled, next.reminderMinutes, b.start, false, prev.reminderSnoozeMin));
      }
    }
    store.events[idx] = next;
    persist('events');
    return sendJson(res, 200, { event: next, conflicts });
  }

  // 闹钟动作：stop = 停止本次提醒；snooze = N 分钟后再提醒（1–1440 分钟，上限 24h）；track = start / due（跨天双提醒）
  // 重复日程的 id 是展开后的 "主记录id~原始日期"，动作只影响这一次（存在主记录的 occurrenceReminders 上）
  if (id && sub === 'reminder' && method === 'POST') {
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const ev = resolved.master;
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    if (resolved.occurrenceDate) {
      if (b.action !== 'stop' && b.action !== 'snooze') {
        return sendJson(res, 400, { error: '不支持的提醒操作（仅支持 stop / snooze）' });
      }
      if (!ev.occurrenceReminders || typeof ev.occurrenceReminders !== 'object' || Array.isArray(ev.occurrenceReminders)) ev.occurrenceReminders = {};
      const key = resolved.occurrenceDate;
      if (b.action === 'stop') {
        ev.occurrenceReminders[key] = Object.assign({}, ev.occurrenceReminders[key] || {}, { status: 'off', nextAt: null });
      } else {
        const m = Number(b.minutes);
        if (!Number.isInteger(m) || m < 1 || m > SNOOZE_MAX_MIN) {
          return sendJson(res, 400, { error: '稍后提醒分钟数需为 1–1440（24 小时）之间的整数' });
        }
        ev.occurrenceReminders[key] = Object.assign({}, ev.occurrenceReminders[key] || {}, { status: 'scheduled', nextAt: Date.now() + m * 60000, snoozeMin: m });
      }
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { ok: true, event: ev });
    }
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
  // 重复日程（id 带 ~日期）：这一次顺延到明天（deferred:false 撤销，回到原始日期）
  if (id && sub === 'defer' && method === 'POST') {
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const ev = resolved.master;
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    if (resolved.occurrenceDate) {
      const origin = resolved.occurrenceDate;
      const moves = ev.occurrenceMoves && typeof ev.occurrenceMoves === 'object' && !Array.isArray(ev.occurrenceMoves) ? ev.occurrenceMoves : {};
      if (b.deferred === false) {
        delete moves[origin];
      } else {
        const current = isValidDateStr(moves[origin]) ? moves[origin] : origin;
        moves[origin] = addDays(current, 1);
      }
      ev.occurrenceMoves = moves;
      if (ev.occurrenceReminders && typeof ev.occurrenceReminders === 'object' && !Array.isArray(ev.occurrenceReminders)) delete ev.occurrenceReminders[origin];
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { ok: true, event: ev });
    }
    if (ev.repeat) return sendJson(res, 400, { error: '重复日程的顺延需指定具体的一次' });
    const ds = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : todayStr();
    const set = new Set(Array.isArray(ev.deferredDates) ? ev.deferredDates : []);
    if (b.deferred === false) set.delete(ds); else set.add(ds);
    ev.deferredDates = Array.from(set).sort();
    ev.updatedAt = now();
    persist('events');
    return sendJson(res, 200, { ok: true, event: ev });
  }

  // 跳过本次（仅重复日程的某一次）：这一次不再出现、不计入统计、不提醒；skipped:false 恢复
  if (id && sub === 'skip' && method === 'POST') {
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const ev = resolved.master;
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    if (!ev.repeat || !resolved.occurrenceDate) return sendJson(res, 400, { error: '仅重复日程支持跳过本次' });
    const b = await readBody(req).catch(() => ({}));
    const origin = resolved.occurrenceDate;
    const set = new Set(Array.isArray(ev.skippedOccurrences) ? ev.skippedOccurrences : []);
    if (b.skipped === false) set.delete(origin); else set.add(origin);
    ev.skippedOccurrences = Array.from(set).sort();
    // 跳过时把这一次的顺延也清掉：恢复时回到原始日期
    if (b.skipped !== false && ev.occurrenceMoves && typeof ev.occurrenceMoves === 'object' && !Array.isArray(ev.occurrenceMoves)) delete ev.occurrenceMoves[origin];
    if (ev.occurrenceReminders && typeof ev.occurrenceReminders === 'object' && !Array.isArray(ev.occurrenceReminders)) delete ev.occurrenceReminders[origin];
    ev.updatedAt = now();
    persist('events');
    return sendJson(res, 200, { ok: true, event: ev });
  }

  if (id && method === 'DELETE' && !sub) {
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const idx = store.events.findIndex((e) => e.id === resolved.master.id);
    if (isAchievement(store.events[idx])) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const item = moveToTrash('event', store.events[idx]);
    store.events.splice(idx, 1);
    persist('events');
    persist('trash');
    return sendJson(res, 200, { ok: true, trashId: item.id });
  }

  if (id && sub === 'complete' && method === 'PATCH') {
    const resolved = resolveEvent(store.events, id);
    if (!resolved) return sendJson(res, 404, { error: '事件不存在' });
    const idx = store.events.findIndex((e) => e.id === resolved.master.id);
    const ev = store.events[idx];
    if (isAchievement(ev)) return sendJson(res, 400, { error: ACHIEVEMENT_ERROR });
    const b = await readBody(req).catch(() => ({}));
    if (resolved.occurrenceDate) {
      const origin = resolved.occurrenceDate;
      const willDone = !!b.completed;
      const set = new Set(Array.isArray(ev.completedOccurrences) ? ev.completedOccurrences : []);
      const atMap = ev.completedAtOccurrences && typeof ev.completedAtOccurrences === 'object' && !Array.isArray(ev.completedAtOccurrences) ? ev.completedAtOccurrences : {};
      if (willDone) { set.add(origin); atMap[origin] = now(); }
      else { set.delete(origin); delete atMap[origin]; }
      ev.completedOccurrences = Array.from(set).sort();
      ev.completedAtOccurrences = atMap;
      if (!ev.occurrenceReminders || typeof ev.occurrenceReminders !== 'object' || Array.isArray(ev.occurrenceReminders)) ev.occurrenceReminders = {};
      const st = ev.occurrenceReminders[origin];
      if (willDone) {
        if (st && (st.status === 'scheduled' || st.status === 'ringing')) { st.status = 'stopped'; st.nextAt = null; }
      } else if (st && st.status === 'stopped') {
        delete ev.occurrenceReminders[origin];
      }
      ev.updatedAt = now();
      persist('events');
      return sendJson(res, 200, { event: ev });
    }
    if (ev.repeat) return sendJson(res, 400, { error: '重复日程需指定具体的一次' });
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

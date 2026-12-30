// Mosaic 统计：按时间范围聚合完成率、类型/象限分布、计划/完成时长、每日趋势与情绪关联
'use strict';

const { store } = require('./store');
const { todayStr, dateStrDaysAgo, eventStartDay, moodAnchor, sortMoods } = require('./dates');
const { expandEvents } = require('./recurrence');

// 情绪分值只用于「情绪与完成率」的轻量对照，不代表心理测量
const MOOD_SCORE = {
  excited: 5, proud: 5, loved: 5, happy: 5,
  calm: 4, healed: 4,
  neutral: 3,
  tired: 2, sad: 2, anxious: 2,
  angry: 1, wronged: 1,
};

function eventMinutes(ev) {
  if (ev.allDay || !ev.start || !ev.end) return 0;
  return Math.max(0, Math.round((new Date(ev.end) - new Date(ev.start)) / 60000));
}

function computeStats(days = 30) {
  const requested = Number(days);
  const span = Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 0; // 0 = 全部时段
  const today = todayStr();
  const from = span ? dateStrDaysAgo(span) : '';
  const inPeriod = (dateStr) => (!from || dateStr >= from) && dateStr <= today;

  // 成就事件是派生记录，不进入数据统计（只在日历与拼图里出现）
  // 重复日程按规则展开为区间内的每一次：完成一次算一次、跳过的不算、顺延的按顺延后的日期算
  const events = expandEvents(store.events, from || null, today).filter((ev) => !ev.achievementKind && inPeriod(eventStartDay(ev)));
  const total = events.length;
  const completed = events.filter((e) => e.completed).length;
  const pending = total - completed;

  const byType = {};
  const byQuadrant = { q1: 0, q2: 0, q3: 0, q4: 0 };
  const typeDuration = {}; // 各类型计划时长（分钟）
  const typeCompletedDuration = {};
  let plannedMinutes = 0;
  let completedMinutes = 0;

  for (const ev of events) {
    const t = ev.type || 'other';
    byType[t] = (byType[t] || 0) + 1;
    if (ev.important && ev.urgent) byQuadrant.q1++;
    else if (ev.important && !ev.urgent) byQuadrant.q2++;
    else if (!ev.important && ev.urgent) byQuadrant.q3++;
    else byQuadrant.q4++;

    const mins = eventMinutes(ev);
    if (mins > 0) {
      typeDuration[t] = (typeDuration[t] || 0) + mins;
      plannedMinutes += mins;
      if (ev.completed) {
        completedMinutes += mins;
        typeCompletedDuration[t] = (typeCompletedDuration[t] || 0) + mins;
      }
    }
  }

  // 每日完成趋势：最近 span 天（全部时段时展示最近 30 天）
  const trendDays = span || 30;
  const daily = [];
  const perDay = {};
  for (const ev of events) {
    const d = eventStartDay(ev);
    if (!perDay[d]) perDay[d] = { total: 0, completed: 0 };
    perDay[d].total++;
    if (ev.completed) perDay[d].completed++;
  }
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = dateStrDaysAgo(i + 1);
    const p = perDay[d] || { total: 0, completed: 0 };
    daily.push({ date: d, total: p.total, completed: p.completed, rate: p.total ? Math.round((p.completed / p.total) * 100) : 0 });
  }

  // 情绪：一天可多条，按天取当天最后一次
  const byDay = {};
  for (const m of sortMoods(store.moods)) {
    const d = moodAnchor(m).date;
    if (d > today) continue;
    if (from && d < from) continue;
    byDay[d] = m; // 升序遍历，后写入覆盖 → 当天最后一次
  }
  const moodDates = Object.keys(byDay).sort();
  const moodTrend = moodDates.map((date) => ({ date, mood: byDay[date].mood }));

  const moodCounts = {};
  for (const date of moodDates) {
    const m = byDay[date];
    moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;
  }

  // 情绪与完成率关联：按「当天最后一次情绪」分组，看当天日程的完成率
  const moodGroups = {};
  for (const date of moodDates) {
    const mood = byDay[date].mood;
    const p = perDay[date] || { total: 0, completed: 0 };
    if (!p.total) continue; // 当天没有日程的日子不参与关联
    if (!moodGroups[mood]) moodGroups[mood] = { mood, days: 0, events: 0, completed: 0 };
    moodGroups[mood].days++;
    moodGroups[mood].events += p.total;
    moodGroups[mood].completed += p.completed;
  }
  const moodCompletion = Object.values(moodGroups)
    .map((g) => ({
      mood: g.mood,
      days: g.days,
      events: g.events,
      completionRate: g.events ? Math.round((g.completed / g.events) * 100) : 0,
      // 「其他」不是一种可度量情绪，没有分值（null），不能当 0 分拉低整体均值
      score: Object.prototype.hasOwnProperty.call(MOOD_SCORE, g.mood) ? MOOD_SCORE[g.mood] : null,
    }))
    .sort((a, b) => b.days - a.days);

  return {
    days: span,
    from: from || null,
    to: today,
    total,
    completed,
    pending,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    byType,
    byQuadrant,
    typeDuration,
    typeCompletedDuration,
    plannedMinutes,
    completedMinutes,
    durationCompletionRate: plannedMinutes ? Math.round((completedMinutes / plannedMinutes) * 100) : 0,
    daily,
    moodTrend,
    moodCounts,
    moodCompletion,
  };
}

module.exports = { computeStats };

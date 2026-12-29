// Mosaic 统计：完成率、类型/象限分布、计划时长、近 N 天情绪趋势
'use strict';

const { store } = require('./store');
const { todayStr } = require('./dates');

function computeStats(days = 30) {
  const total = store.events.length;
  const completed = store.events.filter((e) => e.completed).length;
  const pending = total - completed;

  const byType = {};
  const byQuadrant = { q1: 0, q2: 0, q3: 0, q4: 0 };
  const typeDuration = {}; // 各类型计划时长（分钟）
  let plannedMinutes = 0;

  for (const ev of store.events) {
    const t = ev.type || 'other';
    byType[t] = (byType[t] || 0) + 1;
    if (ev.important && ev.urgent) byQuadrant.q1++;
    else if (ev.important && !ev.urgent) byQuadrant.q2++;
    else if (!ev.important && ev.urgent) byQuadrant.q3++;
    else byQuadrant.q4++;

    if (!ev.allDay && ev.start && ev.end) {
      const mins = Math.max(0, Math.round((new Date(ev.end) - new Date(ev.start)) / 60000));
      typeDuration[t] = (typeDuration[t] || 0) + mins;
      plannedMinutes += mins;
    }
  }

  // 情绪趋势（一天可多条，按天取当天最后一次）
  const cut = todayStr();
  const byDay = {};
  for (const m of store.moods) {
    if (m.date > cut) continue;
    byDay[m.date] = m; // 升序遍历，后写入覆盖 → 当天最后一次
  }
  const moodTrend = Object.keys(byDay)
    .sort()
    .slice(-days)
    .map((date) => ({ date, mood: byDay[date].mood }));

  return {
    total,
    completed,
    pending,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    byType,
    byQuadrant,
    typeDuration,
    plannedMinutes,
    moodTrend,
  };
}

module.exports = { computeStats };

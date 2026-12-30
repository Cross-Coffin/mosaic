// 全局搜索：GET /api/search?q=关键词&limit=20 —— 跨日程 / 目标 / 里程碑 / 情绪记录
'use strict';

const { store } = require('../store');
const { sendJson } = require('../http');
const { repeatText } = require('../recurrence');

function includesQ(text, q) {
  return typeof text === 'string' && text.toLowerCase().includes(q);
}

module.exports = function handleSearch({ method, url, res }) {
  if (method !== 'GET') return false;
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const rawLimit = Number(url.searchParams.get('limit') || 20);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(50, Math.floor(rawLimit)) : 20;
  if (!q) return sendJson(res, 200, { query: '', total: 0, items: [] });

  const items = [];
  for (const ev of store.events) {
    if (ev.achievementKind) continue; // 成就事件不参与搜索
    if (includesQ(ev.title, q) || includesQ(ev.description, q) || includesQ(ev.location, q)) {
      const start = String(ev.start || '');
      const when = start ? `${start.slice(0, 10)}${ev.allDay ? ' 全天' : ' ' + start.slice(11, 16)}` : '';
      items.push({
        type: 'event',
        id: ev.id,
        title: ev.title,
        subtitle: [when, ev.repeat ? repeatText(ev) : '', ev.location].filter(Boolean).join(' · '),
        date: start.slice(0, 10),
        completed: !!ev.completed,
      });
    }
  }
  for (const g of store.goals) {
    const milestoneHit = (g.milestones || []).some((m) => includesQ(m.title, q));
    if (includesQ(g.title, q) || includesQ(g.description, q) || milestoneHit) {
      items.push({
        type: 'goal',
        id: g.id,
        title: g.title,
        subtitle: [g.archived ? '已收录' : (g.done ? '已达成' : '进行中'), g.deadline ? `截止 ${g.deadline}` : ''].filter(Boolean).join(' · '),
        date: g.deadline || '',
        archived: !!g.archived,
      });
    }
  }
  for (const m of store.moods) {
    if (includesQ(m.note, q) || includesQ(m.extra, q) || includesQ(m.mood, q)) {
      items.push({
        type: 'mood',
        id: m.id,
        title: m.note || m.extra || m.mood,
        subtitle: `${m.date || ''} ${m.time || ''}`.trim(),
        date: m.date || '',
      });
    }
  }
  items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return sendJson(res, 200, { query: q, total: items.length, items: items.slice(0, limit) });
};

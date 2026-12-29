// Mosaic · 统计视图：时间范围、完成率、计划/完成时长、每日趋势、情绪关联
import { TYPE_COLOR, TYPE_LABEL } from '../shared/util.js';
import { $, $$, api, emptyState, state, toast } from './core.js';
import { moodEmoji, moodLabel } from './mood.js';
import { renderHallPreview, syncHallEntryBadge } from './hall.js';
import { renderMosaic } from './mosaic.js';

function fmtHours(minutes) {
  const m = Number(minutes) || 0;
  if (m >= 600) return (m / 60).toFixed(0) + 'h';
  return (m / 60).toFixed(1) + 'h';
}

function statCard(tone, en, num, lbl) {
  return `<div class="stat-card tone-${tone}">
    <div class="stat-top"><span class="stat-mark"><i></i><i></i><i></i><i></i></span><span class="stat-en">${en}</span></div>
    <div class="num">${num}</div><div class="lbl">${lbl}</div>
  </div>`;
}

function renderTrend(daily) {
  const box = $('#stat-trend');
  if (!box) return;
  if (!daily || !daily.some((d) => d.total > 0)) {
    box.innerHTML = emptyState('这段时间还没有日程');
    return;
  }
  const max = Math.max(1, ...daily.map((d) => d.total));
  box.innerHTML = `<div class="trend-bars">${daily.map((d) => {
    const hTotal = Math.max(2, Math.round((d.total / max) * 100));
    const hDone = d.total ? Math.round((d.completed / max) * 100) : 0;
    const tip = `${d.date} 完成 ${d.completed}/${d.total}${d.total ? ' · ' + d.rate + '%' : ''}`;
    return `<div class="trend-col" title="${tip}" aria-label="${tip}">
      <div class="trend-track"><i class="trend-fill" style="height:${hTotal}%"></i><i class="trend-done" style="height:${hDone}%"></i></div>
    </div>`;
  }).join('')}</div>
  <div class="trend-axis"><span>${daily[0].date.slice(5)}</span><span>${daily[daily.length - 1].date.slice(5)}</span></div>
  <div class="trend-legend"><span><i class="lg-total"></i>日程</span><span><i class="lg-done"></i>已完成</span></div>`;
}

function renderMoodCorrelation(list) {
  const box = $('#stat-mood-correlation');
  if (!box) return;
  if (!list || !list.length) {
    box.innerHTML = emptyState('同一天有情绪记录和日程时，这里会显示完成率');
    return;
  }
  box.innerHTML = `<div class="bar-chart">${list.map((g) => `
    <div class="bar-row" title="${g.days} 天 · ${g.events} 件日程">
      <span class="bar-name mood-corr-name">${moodEmoji(g.mood)} ${moodLabel(g.mood)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${g.completionRate}%;--bar-tone:#a29bfe"></div></div>
      <span class="bar-val">${g.completionRate}% · ${g.days}天</span>
    </div>`).join('')}</div>
    <div class="stat-note">按当天最后一次情绪分组，只统计当天有日程的日子</div>`;
}

function renderStats() {
  const s = state.stats || {};
  const rangeLabel = s.days === 0 ? '全部时段' : `近 ${s.days || 30} 天`;
  const cards = [
    statCard('violet', 'TOTAL', s.total || 0, `${rangeLabel} · 事件总数`),
    statCard('green', 'COMPLETION', `${s.completionRate || 0}%`, `已完成 ${s.completed || 0} · 待办 ${s.pending || 0}`),
    statCard('orange', 'PLANNED', fmtHours(s.plannedMinutes), '已规划时长（不含全天）'),
    statCard('blue', 'DONE TIME', fmtHours(s.completedMinutes), `时长完成率 ${s.durationCompletionRate || 0}%`),
  ].join('');
  $('#stat-cards').innerHTML = cards;

  renderTrend(s.daily || []);
  renderMoodCorrelation(s.moodCompletion || []);

  const byType = s.byType || {};
  const typeMax = Math.max(1, ...Object.values(byType));
  $('#stat-type').innerHTML = Object.keys(byType).length
    ? Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([t, n]) => `
        <div class="bar-row"><span class="bar-name">${TYPE_LABEL[t] || t}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((n / typeMax) * 100)}%;--bar-tone:${TYPE_COLOR[t] || '#a29bfe'}"></div></div>
          <span class="bar-val">${n}</span></div>`).join('')
    : emptyState('还没有事件');

  const byQ = s.byQuadrant || { q1: 0, q2: 0, q3: 0, q4: 0 };
  const qMax = Math.max(1, ...Object.values(byQ));
  const quads = [['q1', '重要 · 紧急', '#ff6b6b'], ['q2', '重要 · 不紧急', '#6c5ce7'], ['q3', '紧急 · 不重要', '#ffa94d'], ['q4', '不重要 · 不紧急', '#a8b0bf']];
  $('#stat-quadrant').innerHTML = quads.map(([k, name, color]) => `
    <div class="bar-row"><span class="bar-name">${name}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round(((byQ[k] || 0) / qMax) * 100)}%;--bar-tone:${color}"></div></div>
      <span class="bar-val">${byQ[k] || 0}</span></div>`).join('');

  renderHallPreview();
  syncHallEntryBadge();
  renderMosaic();
}

function updateStatsRangeUI() {
  $$('.range-btn[data-stats-days]').forEach((b) => {
    const active = Number(b.dataset.statsDays) === Number(state.statsDays);
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

async function setStatsRange(days) {
  const next = Number(days);
  if (!Number.isFinite(next) || next === state.statsDays) return;
  state.statsDays = next;
  updateStatsRangeUI();
  try {
    state.stats = await api('GET', '/stats?days=' + encodeURIComponent(next));
    renderStats();
  } catch (e) {
    toast(e.message || '统计加载失败');
  }
}

export { renderStats, updateStatsRangeUI, setStatsRange };

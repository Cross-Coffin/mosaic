// Mosaic · 「统计」视图
import { TYPE_COLOR, TYPE_LABEL } from '../shared/util.js';
import { $, emptyState, state } from './core.js';
import { renderHallPreview, syncHallEntryBadge } from './hall.js';

function renderStats() {
  const s = state.stats;
  if (!s) return;
  $('#stat-cards').innerHTML = `
    <div class="stat-card tone-violet">
      <div class="stat-top"><span class="stat-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="stat-en">TOTAL</span></div>
      <div class="num">${s.total}</div><div class="lbl">事件总数</div>
    </div>
    <div class="stat-card tone-green">
      <div class="stat-top"><span class="stat-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="stat-en">COMPLETION</span></div>
      <div class="num">${s.completionRate}%</div><div class="lbl">完成率</div>
    </div>
    <div class="stat-card tone-orange">
      <div class="stat-top"><span class="stat-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="stat-en">PENDING</span></div>
      <div class="num">${s.pending}</div><div class="lbl">待办事项</div>
    </div>
    <div class="stat-card tone-blue">
      <div class="stat-top"><span class="stat-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="stat-en">PLANNED</span></div>
      <div class="num">${(s.plannedMinutes / 60).toFixed(1)}h</div><div class="lbl">已规划时长</div>
    </div>`;

  // 类型分布
  const typeEntries = Object.entries(s.byType || {}).sort((a, b) => b[1] - a[1]);
  const maxType = Math.max(1, ...typeEntries.map(([, v]) => v));
  $('#stat-type').innerHTML = typeEntries.length
    ? typeEntries.map(([k, v]) => `
      <div class="bar-row" style="--bar-tone:${TYPE_COLOR[k] || '#a8b0bf'}">
        <div class="bar-name">${TYPE_LABEL[k] || k}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxType) * 100}%"></div></div>
        <div class="bar-val">${v} 项</div>
      </div>`).join('')
    : emptyState('暂无数据');

  // 象限分布
  const quadNames = { q1: '重要且紧急', q2: '重要不紧急', q3: '不重要但紧急', q4: '不重要不紧急' };
  const quadColors = { q1: '#ff6b6b', q2: '#4d96ff', q3: '#ffa94d', q4: '#a8b0bf' };
  const qEntries = Object.entries(s.byQuadrant || {});
  const maxQ = Math.max(1, ...qEntries.map(([, v]) => v));
  const qTotal = qEntries.reduce((sum, [, v]) => sum + v, 0);
  $('#stat-quadrant').innerHTML = qTotal
    ? qEntries.map(([k, v]) => `
      <div class="bar-row" style="--bar-tone:${quadColors[k]}">
        <div class="bar-name">${quadNames[k]}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxQ) * 100}%"></div></div>
        <div class="bar-val">${v} 项</div>
      </div>`).join('')
    : emptyState('暂无数据');

  renderHallPreview();
  syncHallEntryBadge();
}

export { renderStats };

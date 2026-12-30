// Mosaic · MOSAIC 只读详情浮层（盘点时查看事件 / 目标 / 里程碑，不提供任何编辑入口）
import { escapeHtml } from '../shared/util.js';
import { $, fmtStamp, repeatLabel } from './core.js';
import { goalProgress } from './goals.js';

const EVENT_TYPES = { work: '工作', study: '学习', life: '生活', health: '健康', other: '其他' };
const GOAL_TYPES = { long: '长期目标', short: '短期目标' };

let returnFocus = null;

function chips(items) {
  if (!items.length) return '';
  return `<div class="md-chips">${items.map((c) => `<span class="md-chip${c.done ? ' is-done' : ''}">${escapeHtml(c.text)}</span>`).join('')}</div>`;
}

function row(label, value) {
  if (!value) return '';
  return `<div class="md-row"><span class="md-label">${escapeHtml(label)}</span><span class="md-value">${escapeHtml(value)}</span></div>`;
}

function eventDetail(ev, brickDate) {
  const tags = [{ text: EVENT_TYPES[ev.type] || '其他' }];
  if (ev.important) tags.push({ text: '重要' });
  if (ev.urgent) tags.push({ text: '紧急' });
  if (ev.completed) tags.push({ text: '已完成', done: true });
  const rep = repeatLabel(ev);
  if (rep) tags.push({ text: rep });
  const start = ev.start ? fmtStamp(ev.start) : '—';
  const end = ev.end ? fmtStamp(ev.end) : '—';
  let remind = '';
  if (ev.reminderEnabled || (ev.reminderTracks && (ev.reminderTracks.start.enabled || ev.reminderTracks.due.enabled))) {
    const mins = Number(ev.reminderMinutes) || 0;
    remind = mins === 0 ? '准时' : (mins < 60 ? `提前 ${mins} 分钟` : `提前 ${Math.round((mins / 60) * 10) / 10} 小时`);
  }
  return {
    kicker: 'EVENT', icon: '#ico-today', accent: 'modal-event', title: ev.title || '未命名日程',
    html: chips(tags)
      + row('时间', start === end ? start : `${start} → ${end}`)
      + (brickDate && ev.repeat ? row('砖块日期', brickDate) : '')
      + row('地点', ev.location)
      + row('描述', ev.description)
      + row('提醒', remind),
  };
}

function goalDetail(g) {
  const { done, total, pct } = goalProgress(g);
  const tags = [{ text: GOAL_TYPES[g.type] || '长期目标' }, { text: `里程碑 ${done} / ${total}` }, { text: `完成 ${pct}%`, done: pct === 100 }];
  if (g.deadline) tags.push({ text: `截止 ${g.deadline}` });
  const list = (g.milestones || []).length
    ? `<div class="md-list">${g.milestones.map((m) => `<div class="md-ms${m.done ? ' is-done' : ''}"><span class="md-ms-dot" aria-hidden="true"></span><span class="md-ms-title">${escapeHtml(m.title)}</span>${m.due ? `<span class="md-ms-due">${escapeHtml(m.due)}</span>` : ''}</div>`).join('')}</div>`
    : '<div class="md-empty">暂无里程碑</div>';
  return {
    kicker: 'GOAL', icon: '#ico-goals', accent: 'modal-goal', title: g.title || '未命名目标',
    html: chips(tags) + row('描述', g.description) + list,
  };
}

function milestoneDetail(g, ms) {
  const { pct } = goalProgress(g);
  const tags = [{ text: g.title }, { text: ms.done ? '已完成' : '未完成', done: !!ms.done }, { text: `目标完成 ${pct}%` }];
  if (ms.due) tags.push({ text: `截止 ${ms.due}` });
  return {
    kicker: 'MILESTONE', icon: '#ico-goals', accent: 'modal-goal', title: ms.title || '未命名里程碑',
    html: chips(tags) + row('所属目标', g.title) + row('截止日期', ms.due) + row('状态', ms.done ? '已完成' : '未完成'),
  };
}

// 只读展示来源详情；不调用任何导航、不暴露保存 / 删除 / 输入控件
export function openMosaicDetail(kind, payload = {}) {
  const modal = $('#mosaic-detail');
  if (!modal) return;
  let detail = null;
  if (kind === 'event' && payload.event) detail = eventDetail(payload.event, payload.date);
  else if (kind === 'goal' && payload.goal) detail = goalDetail(payload.goal);
  else if (kind === 'milestone' && payload.goal && payload.milestone) detail = milestoneDetail(payload.goal, payload.milestone);
  if (!detail) return;

  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const card = modal.querySelector('.modal');
  card.classList.toggle('modal-event', detail.accent === 'modal-event');
  card.classList.toggle('modal-goal', detail.accent === 'modal-goal');
  $('#mosaic-detail-kicker').textContent = detail.kicker;
  $('#mosaic-detail-ico').setAttribute('href', detail.icon);
  $('#mosaic-detail-title').textContent = detail.title;
  $('#mosaic-detail-body').innerHTML = detail.html;
  modal.hidden = false;
  modal.querySelector('.modal-close').focus({ preventScroll: true });
}

export function closeMosaicDetail(restoreFocus = true) {
  const modal = $('#mosaic-detail');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  const back = returnFocus;
  returnFocus = null;
  if (!restoreFocus || !back) return;
  if (back.isConnected && !back.closest('[hidden]') && back.getClientRects().length > 0) {
    back.focus({ preventScroll: true });
  }
}

export function visibleMosaicDetail() {
  const modal = $('#mosaic-detail');
  return !!(modal && !modal.hidden);
}

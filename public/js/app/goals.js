// Mosaic · 「目标」列表与目标达成确认
import { escapeHtml } from '../shared/util.js';
import { celebrateGoal } from './achievements.js';
import { refresh } from './bind.js';
import { $, api, emptyState, fmtStamp, state, toast, todayStr } from './core.js';
import { hallGoals, syncHallEntryBadge } from './hall.js';

function goalProgress(g) {
  const done = g.milestones.filter((m) => m.done).length;
  const total = g.milestones.length;
  const achieved = !!g.done;
  // 里程碑只是阶段性结果：N 个里程碑 + 最后一步「达成目标」共 N+1 步，达成目标才到 100%
  const pct = achieved ? 100 : Math.round((done / (total + 1)) * 100);
  return { done, total, achieved, pct };
}

function renderGoals() {
  const list = $('#goal-list');
  const activeGoals = state.goals.filter((g) => !g.archived);
  syncHallEntryBadge();
  if (!activeGoals.length) {
    list.innerHTML = `<div class="goal-card goal-empty">${emptyState(hallGoals().length ? '暂无进行中的目标' : '暂无目标')}</div>`;
    return;
  }
  list.innerHTML = activeGoals.map((g, idx) => {
    const { done, total, achieved, pct } = goalProgress(g);
    const over = g.deadline && g.deadline < todayStr() && !achieved;
    const tone = g.type === 'short' ? 'short' : 'long';
    const complete = achieved;
    const ready = !achieved && done === total;
    const ms = g.milestones.map((m) => `
      <div class="ms ${m.done ? 'done' : ''}">
        <span class="chk" data-ms="${m.id}" data-goal="${g.id}" role="checkbox" tabindex="0" aria-checked="${m.done}" aria-label="标记里程碑：${escapeHtml(m.title)}"></span>
        <button type="button" class="ms-open" data-edit-ms="${m.id}" data-goal="${g.id}" title="点击编辑里程碑" aria-label="编辑里程碑：${escapeHtml(m.title)}">
          <span class="ms-title">${escapeHtml(m.title)}</span>
          ${m.done ? `<span class="ms-trophy" title="${m.doneAt ? '达成于 ' + escapeHtml(String(m.doneAt).slice(0, 10)) : '已达成'}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-trophy-pixel"/></svg></span>` : ''}
          <span class="ms-due">${m.due ? '截止 ' + escapeHtml(m.due) : ''}</span>
        </button>
      </div>`).join('');
    // 奖杯架：达成的里程碑每座一座小金杯，最多摆 5 座，其余折成 +N
    const shelf = done
      ? `<div class="goal-trophies" role="img" aria-label="已点亮 ${done} 座里程碑奖杯">${Array.from({ length: Math.min(done, 5) }, () => '<span class="goal-trophy" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#ico-trophy-pixel"/></svg></span>').join('')}${done > 5 ? `<span class="goal-trophy-more" aria-hidden="true">+${done - 5}</span>` : ''}</div>`
      : '';
    const meta = (g.deadline || g.description)
      ? `<div class="goal-meta">${g.deadline ? `<span class="goal-deadline ${over ? 'over' : ''}"><span class="deadline-tile" aria-hidden="true"></span>截止 ${escapeHtml(g.deadline)}${over ? ' · 已逾期' : ''}</span>` : ''}${g.description ? `<span class="goal-desc">${escapeHtml(g.description)}</span>` : ''}</div>`
      : '';
    return `
      <div class="goal-card ${tone}${complete ? ' complete' : ''}${ready ? ' ready' : ''}" style="--pct:${pct}">
        <div class="goal-top">
          <div class="goal-heading">
            <div class="goal-topline">
              <div class="goal-kicker">GOAL ${String(idx + 1).padStart(2, '0')}</div>
              <div class="goal-actions">
                <span class="goal-badge ${tone}">${g.type === 'short' ? '短期' : '长期'}</span>
                <button class="icon-btn" data-edit-goal="${g.id}" title="编辑目标" aria-label="编辑目标">✎</button>
                <button class="icon-btn danger" data-del-goal="${g.id}" title="删除目标" aria-label="删除目标"><svg class="icon-btn-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-trash-pixel"/></svg></button>
              </div>
            </div>
            <div class="goal-title">${escapeHtml(g.title)}</div>
            ${meta}
          </div>
          <div class="goal-ring" role="img" aria-label="目标完成度 ${pct}%" title="完成度 ${pct}%">
            <div class="goal-ring-inner"><span class="goal-pct">${pct}<small>%</small></span></div>
          </div>
        </div>
        <div class="milestones">${ms || '<div class="empty ms-empty">暂无里程碑</div>'}</div>
        <div class="ms-add">
          <input class="input" type="text" placeholder="＋ 添加里程碑" data-add-ms="${g.id}" aria-label="添加里程碑">
        </div>
        <div class="goal-foot">
          <div class="goal-foot-info">
            <span class="goal-aside-count"><b>${done}</b> / ${total} 里程碑</span>
            ${shelf}
            ${complete ? '<div class="goal-complete-pill"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-medal-ceremony"/></svg>目标达成</div>' : ''}
          </div>
          ${achieved
            ? `<div class="goal-foot-end"><span class="goal-final-done">${g.achievedAt ? escapeHtml(fmtStamp(g.achievedAt, false)) + ' · ' : ''}已达成</span><button type="button" class="btn goal-archive-btn" data-archive-goal="${g.id}" title="收录到统计区陈列馆" aria-label="收录目标到陈列馆：${escapeHtml(g.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ico-trophy-pixel"/></svg>收录陈列馆</button></div>`
            : `<button type="button" class="btn primary goal-achieve-btn" data-achieve-goal="${g.id}">达成目标</button>`}
        </div>
      </div>`;
  }).join('');
}

let goalAchievingId = null;

let goalAchieveReturnGoalId = null;

function openGoalAchieveModal(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal || goal.done) return;
  goalAchievingId = goalId;
  goalAchieveReturnGoalId = goalId;
  const { done, total } = goalProgress(goal);
  $('#goal-achieve-name').textContent = goal.title;
  $('#goal-achieve-count').textContent = `里程碑 ${done} / ${total}`;
  const tones = ['#6c5ce7', '#4d96ff', '#2ecc71', '#ffa94d', '#ff6b6b'];
  $('#goal-achieve-bricks').innerHTML =
    goal.milestones.map((m, i) => `<i class="${m.done ? 'on' : ''}" style="--ga-c:${tones[i % tones.length]}"></i>`).join('') +
    '<i class="final"></i>';
  $('#goal-achieve-modal').hidden = false;
  const confirmBtn = $('#goal-achieve-confirm');
  confirmBtn.disabled = false;
  confirmBtn.focus({ preventScroll: true });
}

function closeGoalAchieveModal(restoreFocus = true) {
  const modal = $('#goal-achieve-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  goalAchievingId = null;
  const goalId = goalAchieveReturnGoalId;
  goalAchieveReturnGoalId = null;
  if (restoreFocus && goalId) {
    const target = document.querySelector(`[data-achieve-goal="${CSS.escape(goalId)}"]`)
      || document.querySelector(`[data-edit-goal="${CSS.escape(goalId)}"]`);
    if (target) target.focus({ preventScroll: true });
  }
}

async function confirmGoalAchieve() {
  if (!goalAchievingId) return;
  const goalId = goalAchievingId;
  const btn = $('#goal-achieve-confirm');
  btn.disabled = true;
  try {
    await api('POST', `/goals/${goalId}/achieve`, {});
    closeGoalAchieveModal(false);
    await refresh();
    celebrateGoal(goalId);
  } catch (e) {
    toast(e.message);
    btn.disabled = false;
  }
}

export { goalProgress, renderGoals, goalAchievingId, goalAchieveReturnGoalId, openGoalAchieveModal, closeGoalAchieveModal, confirmGoalAchieve };

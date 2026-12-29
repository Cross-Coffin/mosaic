// Mosaic · 成就浮层（里程碑达成 / 目标达成）
import { playAchievementSfx } from '../shared/audio.js';
import { $, state } from './core.js';

let achievementTimer = null;

let achievementReturnFocus = null;

function closeAchievement() {
  const layer = $('#achievement');
  if (!layer || layer.hidden) return;
  layer.hidden = true;
  document.body.classList.remove('achievement-open');
  $('#ach-confetti').innerHTML = '';
  if (achievementTimer) { clearTimeout(achievementTimer); achievementTimer = null; }
  const back = achievementReturnFocus;
  achievementReturnFocus = null;
  if (back) {
    const target = back.milestoneId
      ? (document.querySelector(`[data-ms="${CSS.escape(back.milestoneId)}"][data-goal="${CSS.escape(back.goalId)}"]`)
        || document.querySelector(`[data-edit-ms="${CSS.escape(back.milestoneId)}"][data-goal="${CSS.escape(back.goalId)}"]`))
      : (document.querySelector(`[data-achieve-goal="${CSS.escape(back.goalId)}"]`)
        || document.querySelector(`[data-edit-goal="${CSS.escape(back.goalId)}"]`));
    if (target) target.focus({ preventScroll: true });
  }
}

function showAchievementModal() {
  // 彩砖纸屑：每次弹出重新随机位置、颜色、下落时间
  const colors = ['#6c5ce7', '#ff6b6b', '#ffa94d', '#2ecc71', '#4d96ff', '#ffd6a5', '#a29bfe'];
  let bits = '';
  for (let i = 0; i < 28; i++) {
    const x = Math.round(Math.random() * 100);
    const dx = Math.round(Math.random() * 120 - 60);
    const delay = (Math.random() * 0.9).toFixed(2);
    const dur = (2.3 + Math.random() * 1.6).toFixed(2);
    const rot = Math.round(240 + Math.random() * 720);
    const size = 6 + Math.round(Math.random() * 7);
    bits += `<i style="--x:${x}%;--dx:${dx}px;--d:${delay}s;--t:${dur}s;--r:${rot}deg;--s:${size}px;--c:${colors[i % colors.length]}"></i>`;
  }
  $('#ach-confetti').innerHTML = bits;

  const layer = $('#achievement');
  layer.hidden = false;
  document.body.classList.add('achievement-open');
  if (achievementTimer) clearTimeout(achievementTimer);
  achievementTimer = setTimeout(closeAchievement, 6500);
  const okBtn = $('#ach-ok');
  if (okBtn) okBtn.focus({ preventScroll: true });
}

function celebrateMilestone(goalId, milestoneId) {
  const goal = state.goals.find((g) => g.id === goalId);
  const ms = goal && goal.milestones.find((m) => m.id === milestoneId);
  if (!goal || !ms || !ms.done) return;
  const total = goal.milestones.length;
  const done = goal.milestones.filter((m) => m.done).length;
  playAchievementSfx(false);

  $('#achievement').classList.remove('is-complete');
  $('#ach-eyebrow').textContent = '成就解锁 · ACHIEVEMENT UNLOCKED';
  $('#ach-label').textContent = '里程碑达成';
  $('#ach-title').textContent = ms.title;
  $('#ach-sub').textContent = `来自目标「${goal.title}」`;
  $('#ach-bricks').innerHTML = goal.milestones.map((m) => `<i class="${m.done ? 'on' : ''}"></i>`).join('');
  $('#ach-progress-text').textContent = `${done} / ${total} 里程碑已达成`;
  $('#ach-ok').textContent = '继续前进';
  achievementReturnFocus = { goalId, milestoneId };
  showAchievementModal();
}

function celebrateGoal(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal || !goal.done) return;
  const total = goal.milestones.length;
  const done = goal.milestones.filter((m) => m.done).length;
  playAchievementSfx(true);

  $('#achievement').classList.add('is-complete');
  $('#ach-eyebrow').textContent = '目标达成 · GOAL COMPLETE';
  $('#ach-label').textContent = '目标达成';
  $('#ach-title').textContent = goal.title;
  $('#ach-sub').textContent = '完成度 100%';
  $('#ach-bricks').innerHTML = goal.milestones.map((m) => `<i class="${m.done ? 'on' : ''}"></i>`).join('') + '<i class="final-goal"></i>';
  $('#ach-progress-text').textContent = total ? `${done} / ${total} 里程碑已达成` : '目标已达成';
  $('#ach-ok').textContent = '收下这座奖杯';
  achievementReturnFocus = { goalId };
  showAchievementModal();
}

export { achievementTimer, achievementReturnFocus, closeAchievement, showAchievementModal, celebrateMilestone, celebrateGoal };

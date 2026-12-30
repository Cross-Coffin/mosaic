// Mosaic · 事件弹窗里的「重复」设置（每天 / 每周几 / 每月同日 + 截止日）
import { $, $$ } from './core.js';

function repeatWeekdays() {
  return $$('#ev-repeat-weekdays [data-repeat-wd]')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => Number(b.dataset.repeatWd))
    .sort((a, b) => a - b);
}

function repeatUntilValue() {
  const v = $('#ev-repeat-until').value;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function refreshRepeatUI() {
  const freq = $('#ev-repeat').value;
  const weekdaysBox = $('#ev-repeat-weekdays');
  const untilEl = $('#ev-repeat-until');
  const hint = $('#ev-repeat-hint');
  weekdaysBox.hidden = freq !== 'weekly';
  $('#ev-repeat-until-wrap').classList.toggle('is-off', !freq);
  untilEl.disabled = !freq;
  if (!freq) { untilEl.value = ''; hint.textContent = ''; hint.classList.remove('warn'); return; }
  const startVal = $('#ev-start').value;
  const startDay = startVal.slice(0, 10);
  const endVal = $('#ev-end').value;
  const multi = !!endVal && endVal.slice(0, 10) > startDay;
  untilEl.min = startDay || '';
  let text = '';
  let warn = false;
  if (multi) { text = '重复日程暂只支持单日事件'; warn = true; }
  else if (freq === 'weekly' && repeatWeekdays().length === 0) { text = '请选择每周重复的星期'; warn = true; }
  else if (untilEl.value && startDay && untilEl.value < startDay) { text = '截止日不能早于开始日期'; warn = true; }
  else if (freq === 'weekly') {
    const chosen = repeatWeekdays();
    text = '每周' + [1, 2, 3, 4, 5, 6, 0].filter((d) => chosen.includes(d)).map((d) => '一二三四五六日'[d === 0 ? 6 : d - 1]).join('、');
  }
  else if (freq === 'monthly') { text = `每月 ${Number(startDay.slice(8, 10)) || '—'} 日（当月没有这一天则跳过）`; }
  hint.textContent = text;
  hint.classList.toggle('warn', warn);
}

// 表单 → 请求体里的 repeat 字段（不重复返回 null）
function getRepeatFromForm() {
  const freq = $('#ev-repeat').value;
  if (!freq) return null;
  const repeat = { freq };
  if (freq === 'weekly') {
    let wd = repeatWeekdays();
    if (!wd.length) {
      const d = new Date($('#ev-start').value.slice(0, 10) + 'T00:00:00');
      if (!Number.isNaN(d.getTime())) wd = [d.getDay()];
    }
    repeat.weekdays = wd;
  }
  repeat.until = repeatUntilValue();
  return repeat;
}

// 打开编辑弹窗时回填（ev 是主记录；新建传 null）
function initRepeatFields(ev) {
  const r = ev && ev.repeat;
  $('#ev-repeat').value = r ? r.freq : '';
  const wd = r && Array.isArray(r.weekdays) ? r.weekdays : [];
  $$('#ev-repeat-weekdays [data-repeat-wd]').forEach((b) => b.setAttribute('aria-pressed', String(wd.includes(Number(b.dataset.repeatWd)))));
  $('#ev-repeat-until').value = r && r.until ? r.until : '';
  refreshRepeatUI();
}

function bindRepeatControls() {
  $('#ev-repeat').addEventListener('change', () => {
    const freq = $('#ev-repeat').value;
    // 选「每周」时若还没选星期，默认勾上开始日期那天，少点一次
    if (freq === 'weekly' && repeatWeekdays().length === 0) {
      const d = new Date($('#ev-start').value.slice(0, 10) + 'T00:00:00');
      if (!Number.isNaN(d.getTime())) {
        const btn = $(`#ev-repeat-weekdays [data-repeat-wd="${d.getDay()}"]`);
        if (btn) btn.setAttribute('aria-pressed', 'true');
      }
    }
    refreshRepeatUI();
  });
  $('#ev-repeat-weekdays').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-repeat-wd]');
    if (!btn) return;
    btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    refreshRepeatUI();
  });
  $('#ev-repeat-until').addEventListener('input', refreshRepeatUI);
  $('#ev-start').addEventListener('change', refreshRepeatUI);
  $('#ev-end').addEventListener('change', refreshRepeatUI);
}

export { repeatWeekdays, repeatUntilValue, refreshRepeatUI, getRepeatFromForm, initRepeatFields, bindRepeatControls };

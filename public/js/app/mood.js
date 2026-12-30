// Mosaic · 「情绪」打卡与详情浮层
import { escapeHtml } from '../shared/util.js';
import { $, EXTRA_MOODS, MOODS, OTHER_MOOD, emptyState, fmtDate, fmtDateCn, pad, state, todayStr } from './core.js';

function extraMood(id) { return EXTRA_MOODS.find((x) => x.id === id) || null; }

function moodLabel(id, extra) {
  if (id === 'other') { const x = extraMood(extra); return x ? x.label : OTHER_MOOD.label; }
  const m = MOODS.find((x) => x.id === id); return m ? m.label : (id || '');
}

function moodEmoji(id, extra) {
  if (id === 'other') { const x = extraMood(extra); return x ? x.emo : OTHER_MOOD.emo; }
  const m = MOODS.find((x) => x.id === id); return m ? m.emo : '❓';
}

function moodTime(m) {
  if (m.time) return m.time;
  if (m.createdAt) {
    const d = new Date(m.createdAt);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return '';
}

function dateDaysAgo(n) { const d = new Date(); d.setDate(d.getDate() - (n - 1)); return fmtDate(d); }

function trendEmo(m) {
  const label = escapeHtml(moodLabel(m.mood, m.extra));
  const extraAttr = m.mood === 'other' && m.extra ? ` data-extra="${escapeHtml(m.extra)}"` : '';
  return `<button class="trend-emo" data-mood="${m.mood}"${extraAttr} data-mood-detail="${m.id}" title="${m.date} ${moodTime(m)} · ${label}" aria-label="${m.date} ${moodTime(m)} ${label}">${moodEmoji(m.mood, m.extra)}</button>`;
}

function ftile(m) {
  const label = escapeHtml(moodLabel(m.mood, m.extra));
  const extraAttr = m.mood === 'other' && m.extra ? ` data-extra="${escapeHtml(m.extra)}"` : '';
  return `<button class="ftile" data-mood="${m.mood}"${extraAttr} data-mood-detail="${m.id}" title="${moodTime(m)} · ${label}" aria-label="${moodTime(m)} ${label}">
    <span class="femo">${moodEmoji(m.mood, m.extra)}</span>
    <span class="ftime">${moodTime(m)}</span>
  </button>`;
}

function renderMoodPicker() {
  const picked = state.selectedMood === 'other' ? extraMood(state.selectedExtra) : null;
  const base = MOODS.map((m) => `
    <button type="button" class="mood-btn ${state.selectedMood === m.id ? 'sel' : ''}" data-mood="${m.id}" aria-pressed="${state.selectedMood === m.id}">
      <span class="emo">${m.emo}</span><span class="mood-label">${m.label}</span>
    </button>`).join('');
  const other = `
    <button type="button" class="mood-btn mood-other ${state.selectedMood === 'other' ? 'sel' : ''}${state.extraOpen ? ' open' : ''}" data-mood="other" aria-pressed="${state.selectedMood === 'other'}" aria-expanded="${state.extraOpen}" aria-controls="mood-extras"${picked ? ` style="--mood:${picked.tone}"` : ''}>
      <span class="emo">${picked ? picked.emo : OTHER_MOOD.emo}</span><span class="mood-label">${picked ? '其他 · ' + picked.label : '其他'}</span><span class="mood-caret" aria-hidden="true">▾</span>
    </button>`;
  $('#mood-buttons').innerHTML = base + other;

  $('#mood-extras').hidden = !state.extraOpen;
  $('#mood-extras-grid').innerHTML = EXTRA_MOODS.map((x) => {
    const sel = state.selectedMood === 'other' && state.selectedExtra === x.id;
    return `<button type="button" class="mood-btn extra-btn ${sel ? 'sel' : ''}" data-extra-pick="${x.id}" style="--mood:${x.tone}" aria-pressed="${sel}">
      <span class="emo">${x.emo}</span><span class="mood-label">${x.label}</span>
    </button>`;
  }).join('');
}

function renderMood() {
  const t = todayStr();
  const todayNotes = state.moods.filter((m) => m.date === t);
  const todayState = $('#mood-today-state');
  todayState.textContent = todayNotes.length ? `${todayNotes.length} 条随笔` : '待记录';
  todayState.classList.toggle('is-done', todayNotes.length > 0);

  renderMoodPicker();

  // 近 30 天趋势：一天可出现多个表情，超过 5 个折叠，点 +N 展开当天全部
  const cut = dateDaysAgo(30);
  const last30 = state.moods.filter((m) => m.date >= cut);
  const trend = $('#mood-trend');
  const dayCount = new Set(last30.map((m) => m.date)).size;
  $('#mood-trend-count').textContent = last30.length ? `${dayCount} 天 · ${last30.length} 条` : '暂无记录';
  if (!last30.length) {
    trend.innerHTML = emptyState('暂无记录');
    return;
  }
  const byDay = {};
  for (const m of last30) (byDay[m.date] || (byDay[m.date] = [])).push(m);
  trend.innerHTML = Object.keys(byDay).sort().map((date) => {
    const list = byDay[date];
    const emos = list.slice(0, 5).map(trendEmo).join('');
    const more = list.length > 5
      ? `<button class="trend-more" data-day-expand="${date}" title="展开这天全部 ${list.length} 条" aria-expanded="false">+${list.length - 5}</button>`
      : '';
    const full = list.map(ftile).join('');
    return `<div class="mood-day" data-date="${date}">
      <div class="emos">${emos}${more}</div>
      <div class="dt">${date.slice(5).replace('-', '/')}</div>
      <div class="emos-full">${full}<button class="mood-day-collapse" data-day-expand="${date}" title="收起">收起</button></div>
    </div>`;
  }).join('');
}

function openMoodDetail(id, { readOnly = false } = {}) {
  const m = state.moods.find((x) => x.id === id);
  if (!m) return;
  const card = $('#mood-detail-card');
  card.dataset.mood = m.mood;
  card.dataset.id = m.id;
  card.classList.toggle('is-readonly', readOnly);
  if (m.mood === 'other' && m.extra) card.dataset.extra = m.extra; else delete card.dataset.extra;
  $('#mood-detail-emo').textContent = moodEmoji(m.mood, m.extra);
  $('#mood-detail-label').textContent = moodLabel(m.mood, m.extra);
  $('#mood-detail-time').textContent = `${fmtDateCn(m.date)}${moodTime(m) ? ' ' + moodTime(m) : ''}`;
  const noteEl = $('#mood-detail-note');
  noteEl.textContent = m.note || '';
  noteEl.classList.toggle('empty', !m.note);
  $('#mood-detail').hidden = false;
  document.body.classList.add('mood-detail-open');
}

function closeMoodDetail() {
  $('#mood-detail').hidden = true;
  $('#mood-detail-card').classList.remove('is-readonly');
  document.body.classList.remove('mood-detail-open');
}

export { extraMood, moodLabel, moodEmoji, moodTime, dateDaysAgo, trendEmo, ftile, renderMoodPicker, renderMood, openMoodDetail, closeMoodDetail };

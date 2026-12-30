// Mosaic · 数据加载、视图切换与「今日」视图
import { TYPE_COLOR, TYPE_LABEL, escapeHtml, fmtTime } from '../shared/util.js';
import { closeCalDayPop, renderCalendar } from './calendar.js';
import { $, $$, addDaysStr, api, dayDiff, emptyState, eventEndDay, eventOnDate, eventStartDay, fmtDate, fmtDateCn, isDeferredOn, isMultiDayEvent, mosaicTiles, occurrenceId, repeatLabel, state, todayStr } from './core.js';
import { renderGoals } from './goals.js';
import { renderMood } from './mood.js';
import { reminderQuadBadge, reminderTlBadge } from './reminder-form.js';
import { renderMosaicPage } from './mosaic.js';
import { renderStats } from './stats.js';

// 事件展开窗口：覆盖当前日历月（含前后补齐的日期格）、近 28 天（MOSAIC 月视图）与当年（MOSAIC 年视图）
// 重复日程只按这个窗口向服务端要展开后的「这一次」；窗口随日历翻月自动移动
function eventsWindow() {
  const now = new Date();
  const today = todayStr();
  const cal = state.calAnchor || now;
  const calStart = fmtDate(new Date(cal.getFullYear(), cal.getMonth(), 1 - 7));
  const calEnd = fmtDate(new Date(cal.getFullYear(), cal.getMonth() + 1, 8));
  const jan1 = `${now.getFullYear()}-01-01`;
  const from = [calStart, jan1, addDaysStr(today, -27)].sort()[0];
  const to = [calEnd, today, addDaysStr(today, 14)].sort().slice(-1)[0];
  return { from, to };
}

async function loadEvents() {
  const { from, to } = eventsWindow();
  const [events, series] = await Promise.all([
    api('GET', `/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
    api('GET', '/events?scope=series'),
  ]);
  state.events = events;
  state.series = series;
}

async function loadAll() {
  const [, goals, moods, settings, stats, health] = await Promise.all([
    loadEvents(),
    api('GET', '/goals'),
    api('GET', '/moods?days=0'), // 拼图可翻到往年，情绪记录需要全量
    api('GET', '/settings'),
    api('GET', '/stats?days=' + encodeURIComponent(state.statsDays)),
    api('GET', '/health').catch(() => null), // 健康摘要失败不阻塞主数据加载
  ]);
  state.goals = goals;
  state.moods = moods;
  state.settings = settings;
  state.stats = stats;
  state.health = health;
  const ui = settings && settings.ui ? settings.ui : {};
  state.mosaicMode = ui.mosaicMode === 'aligned' ? 'aligned' : 'art';
  state.mosaicPoster = ui.mosaicPoster === 'annual' ? 'annual' : 'classic';
  renderDataHealth();
}

// 数据健康提示：只读保护（数据 schema 高于当前程序）或某些数据资源被损坏隔离时，在主内容顶部明示
function renderDataHealth() {
  const el = $('#data-health-banner');
  const text = $('#data-health-text');
  if (!el || !text) return;
  const h = state.health || {};
  const msgs = [];
  if (h.readOnly) msgs.push(h.readOnlyReason || '当前为只读保护');
  const locked = h.dataHealth && Array.isArray(h.dataHealth.locked) ? h.dataHealth.locked : [];
  for (const l of locked) if (l && l.message) msgs.push(l.message);
  if (!msgs.length) { el.hidden = true; text.textContent = ''; return; }
  text.textContent = msgs.join('；');
  el.hidden = false;
}

function switchView(name) {
  if (name !== 'mood') state.extraOpen = false;
  if (name !== 'calendar') closeCalDayPop();
  state.currentView = name;
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  renderView(name);
}

function renderView(name) {
  if (name === 'today') renderToday();
  else if (name === 'calendar') renderCalendar();
  else if (name === 'goals') renderGoals();
  else if (name === 'mood') renderMood();
  else if (name === 'stats') renderStats();
  else if (name === 'mosaic') renderMosaicPage();
}

function renderToday() {
  const t = todayStr();
  const d = new Date();
  const nowStamp = `${fmtDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const isOverdue = (e) => !e.completed && !!e.end && e.end < nowStamp;
  $('#today-title').textContent = '今日';
  $('#today-sub').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${'日一二三四五六'[d.getDay()]}`;
  $('#sidebar-date').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;

  // 成就事件只在日历与 MOSAIC 里出现；今日列表、象限与计数一律当作不存在
  const allToday = state.events.filter((e) => !e.achievementKind && eventOnDate(e, t));
  const todayEvents = allToday.filter((e) => !isDeferredOn(e, t));
  const deferredToday = allToday.filter((e) => isDeferredOn(e, t));
  const active = todayEvents.filter((e) => !e.completed);

  // 四象限（只显示未完成的）
  const q = { q1: [], q2: [], q3: [], q4: [] };
  for (const e of active) {
    const key = e.important && e.urgent ? 'q1' : e.important ? 'q2' : e.urgent ? 'q3' : 'q4';
    q[key].push(e);
  }
  const quadTm = (e) => {
    if (!isMultiDayEvent(e)) return e.allDay ? '全天' : fmtTime(e.start);
    const left = Math.max(0, dayDiff(t, eventEndDay(e)));
    return left > 0 ? `剩${left}天` : '今截止';
  };
  for (const key of ['q1', 'q2', 'q3', 'q4']) {
    $(`#${key}-list`).innerHTML = q[key].length
      ? q[key].map((e) => `
        <div class="quad-item ${e.completed ? 'done' : ''}" data-id="${e.id}" data-edit="${e.id}" role="button" tabindex="0" title="点击编辑事件">
          <span class="chk" data-complete="${e.id}" role="checkbox" tabindex="0" aria-checked="${e.completed}" aria-label="标记为已完成：${escapeHtml(e.title)}"></span>
          <span class="t">${escapeHtml(e.title)}</span>
          ${reminderQuadBadge(e)}
          <span class="tm ${isMultiDayEvent(e) ? 'tm-multi' : ''}">${quadTm(e)}</span>
        </div>`).join('')
      : `<div class="quad-empty">${mosaicTiles()}<span class="sr-only">暂无待办</span></div>`;
    $(`#${key}-count`).textContent = q[key].length ? `${q[key].length} 项` : '';
  }
  $('#quad-count').textContent = `${active.length} 项待办`;

  // 时间线
  // 已超时未完成置顶，未完成正常排中，已完成沉底；组内维持原排序
  const rank = (e) => e.completed ? 2 : isOverdue(e) ? 0 : 1;
  const sorted = [...todayEvents].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const aStartToday = eventStartDay(a) === t ? 1 : 0;
    const bStartToday = eventStartDay(b) === t ? 1 : 0;
    if (aStartToday !== bStartToday) return aStartToday - bStartToday; // 今日继续进行的排前面
    return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
  });
  $('#today-count').textContent = `${sorted.length} 项`;
  const tlItemsHtml = sorted.map((e) => {
    const multi = isMultiDayEvent(e);
    const endDay = eventEndDay(e);
    const left = Math.max(0, dayDiff(t, endDay));
    const overdue = isOverdue(e);
    const timeTile = e.completed
      ? '<div class="tl-time tl-time-done">已完成</div>'
      : overdue
        ? `<div class="tl-time tl-time-overdue" title="截止时间：${escapeHtml(String(e.end).replace('T', ' '))}">已超时</div>`
      : (multi && eventStartDay(e) !== t)
        ? '<div class="tl-time tl-time-live">进行中</div>'
        : `<div class="tl-time">${e.allDay ? '全天' : fmtTime(e.start)}</div>`;
    const endText = endDay === t ? `今天 ${fmtTime(e.end)}` : `${endDay.slice(5)} ${fmtTime(e.end)}`;
    const metaTime = multi ? `${endText} 截止` : (e.allDay ? '' : '→ ' + fmtTime(e.end));
    const dday = multi
      ? `<span class="tl-dday ${left <= 1 ? 'soon' : ''}" title="截止时间：${escapeHtml(String(e.end).replace('T', ' '))}">${left > 0 ? `还有 ${left} 天截止` : '今天截止'}</span>`
      : '';
    const deferBtn = (multi && endDay > t)
      ? `<span class="tl-defer" data-defer="${e.id}" role="button" tabindex="0" title="今日不再显示，明天继续显示" aria-label="延期事件：${escapeHtml(e.title)}">延期</span>`
      : '';
    // 重复日程的「这一次」：可单次顺延 / 撤销顺延 / 跳过；整个系列在编辑弹窗里改
    const movedFrom = e.seriesId && e.occurrenceDate && e.occurrenceDate !== eventStartDay(e) ? e.occurrenceDate : '';
    const repeatInfo = e.seriesId
      ? ` · ${escapeHtml(repeatLabel(e))}${movedFrom ? ` · 顺延自 ${fmtDateCn(movedFrom)}` : ''}`
      : '';
    let occBtns = '';
    if (e.seriesId) {
      const occId = escapeHtml(e.id);
      const nm = escapeHtml(e.title);
      if (movedFrom) {
        occBtns += `<span class="tl-defer" data-undefer-occ="${occId}" role="button" tabindex="0" title="撤销顺延，回到 ${fmtDateCn(movedFrom)}" aria-label="撤销顺延：${nm}">撤销</span>`;
      } else if (!e.completed) {
        occBtns += `<span class="tl-defer" data-defer-occ="${occId}" role="button" tabindex="0" title="这一次顺延到明天" aria-label="顺延到明天：${nm}">顺延</span>`;
      }
      if (!e.completed) occBtns += `<span class="tl-defer tl-skip" data-skip-occ="${occId}" role="button" tabindex="0" title="这一次跳过，不再出现（可在下方恢复）" aria-label="跳过本次：${nm}">跳过</span>`;
    }
    return `
      <div class="tl-item ${e.completed ? 'done' : ''} ${overdue ? 'is-overdue' : ''}" data-edit="${e.id}" role="button" tabindex="0" title="点击编辑事件" style="--ev-color:${TYPE_COLOR[e.type] || '#a8b0bf'}">
        ${timeTile}
        <div class="tl-body">
          <div class="tl-title">${escapeHtml(e.title)}</div>
          <div class="tl-meta">${dday}${TYPE_LABEL[e.type] || '其他'}${e.location ? ' · ' + escapeHtml(e.location) : ''}${metaTime ? (multi ? ' · ' + escapeHtml(metaTime) : ' ' + escapeHtml(metaTime)) : ''}${repeatInfo}${reminderTlBadge(e)}</div>
        </div>
        <div class="tl-side">
          ${deferBtn}${occBtns}
          <span class="tl-done ${e.completed ? 'is-done' : ''}" data-complete="${e.id}" role="checkbox" tabindex="0" aria-checked="${e.completed}" aria-label="${e.completed ? '标记为未完成' : '标记为已完成'}：${escapeHtml(e.title)}" title="${e.completed ? '标记为未完成' : '标记为已完成'}">${e.completed ? '✓' : ''}</span>
        </div>
      </div>`;
  }).join('');
  const deferBar = deferredToday.length
    ? `<div class="tl-deferred-bar"><span class="tl-def-label">已延期 ${deferredToday.length}</span>${deferredToday.map((d) =>
        `<button type="button" class="tl-def-chip" data-undefer="${d.id}" title="恢复在今日显示：${escapeHtml(d.title)}">${escapeHtml(d.title)}<span>恢复</span></button>`).join('')}</div>`
    : '';
  // 今日调整：重复日程今天这一次被跳过 / 顺延到别处时，留一个能恢复的入口
  const adjustChips = [];
  for (const m of state.series) {
    if (!m.repeat) continue;
    const skipped = Array.isArray(m.skippedOccurrences) && m.skippedOccurrences.includes(t);
    const moves = m.occurrenceMoves && typeof m.occurrenceMoves === 'object' ? m.occurrenceMoves : {};
    if (skipped) {
      adjustChips.push(`<button type="button" class="tl-def-chip" data-unskip-occ="${escapeHtml(occurrenceId(m.id, t))}" title="恢复今天的这一次：${escapeHtml(m.title)}">${escapeHtml(m.title)} · 已跳过<span>恢复</span></button>`);
    } else if (moves[t]) {
      adjustChips.push(`<button type="button" class="tl-def-chip" data-undefer-occ="${escapeHtml(occurrenceId(m.id, t))}" title="撤销顺延，回到今天：${escapeHtml(m.title)}">${escapeHtml(m.title)} · 已顺延至 ${fmtDateCn(moves[t])}<span>撤销</span></button>`);
    }
  }
  const adjustBar = adjustChips.length
    ? `<div class="tl-deferred-bar tl-adjust-bar"><span class="tl-def-label">今日调整</span>${adjustChips.join('')}</div>`
    : '';
  $('#today-timeline').innerHTML = (tlItemsHtml || emptyState(deferredToday.length ? '今日安排已延期' : '暂无安排')) + adjustBar + deferBar;
}

export { loadAll, loadEvents, eventsWindow, switchView, renderView, renderToday };

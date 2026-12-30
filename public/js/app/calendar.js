// Mosaic · 「日历」月视图（按周泳道）
import { TYPE_COLOR, escapeHtml, fmtTime } from '../shared/util.js';
import { $, dayDiff, eventEndDay, eventOnDate, eventStartDay, fmtDate, fmtDateCn, isMultiDayEvent, state, todayStr, weekDayCn } from './core.js';

const CAL_MAX_LANES = 3;

function closeCalDayPop() {
  const pop = $('#cal-day-pop');
  if (pop) pop.hidden = true;
}

function openCalDayPop(ds, anchorEl) {
  const pop = $('#cal-day-pop');
  const panel = document.querySelector('.calendar-panel');
  if (!pop || !panel) return;
  const evs = state.events.filter((e) => eventOnDate(e, ds))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  pop.dataset.date = ds;
  pop.innerHTML = `
    <div class="cdp-head"><strong>${fmtDateCn(ds)} · 周${weekDayCn(ds)}</strong><button type="button" class="cdp-close" data-cdp-close="1" aria-label="关闭">×</button></div>
    <div class="cdp-list">${evs.map((e) => {
      if (e.achievementKind === 'goal' || e.achievementKind === 'milestone') {
        // 成就是完成当天留下的痕迹：只展示，不进编辑弹窗
        const kind = e.achievementKind === 'goal' ? 'goal' : 'milestone';
        return `
      <div class="cdp-item ach ach-${kind}" data-ach="${e.id}" title="${escapeHtml(e.title)}">
        <span class="cdp-dot" aria-hidden="true"></span>
        <span class="cdp-t">${escapeHtml(e.title)}</span>
        <span class="cdp-tm">${kind === 'goal' ? '目标达成' : '里程碑达成'}</span>
      </div>`;
      }
      return `
      <button type="button" class="cdp-item" data-edit="${e.id}" style="--ev-color:${TYPE_COLOR[e.type] || '#a8b0bf'}">
        <span class="cdp-dot" aria-hidden="true"></span>
        <span class="cdp-t">${escapeHtml(e.title)}</span>
        <span class="cdp-tm">${isMultiDayEvent(e) ? '跨天' : (e.allDay ? '全天' : fmtTime(e.start))}${e.seriesId ? ' · 重复' : ''}</span>
      </button>`;
    }).join('') || '<div class="cdp-empty">当日暂无事件</div>'}
    </div>
    <button type="button" class="cdp-add" data-cal-new="${ds}">＋ 新建当日事件</button>`;
  pop.hidden = false;
  const pr = panel.getBoundingClientRect();
  const ar = (anchorEl || panel).getBoundingClientRect();
  const w = pop.offsetWidth || 232;
  let left = ar.left - pr.left + ar.width / 2 - w / 2;
  left = Math.max(8, Math.min(pr.width - w - 8, left));
  let top = ar.top - pr.top + ar.height + 6;
  const ph = pop.offsetHeight || 180;
  if (top + ph > pr.height - 8 && ar.top - pr.top - ph - 6 >= 8) top = ar.top - pr.top - ph - 6;
  pop.style.left = `${left}px`;
  pop.style.top = `${Math.max(8, top)}px`;
}

function renderCalendar() {
  closeCalDayPop();
  const anchor = state.calAnchor;
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  $('#cal-sub').textContent = `${year}年${month + 1}月`;
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const first = new Date(year, month, 1);
  // 周起始日跟随设置：0=周日 1=周一（缺省或脏数据按周一）
  const weekStart = state.settings && state.settings.weekStart === 0 ? 0 : 1;
  const startDow = (first.getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthEndDs = fmtDate(new Date(year, month, daysInMonth));
  const monthStartDs = fmtDate(first);
  // 「n 项安排」是计划事项，不含成就痕迹
  const monthCount = state.events.filter((e) => !e.achievementKind && eventStartDay(e) <= monthEndDs && eventEndDay(e) >= monthStartDs).length;
  $('#cal-count').textContent = `${monthCount} 项安排`;

  const dowNames = ['日', '一', '二', '三', '四', '五', '六'];
  const dow = Array.from({ length: 7 }, (_, i) => dowNames[(i + weekStart) % 7]);
  let head = dow.map((w) => `<div class="dow">${w}</div>`).join('');

  const totalCells = startDow + daysInMonth;
  const trailing = (7 - (totalCells % 7)) % 7;
  const numWeeks = (totalCells + trailing) / 7;
  const gridFirst = new Date(year, month, 1 - startDow);
  const gridDates = [];
  for (let i = 0; i < numWeeks * 7; i++) {
    gridDates.push(fmtDate(new Date(gridFirst.getFullYear(), gridFirst.getMonth(), gridFirst.getDate() + i)));
  }
  const todayDs = todayStr();
  const weeksHtml = [];
  for (let w = 0; w < numWeeks; w++) {
    const weekDates = gridDates.slice(w * 7, w * 7 + 7);
    const wStart = weekDates[0], wEnd = weekDates[6];
    const evs = state.events.filter((e) => eventStartDay(e) <= wEnd && eventEndDay(e) >= wStart);
    // 跨天长条优先占位，其次按开始时间排序
    evs.sort((a, b) => {
      const am = isMultiDayEvent(a), bm = isMultiDayEvent(b);
      if (am !== bm) return am ? -1 : 1;
      if (am && bm) {
        const spanA = dayDiff(eventStartDay(a), eventEndDay(a)), spanB = dayDiff(eventStartDay(b), eventEndDay(b));
        if (spanA !== spanB) return spanB - spanA;
      }
      return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
    });
    const lanes = [];
    const bars = evs.map((e) => {
      const c0 = Math.max(0, dayDiff(wStart, eventStartDay(e)));
      const c1 = Math.min(6, dayDiff(wStart, eventEndDay(e)));
      let li = lanes.findIndex((row) => !row.slice(c0, c1 + 1).some(Boolean));
      if (li < 0) { li = lanes.length; lanes.push(new Array(7).fill(false)); }
      for (let c = c0; c <= c1; c++) lanes[li][c] = true;
      return { e, c0, c1, lane: li };
    });
    const visibleLanes = Math.min(CAL_MAX_LANES, lanes.length);
    const overflow = new Array(7).fill(0);
    for (const b of bars) {
      if (b.lane >= CAL_MAX_LANES) for (let c = b.c0; c <= b.c1; c++) overflow[c] += 1;
    }
    const hasOverflow = overflow.some((n) => n > 0);
    const cssRows = Math.max(2, visibleLanes + (hasOverflow ? 1 : 0));

    const cells = weekDates.map((ds) => {
      const cls = ['cal-cell', ds.slice(0, 7) !== monthKey ? 'other' : '', ds === todayDs ? 'today' : ''].filter(Boolean).join(' ');
      return `<div class="${cls}" data-date="${ds}"><div class="dn">${Number(ds.slice(8, 10))}</div></div>`;
    }).join('');

    const barsHtml = [];
    for (const b of bars) {
      if (b.lane >= CAL_MAX_LANES) continue;
      const e = b.e;
      const multi = isMultiDayEvent(e);
      const isAch = e.achievementKind === 'goal' || e.achievementKind === 'milestone';
      if (isAch) {
        // 金色只读条：按天分段，不加 .done 删除线、不绑 data-edit
        const kind = e.achievementKind === 'goal' ? 'goal' : 'milestone';
        const achCls = ['cal-bar', 'ach', `ach-${kind}`].join(' ');
        const achTip = `${e.title} · ${kind === 'goal' ? '目标达成' : '里程碑达成'} · ${e.start.slice(5, 10).replace('-', '月')}日`;
        for (let c = b.c0; c <= b.c1; c++) {
          barsHtml.push(`<span class="${achCls}" data-ach="${e.id}" title="${escapeHtml(achTip)}" style="grid-column:${c + 1}; grid-row:${b.lane + 1};">${escapeHtml(e.title)}</span>`);
        }
        continue;
      }
      const tip = multi
        ? `${e.title}（${e.start.slice(5, 16).replace('T', ' ')} 至 ${e.end.slice(5, 16).replace('T', ' ')}）`
        : `${e.title}（${e.start.slice(5, 16).replace('T', ' ')}）`;
      // 跨天事件按天拆成日段：每段留在自己的日期格里，段尾的小箭头提示还会继续。
      for (let c = b.c0; c <= b.c1; c++) {
        const ds = weekDates[c];
        const hasNext = multi && eventEndDay(e) > ds;
        const cls = ['cal-bar', multi ? 'span' : '', hasNext ? 'has-next' : '', e.completed ? 'done' : ''].filter(Boolean).join(' ');
        barsHtml.push(`<button type="button" class="${cls}" data-edit="${e.id}" data-day="${ds}" title="${escapeHtml(tip)}" style="--ev-color:${TYPE_COLOR[e.type] || '#a8b0bf'}; grid-column:${c + 1}; grid-row:${b.lane + 1};">${escapeHtml(e.title)}</button>`);
      }
    }
    for (let c = 0; c < 7; c++) {
      if (overflow[c] > 0) {
        barsHtml.push(`<button type="button" class="cal-bar-more" data-cal-more="${weekDates[c]}" style="grid-column:${c + 1}; grid-row:${visibleLanes + 1};">+${overflow[c]}</button>`);
      }
    }
    weeksHtml.push(`<div class="cal-week" style="--cal-rows:${cssRows}"><div class="cal-week-cells">${cells}</div><div class="cal-week-bars">${barsHtml.join('')}</div></div>`);
  }

  $('#calendar').innerHTML = `<div class="cal-head">${head}</div><div class="cal-weeks">${weeksHtml.join('')}</div>`;
}

export { CAL_MAX_LANES, closeCalDayPop, openCalDayPop, renderCalendar };

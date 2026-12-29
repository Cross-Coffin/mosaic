'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mosaic-rem-test-'));
process.env.MOSAIC_DATA_DIR = dataDir;
const r = require('../server/reminders');
test.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

// 固定「现在」= 本地 2026-12-29 10:00（initialReminderFields 支持传入 nowMs，测试不依赖真实时钟）
const NOW = new Date(2026, 11, 29, 10, 0, 0).getTime();
const at = (h, m = 0) => new Date(2026, 11, 29, h, m, 0).getTime();

test('clampReminderLead：0–4320 夹取、四舍五入、非法回退', () => {
  assert.equal(r.clampReminderLead(10, 10), 10);
  assert.equal(r.clampReminderLead(-5, 10), 0);
  assert.equal(r.clampReminderLead(99999, 10), 4320);
  assert.equal(r.clampReminderLead('15.6', 10), 16);
  assert.equal(r.clampReminderLead('abc', 7), 7);
  assert.equal(r.clampReminderLead(undefined, 7), 7);
});

test('initialReminderFields：提前量时刻已过则保存后立刻提醒；已开始则过期不打扰', () => {
  const soon = r.initialReminderFields(true, 10, '2026-12-29T10:05', false, 10, NOW);
  assert.equal(soon.reminderStatus, 'scheduled');
  assert.equal(soon.reminderNextAt, NOW); // 提前 10 分钟 = 09:55 已过 → max(now, 09:55) = now
  const ahead = r.initialReminderFields(true, 10, '2026-12-29T10:30', false, 10, NOW);
  assert.equal(ahead.reminderNextAt, at(10, 20));
  const later = r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW);
  assert.equal(later.reminderStatus, 'scheduled');
  assert.equal(later.reminderNextAt, at(10, 50));
  const past = r.initialReminderFields(true, 10, '2026-12-29T09:00', false, 10, NOW);
  assert.equal(past.reminderStatus, 'expired');
  assert.equal(past.reminderNextAt, null);
  assert.equal(r.initialReminderFields(false, 10, '2026-12-29T11:00', false, 10, NOW).reminderStatus, 'off');
  assert.equal(r.initialReminderFields(true, 10, '2026-12-29T11:00', true, 10, NOW).reminderStatus, 'off');
  assert.equal(r.initialReminderFields(true, 0, '2026-12-29T11:00', false, 10, NOW).reminderNextAt, at(11, 0));
  assert.equal(r.initialReminderFields(true, 10, 'not-a-date', false, 10, NOW).reminderStatus, 'expired');
});

test('initialTrackFields：开启且未到点 → scheduled，提前量为 0 时准时', () => {
  const t = r.initialTrackFields(true, 10, '2026-12-29T11:00', false, 10, NOW);
  assert.equal(t.status, 'scheduled');
  assert.equal(t.nextAt, at(10, 50));
  const onTime = r.initialTrackFields(true, 0, '2026-12-29T11:00', false, 10, NOW);
  assert.equal(onTime.nextAt, at(11, 0));
  assert.equal(r.initialTrackFields(true, 10, '2026-12-29T09:00', false, 10, NOW).status, 'expired');
  assert.equal(r.initialTrackFields(false, 10, '2026-12-29T11:00', false, 10, NOW).status, 'off');
});

test('buildReminderTracks：跨天双轨独立，截止轨默认提前 60 分钟', () => {
  const start = '2030-01-01T11:00';
  const end = '2030-01-02T09:00';
  const tracks = r.buildReminderTracks(
    { reminderTracks: { start: { enabled: true, minutes: 10 }, due: { enabled: true, minutes: 60 } } },
    null, start, end, false
  );
  assert.equal(tracks.start.status, 'scheduled');
  assert.equal(tracks.start.nextAt, new Date(start).getTime() - 10 * 60000);
  assert.equal(tracks.due.status, 'scheduled');
  assert.equal(tracks.due.nextAt, new Date(end).getTime() - 60 * 60000);

  const defaults = r.buildReminderTracks({ reminderTracks: { due: { enabled: true } } }, null, start, end, false);
  assert.equal(defaults.start.status, 'off');
  assert.equal(defaults.due.minutes, 60);
  assert.equal(defaults.due.status, 'scheduled');

  const completed = r.buildReminderTracks({ reminderTracks: { start: { enabled: true, minutes: 10 } } }, null, start, end, true);
  assert.equal(completed.start.status, 'off');
  assert.equal(completed.start.nextAt, null);
});

// ---------- collectReminders 状态机与日期边界（固定 NOW 作为「现在」，不依赖真实时钟） ----------
const store = require('../server/store');
const dates = require('../server/dates');

function resetEvents(list) {
  store.store.events.length = 0;
  store.store.events.push(...list);
}

function singleEvent(overrides = {}) {
  const start = overrides.start || '2026-12-29T11:00';
  return {
    id: 'e1', title: '测试日程', start, end: overrides.end || '2026-12-29T12:00',
    allDay: false, location: '', type: 'other', important: false, urgent: false,
    completed: false, deferredDates: [], reminderTracks: null,
    ...r.initialReminderFields(false, 10, start, false, 10, NOW),
    ...overrides,
  };
}

function cleanupEvents() {
  store.store.events.length = 0;
}

test('collectReminders：到点前在 upcoming；到点转 ringing 且只响一次；提前量为 0 时准时', () => {
  try {
    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    let out = r.collectReminders(at(10, 49));
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 1);
    assert.equal(out.upcoming[0].reminderKey, 'e1');
    assert.equal(out.upcoming[0].track, null);
    assert.equal(out.upcoming[0].reminderNextAt, at(10, 50));
    assert.equal(store.store.events[0].reminderStatus, 'scheduled');

    out = r.collectReminders(at(10, 50));
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].reminderKey, 'e1');
    assert.equal(out.upcoming.length, 0);
    assert.equal(store.store.events[0].reminderStatus, 'ringing');
    assert.equal(store.store.events[0].reminderLastFiredAt, at(10, 50));
    assert.equal(store.store.events[0].reminderCount, 1);

    // 再轮询一次：仍是同一次 ringing，不重复计数、不重置触发时间
    out = r.collectReminders(at(10, 51));
    assert.equal(out.active.length, 1);
    assert.equal(store.store.events[0].reminderCount, 1);
    assert.equal(store.store.events[0].reminderLastFiredAt, at(10, 50));

    // 提前量为 0：11:00 才响
    resetEvents([singleEvent(r.initialReminderFields(true, 0, '2026-12-29T11:00', false, 10, NOW))]);
    assert.equal(r.collectReminders(at(10, 59)).active.length, 0);
    assert.equal(r.collectReminders(at(11, 0)).active.length, 1);
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：10 分钟宽限边界——正好 10 分钟仍响，超过即 missed 且不再响', () => {
  try {
    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    let out = r.collectReminders(at(11, 0)); // nextAt=10:50，宽限 10 分钟整
    assert.equal(out.active.length, 1);
    assert.equal(store.store.events[0].reminderStatus, 'ringing');

    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    out = r.collectReminders(at(11, 0) + 1); // 超过宽限 1 毫秒
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 0);
    assert.equal(store.store.events[0].reminderStatus, 'missed');
    assert.equal(store.store.events[0].reminderNextAt, null);
    assert.equal(store.store.events[0].reminderCount, 0);

    // missed 之后无论多久都不会补响
    out = r.collectReminders(at(23, 0));
    assert.equal(out.active.length, 0);
    assert.equal(store.store.events[0].reminderStatus, 'missed');
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：已完成 → stopped 不响；scheduled / ringing 完成都停', () => {
  try {
    // scheduled 时直接完成
    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    store.store.events[0].completed = true;
    let out = r.collectReminders(at(10, 50));
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 0);
    assert.equal(store.store.events[0].reminderStatus, 'stopped');
    assert.equal(store.store.events[0].reminderNextAt, null);

    // ringing 时完成
    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    assert.equal(r.collectReminders(at(10, 50)).active.length, 1);
    store.store.events[0].completed = true;
    out = r.collectReminders(at(10, 51));
    assert.equal(out.active.length, 0);
    assert.equal(store.store.events[0].reminderStatus, 'stopped');
    assert.equal(store.store.events[0].reminderNextAt, null);
    assert.equal(store.store.events[0].reminderCount, 1);
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：snooze 重排 → 到点再次响、计数 +1；stop 后不再响', () => {
  try {
    resetEvents([singleEvent(r.initialReminderFields(true, 10, '2026-12-29T11:00', false, 10, NOW))]);
    assert.equal(r.collectReminders(at(10, 50)).active.length, 1);
    assert.equal(store.store.events[0].reminderCount, 1);

    // 模拟 POST /api/events/:id/reminder { action:'snooze', minutes:5 } 写入的状态
    store.store.events[0].reminderStatus = 'scheduled';
    store.store.events[0].reminderNextAt = at(10, 55);
    store.store.events[0].reminderSnoozeMin = 5;

    let out = r.collectReminders(at(10, 54));
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 1);
    assert.equal(out.upcoming[0].reminderNextAt, at(10, 55));

    out = r.collectReminders(at(10, 55));
    assert.equal(out.active.length, 1);
    assert.equal(store.store.events[0].reminderStatus, 'ringing');
    assert.equal(store.store.events[0].reminderLastFiredAt, at(10, 55));
    assert.equal(store.store.events[0].reminderCount, 2);

    // 模拟 stop
    store.store.events[0].reminderEnabled = false;
    store.store.events[0].reminderStatus = 'off';
    store.store.events[0].reminderNextAt = null;
    out = r.collectReminders(at(10, 56));
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 0);
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：跨天双轨各自排程、独立触发与 snooze，完成即双停', () => {
  try {
    const start = '2026-12-29T23:00';
    const end = '2026-12-30T09:00';
    const tracks = {
      start: r.initialTrackFields(true, 10, start, false, 10, NOW),
      due: r.initialTrackFields(true, 60, end, false, 10, NOW),
    };
    resetEvents([singleEvent({ id: 'e2', start, end, reminderTracks: tracks })]);

    // 22:49：两条都还没到点，按 nextAt 升序
    let out = r.collectReminders(at(22, 49));
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 2);
    assert.deepEqual(out.upcoming.map((u) => u.reminderKey), ['e2:start', 'e2:due']);
    assert.equal(out.upcoming[0].reminderNextAt, at(22, 50));
    assert.equal(out.upcoming[1].reminderNextAt, new Date(2026, 11, 30, 8, 0, 0).getTime());

    // 22:50：只有 start 轨响
    out = r.collectReminders(at(22, 50));
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].reminderKey, 'e2:start');
    assert.equal(out.active[0].track, 'start');
    assert.equal(out.upcoming.length, 1);
    assert.equal(out.upcoming[0].reminderKey, 'e2:due');
    assert.equal(store.store.events[0].reminderTracks.start.status, 'ringing');
    assert.equal(store.store.events[0].reminderTracks.start.count, 1);
    assert.equal(store.store.events[0].reminderTracks.due.status, 'scheduled');

    // start 轨 snooze 5 分钟 → 22:55 再次响，count=2；due 轨不受影响
    store.store.events[0].reminderTracks.start.status = 'scheduled';
    store.store.events[0].reminderTracks.start.nextAt = at(22, 55);
    out = r.collectReminders(at(22, 55));
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].reminderKey, 'e2:start');
    assert.equal(store.store.events[0].reminderTracks.start.count, 2);
    assert.equal(store.store.events[0].reminderTracks.due.status, 'scheduled');

    // 次日 08:00：due 轨响；start 轨仍在 ringing（lastFiredAt 更早，排前面）
    const dueAt = new Date(2026, 11, 30, 8, 0, 0).getTime();
    out = r.collectReminders(dueAt);
    assert.equal(out.active.length, 2);
    assert.deepEqual(out.active.map((a) => a.reminderKey), ['e2:start', 'e2:due']);
    assert.equal(store.store.events[0].reminderTracks.due.status, 'ringing');
    assert.equal(store.store.events[0].reminderTracks.due.count, 1);

    // 完成 → 两条都 stopped
    store.store.events[0].completed = true;
    out = r.collectReminders(dueAt + 1000);
    assert.equal(out.active.length, 0);
    assert.equal(store.store.events[0].reminderTracks.start.status, 'stopped');
    assert.equal(store.store.events[0].reminderTracks.due.status, 'stopped');
    assert.equal(store.store.events[0].reminderTracks.start.nextAt, null);
    assert.equal(store.store.events[0].reminderTracks.due.nextAt, null);
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：旧版无 reminderTracks 的跨天事件走单轨兼容逻辑', () => {
  try {
    resetEvents([singleEvent({
      id: 'e3', start: '2026-12-29T23:00', end: '2026-12-30T09:00', reminderTracks: null,
      ...r.initialReminderFields(true, 10, '2026-12-29T23:00', false, 10, NOW),
    })]);
    let out = r.collectReminders(at(22, 50));
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].reminderKey, 'e3');
    assert.equal(out.active[0].track, null);
    assert.equal(out.active[0].start, '2026-12-29T23:00');
    assert.equal(store.store.events[0].reminderStatus, 'ringing');
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：upcoming 最多 30 条且按时间升序；关闭提醒的不出现', () => {
  try {
    const list = [];
    for (let i = 0; i < 35; i++) {
      const hh = String(11 + Math.floor(i / 60)).padStart(2, '0');
      const mm = String(i % 60).padStart(2, '0');
      const start = `2026-12-29T${hh}:${mm}`;
      list.push(singleEvent({
        id: `u${i}`, start, end: '2026-12-29T23:59',
        ...r.initialReminderFields(true, 10, start, false, 10, NOW),
      }));
    }
    list.push(singleEvent({ id: 'off1', start: '2026-12-29T11:05', ...r.initialReminderFields(false, 10, '2026-12-29T11:05', false, 10, NOW) }));
    resetEvents(list);
    const out = r.collectReminders(at(10, 0));
    assert.equal(out.upcoming.length, 30);
    assert.equal(out.upcoming[0].id, 'u0');
    assert.equal(out.upcoming[0].reminderNextAt, at(10, 50));
    assert.equal(out.upcoming[29].id, 'u29');
    assert.equal(out.upcoming[29].reminderNextAt, at(10, 50) + 29 * 60000);
    assert.equal(out.upcoming.some((u) => u.id === 'off1'), false);
    for (let i = 1; i < out.upcoming.length; i++) {
      assert.ok(out.upcoming[i - 1].reminderNextAt <= out.upcoming[i].reminderNextAt);
    }
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：todayQuest 统计今日总数/已完成，排除今日延期与非今日事件', () => {
  try {
    const today = dates.todayStr();
    const yesterday = dates.dateStrDaysAgo(1);
    const ev = (id, start, end, overrides = {}) => singleEvent({
      id, title: id, start, end, reminderTracks: null,
      ...r.initialReminderFields(false, 10, start, false, 10, NOW),
      ...overrides,
    });
    resetEvents([
      ev('doneToday', `${today}T09:00`, `${today}T09:30`, { completed: true }),
      ev('openToday', `${today}T10:00`, `${today}T11:00`),
      ev('allDayToday', `${today}T00:00`, `${today}T23:59`),
      ev('crossDayDone', `${yesterday}T23:00`, `${today}T01:00`, { completed: true }),
      ev('deferredToday', `${today}T12:00`, `${today}T13:00`, { deferredDates: [today] }),
      ev('deferredYesterday', `${today}T14:00`, `${today}T15:00`, { deferredDates: [yesterday] }),
      ev('yesterdayOnly', `${yesterday}T09:00`, `${yesterday}T10:00`),
    ]);
    const out = r.collectReminders(NOW);
    // deferredYesterday 的延期只作用于昨天，今天照常计入；deferredToday 今天隐藏
    assert.deepEqual(out.todayQuest, { done: 2, total: 5 });
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：今日延期不触发、不进 upcoming；正在响的被停掉；明日未来排程保留', () => {
  try {
    const today = dates.todayStr();
    const nowMs = Date.now();
    const baseEv = (overrides) => singleEvent(Object.assign({
      start: `${today}T20:00`, end: `${today}T21:00`,
      reminderEnabled: true, reminderStatus: 'scheduled', reminderNextAt: nowMs + 5 * 60000,
      deferredDates: [today],
    }, overrides));
    // 到点时刻（模拟 1 小时后），仍处于今日延期中 → 不推进 ringing，也不出现在 active / upcoming
    const deferredDue = baseEv({ id: 'def-due', reminderNextAt: nowMs + 5 * 60000 });
    const alreadyRinging = baseEv({ id: 'def-ring', reminderStatus: 'ringing', reminderNextAt: nowMs - 60000 });
    resetEvents([deferredDue, alreadyRinging]);
    let out = r.collectReminders(nowMs + 60 * 60000);
    assert.equal(out.active.length, 0);
    assert.equal(out.upcoming.length, 0);
    assert.equal(deferredDue.reminderStatus, 'scheduled');
    assert.equal(alreadyRinging.reminderStatus, 'stopped');
    assert.equal(alreadyRinging.reminderNextAt, null);

    // 取消今日延期（且仍在宽限期内）→ 正常响铃
    deferredDue.deferredDates = [];
    deferredDue.reminderNextAt = nowMs;
    out = r.collectReminders(nowMs);
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].id, 'def-due');
  } finally {
    cleanupEvents();
  }
});

test('collectReminders：跨天事件今日延期只压今天，明天 due 轨道到点仍响', () => {
  try {
    const today = dates.todayStr();
    const nowMs = Date.now();
    const ev = singleEvent({
      id: 'multi-def',
      start: '2026-12-28T09:00', end: '2026-12-31T18:00',
      deferredDates: [today],
      reminderTracks: {
        start: { enabled: false, minutes: 10, status: 'off', nextAt: null, count: 0 },
        due: { enabled: true, minutes: 60, status: 'scheduled', nextAt: nowMs + 60 * 60000, count: 0 },
      },
    });
    resetEvents([ev]);
    let out = r.collectReminders(nowMs);
    assert.equal(out.upcoming.length, 0);
    assert.equal(ev.reminderTracks.due.status, 'scheduled');
    // 延期只对指定日期生效：次日 isDeferredOnDate 为 false（此处移除今日延期标记模拟次日），到点正常响铃
    ev.deferredDates = [];
    out = r.collectReminders(nowMs + 60 * 60000);
    assert.equal(out.active.length, 1);
    assert.equal(out.active[0].id, 'multi-def');
  } finally {
    cleanupEvents();
  }
});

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

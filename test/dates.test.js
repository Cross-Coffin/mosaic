'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../server/dates');

test('isMultiDaySpan：只有结束日期晚于开始日期才算跨天', () => {
  assert.equal(d.isMultiDaySpan('2026-12-29T09:00', '2026-12-29T23:59'), false);
  assert.equal(d.isMultiDaySpan('2026-12-29T23:00', '2026-12-30T00:30'), true);
  assert.equal(d.isMultiDaySpan('2026-12-31T09:00', '2027-01-02T09:00'), true);
  assert.equal(d.isMultiDaySpan('', '2026-12-30T09:00'), false);
});

test('eventOnDate 闭区间相交；延期只影响指定日期', () => {
  const ev = { start: '2026-12-29T22:00', end: '2026-12-31T01:00' };
  assert.equal(d.eventOnDate(ev, '2026-12-28'), false);
  assert.equal(d.eventOnDate(ev, '2026-12-29'), true);
  assert.equal(d.eventOnDate(ev, '2026-12-30'), true);
  assert.equal(d.eventOnDate(ev, '2026-12-31'), true);
  assert.equal(d.eventOnDate(ev, '2027-01-01'), false);
  const ev2 = Object.assign({}, ev, { deferredDates: ['2026-12-30'] });
  assert.equal(d.isDeferredOnDate(ev2, '2026-12-30'), true);
  assert.equal(d.isDeferredOnDate(ev2, '2026-12-31'), false);
});

test('isValidEventBody：标题非空且起止为字符串', () => {
  assert.equal(d.isValidEventBody({ title: 'x', start: 'a', end: 'b' }), true);
  assert.equal(d.isValidEventBody({ title: '  ', start: 'a', end: 'b' }), false);
  assert.equal(d.isValidEventBody({ title: 'x', start: 'a' }), false);
  assert.equal(d.isValidEventBody(null), false);
});

test('sortMoods：按日期、时间、创建时间升序且不修改原数组', () => {
  const list = [
    { id: 'b', date: '2026-12-29', time: '10:00' },
    { id: 'a', date: '2026-12-29', time: '09:00' },
    { id: 'c', date: '2026-12-28', time: '23:00' },
  ];
  const sorted = d.sortMoods(list);
  assert.deepEqual(sorted.map((m) => m.id), ['c', 'a', 'b']);
  assert.deepEqual(list.map((m) => m.id), ['b', 'a', 'c']);
});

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

test('validateEventBody：标题 / 日期时间 / 结束晚于开始 / 类型枚举 / 长度全部校验', () => {
  const base = { title: '周会', start: '2026-12-30T09:00', end: '2026-12-30T10:00', type: 'work' };
  assert.equal(d.validateEventBody(base), null);
  assert.equal(d.isValidEventBody(base), true);
  assert.equal(d.validateEventBody(null), '请求体格式不正确');
  assert.equal(d.validateEventBody([]), '请求体格式不正确');
  assert.match(d.validateEventBody({ ...base, title: '  ' }), /标题不能为空/);
  assert.match(d.validateEventBody({ ...base, title: 'x'.repeat(121) }), /标题不能超过 120 字/);
  assert.equal(d.validateEventBody({ ...base, title: 'x'.repeat(120) }), null);

  // 日期时间必须是真实存在的本地时间
  assert.match(d.validateEventBody({ ...base, start: 'a' }), /开始时间格式不正确/);
  assert.match(d.validateEventBody({ ...base, start: '2026-02-30T09:00' }), /开始时间格式不正确/);
  assert.match(d.validateEventBody({ ...base, start: '2026-12-30 09:00' }), /开始时间格式不正确/);
  assert.match(d.validateEventBody({ ...base, start: '2026-12-30T24:00' }), /开始时间格式不正确/);
  assert.match(d.validateEventBody({ ...base, end: 'not-a-date' }), /结束时间格式不正确/);
  assert.match(d.validateEventBody({ ...base, end: '2026-12-30T09:00' }), /结束时间需晚于开始时间/);
  assert.match(d.validateEventBody({ ...base, end: '2026-12-30T08:59' }), /结束时间需晚于开始时间/);
  // 跨天 / 跨年合法；兼容旧数据带秒
  assert.equal(d.validateEventBody({ ...base, start: '2026-12-31T23:00', end: '2027-01-01T00:30' }), null);
  assert.equal(d.validateEventBody({ ...base, start: '2026-12-30T09:00:00', end: '2026-12-30T10:00:00' }), null);

  // 类型枚举
  for (const t of d.EVENT_TYPES) assert.equal(d.validateEventBody({ ...base, type: t }), null);
  assert.match(d.validateEventBody({ ...base, type: 'evil' }), /类型不合法/);
  assert.equal(d.validateEventBody({ ...base, type: '' }), null); // 缺省回退 other

  // 文本长度 / 类型
  assert.match(d.validateEventBody({ ...base, description: 'x'.repeat(2001) }), /描述不能超过 2000 字/);
  assert.equal(d.validateEventBody({ ...base, description: 'x'.repeat(2000) }), null);
  assert.match(d.validateEventBody({ ...base, location: 'x'.repeat(121) }), /地点不能超过 120 字/);
  assert.match(d.validateEventBody({ ...base, description: 123 }), /描述格式不正确/);
});

test('validateMoodBody：情绪枚举、other+extra、便签长度与日期', () => {
  assert.equal(d.validateMoodBody({ mood: 'happy' }), null);
  for (const m of d.MOOD_IDS) assert.equal(d.validateMoodBody({ mood: m }), null);
  assert.match(d.validateMoodBody({ mood: 'ecstatic' }), /情绪不合法/);
  assert.match(d.validateMoodBody({}), /情绪不合法/);
  assert.equal(d.validateMoodBody({ mood: 'other', extra: 'excited' }), null);
  assert.match(d.validateMoodBody({ mood: 'other', extra: 'unknown' }), /心情标签不合法/);
  assert.equal(d.validateMoodBody({ mood: 'other' }), null);
  assert.match(d.validateMoodBody({ mood: 'happy', date: '2026-02-30' }), /日期格式不正确/);
  assert.equal(d.validateMoodBody({ mood: 'happy', date: '2026-12-29' }), null);
  assert.match(d.validateMoodBody({ mood: 'happy', note: 'x'.repeat(1001) }), /便签不能超过 1000 字/);
  assert.equal(d.validateMoodBody({ mood: 'happy', note: 'x'.repeat(1000) }), null);
  assert.match(d.validateMoodBody({ mood: 'happy', note: 5 }), /便签格式不正确/);
});

test('日期/时间纯函数：闰年、非法日期、HH:mm 与旧数据带秒', () => {
  assert.equal(d.isValidDateStr('2028-02-29'), true);
  assert.equal(d.isValidDateStr('2026-02-29'), false);
  assert.equal(d.isValidDateStr('2026-13-01'), false);
  assert.equal(d.isValidDateStr('2026-12-1'), false);
  assert.equal(d.isValidTimeStr('09:00'), true);
  assert.equal(d.isValidTimeStr('23:59'), true);
  assert.equal(d.isValidTimeStr('24:00'), false);
  assert.equal(d.isValidTimeStr('9:00'), false);
  assert.equal(d.parseLocalDateTime('2026-12-29T10:05'), new Date(2026, 11, 29, 10, 5, 0).getTime());
  assert.equal(Number.isNaN(d.parseLocalDateTime('2026-12-29T10:05:99')), true);
  assert.equal(Number.isNaN(d.parseLocalDateTime('2026-12-29')), true);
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

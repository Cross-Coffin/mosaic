'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const today = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'today.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'today.css'), 'utf8');

test('今日时间线已完成事件的首个时间砖显示「已完成」', () => {
  const block = today.slice(today.indexOf('const timeTile ='), today.indexOf('const endText ='));
  assert.match(block, /const timeTile = e\.completed/);
  assert.match(block, /'<div class="tl-time tl-time-done">已完成<\/div>'/);
  assert.match(block, /'<div class="tl-time tl-time-live">进行中<\/div>'/);
  assert.match(block, /e\.allDay \? '全天' : fmtTime\(e\.start\)/);
  assert.match(css, /\.tl-time\.tl-time-done \{[^}]*opacity: 1;/);
});

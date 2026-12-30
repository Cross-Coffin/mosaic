'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const today = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'today.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'today.css'), 'utf8');

test('今日时间线已超时置顶、已完成沉底并显示对应时间砖', () => {
  const start = today.indexOf('function renderToday()');
  const block = today.slice(start, today.indexOf('const deferBar ='));
  assert.match(block, /const isOverdue = \(e\) => !e\.completed && !!e\.end && e\.end < nowStamp/);
  assert.match(block, /const rank = \(e\) => e\.completed \? 2 : isOverdue\(e\) \? 0 : 1/);
  assert.match(block, /if \(rank\(a\) !== rank\(b\)\) return rank\(a\) - rank\(b\)/);
  assert.match(block, /'<div class="tl-time tl-time-done">已完成<\/div>'/);
  assert.match(block, /`<div class="tl-time tl-time-overdue"[^>]*>已超时<\/div>`/);
  assert.match(block, /\$\{overdue \? 'is-overdue' : ''\}/);
  assert.match(css, /\.tl-item\.is-overdue \{[^}]*border-color: #ffd2cc/);
  assert.match(css, /\.tl-time\.tl-time-overdue \{[^}]*color: #c0392b/);
});

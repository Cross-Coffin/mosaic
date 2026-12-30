'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'mosaic.js'), 'utf8');

test('彩砖特效支持任意鼠标落点，键盘触发仍回退按钮中心', () => {
  assert.match(src, /export function playMosaicBurst\(trigger, point\)/);
  const helper = src.slice(src.indexOf('function burstPoint('), src.indexOf('export function playMosaicBurst('));
  assert.match(helper, /Number\.isFinite\(point\.x\)/);
  assert.match(helper, /point\.clientX/);
  assert.match(helper, /x === 0 && y === 0 && !point\.detail/);
  const body = src.slice(src.indexOf('export function playMosaicBurst('), src.indexOf('// 入口绑定'));
  assert.match(body, /const at = burstPoint\(point\)/);
  assert.match(body, /const cx = at \? at\.x : rect\.left \+ rect\.width \/ 2/);
  assert.match(body, /const cy = at \? at\.y : rect\.top \+ rect\.height \/ 2/);
  assert.match(body, /active\.length >= 6/);
});

test('MOSAIC 内任意点击按落点触发，入口按钮按实际鼠标位置触发', () => {
  const init = src.slice(src.indexOf('export function initMosaicEntry('));
  assert.match(init, /const enter = \(trigger, e\) => \{\s*playMosaicBurst\(trigger, e\)/);
  assert.match(init, /enter\(el, e\)/);
  assert.match(init, /view\.addEventListener\('click', \(e\) => \{[\s\S]*?playMosaicBurst\(null, e\)/);
  assert.match(init, /e\.target\.closest\('#mosaic-back'\)/);
});

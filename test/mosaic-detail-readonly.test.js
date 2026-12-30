'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('MOSAIC 砖块详情只读且不切视图', () => {
  const src = read('public/js/app/mosaic.js');
  const openSource = src.slice(src.indexOf('function openSource('), src.indexOf('function loadImage('));
  assert.ok(openSource.includes("openMoodDetail(b.sourceId, { readOnly: true })"));
  assert.ok(openSource.includes("openMosaicDetail('event'"));
  assert.ok(openSource.includes("openMosaicDetail('goal'"));
  assert.ok(openSource.includes("openMosaicDetail('milestone'"));
  assert.doesNotMatch(openSource, /navigateFn/);
  assert.doesNotMatch(src, /openEventModal|openGoalModal|openMilestoneModal/);
  assert.match(src, /#mood-detail:not\(\[hidden\]\)/);
});

test('MOSAIC 详情浮层没有编辑控件与写接口', () => {
  const html = read('public/index.html');
  const modal = html.slice(html.indexOf('<div class="modal-backdrop" id="mosaic-detail"'), html.indexOf('<!-- 成就浮层'));
  assert.ok(modal.includes('id="mosaic-detail"'));
  assert.doesNotMatch(modal, /<(input|select|textarea)\b/);
  assert.doesNotMatch(modal, /btn-save|btn-delete|删除|保存/);
  assert.ok(modal.includes('data-close="mosaic-detail"'));
  const js = read('public/js/app/mosaic-detail.js');
  assert.doesNotMatch(js, /\bapi\(/);
  assert.match(js, /export function openMosaicDetail/);
  assert.match(js, /export function closeMosaicDetail/);
});

test('关闭只读详情回到 MOSAIC，Esc 与 Tab 焦点环已接入', () => {
  const bind = read('public/js/app/bind.js');
  assert.match(bind, /visibleMosaicDetail\(\).*closeMosaicDetail\(true\)/);
  assert.match(bind, /mood-detail.*is-readonly/);
});

test('情绪详情卡只读时隐藏删除按钮，顶部彩条与卡片外沿对齐', () => {
  const css = read('public/css/mood-detail.css');
  assert.match(css, /\.mood-detail-card\.is-readonly \.mood-detail-del \{ display: none; \}/);
  assert.match(css, /\.mood-detail-card::before \{[^}]*top: -1px; left: -1px; right: -1px;/);
  const mood = read('public/js/app/mood.js');
  assert.match(mood, /function openMoodDetail\(id, \{ readOnly = false \} = \{\}\)/);
  assert.match(mood, /card\.classList\.toggle\('is-readonly', readOnly\)/);
  assert.match(mood, /classList\.remove\('is-readonly'\)/);
});

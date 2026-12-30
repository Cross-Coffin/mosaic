'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app', 'settings.js'), 'utf8');

test('音量滑块拖动时以实时缓存为准，不被数据层旧偏好弹回', () => {
  const sync = src.slice(src.indexOf('function syncSettingsUI('), src.indexOf('function onVolumeInput('));
  assert.match(sync, /const pct = readVolumePct\(item\.key\)/);
  assert.doesNotMatch(sync, /prefPct\(/);
  assert.match(sync, /input\.value = String\(pct\)/);
  assert.match(sync, /input\.style\.setProperty\('--vol-pct', String\(pct\)\)/);
  assert.match(sync, /out\)\s*out\.textContent = pct \+ '%'/);
  const apply = src.slice(src.indexOf('function applyPersistedUi('), src.indexOf('function syncSettingsUI('));
  assert.match(apply, /saveVolumePct\(item\.key, v\)/);
  assert.match(apply, /syncSettingsUI\(\)/);
  const commit = src.slice(src.indexOf('function onVolumeCommit('), src.indexOf('// ---------- 数据备份'));
  assert.match(commit, /saveUiPref\(\{\s*\[volumePrefKey\(kind\)\]: readVolumePct\(key\)\s*\}\)/);
});

test('两路音量滑块为无级 1% 步进，填充与滑块中心对齐', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  for (const id of ['alarm-volume', 'achievement-volume']) {
    assert.match(html, new RegExp(`<input[^>]*id="${id}"[^>]*min="0" max="100" step="1"`));
  }
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'settings.css'), 'utf8');
  assert.match(css, /--vol-track: 8px; --vol-thumb: 16px;/);
  assert.match(css, /calc\(var\(--vol-thumb\) \/ 2 \+ \(100% - var\(--vol-thumb\)\) \* var\(--vol-pct, 100\) \/ 100\)/);
});

// Mosaic · 启动入口（ES module）
import { escapeHtml } from '../shared/util.js';
import { mountSprite } from '../shared/sprite.js';
import { startReminderEngine } from './alarm-layer.js';
import { bind } from './bind.js';
import { $ } from './core.js';
import { initMosaicSelects } from './select.js';
import { applyPersistedUi, syncSettingsUI } from './settings.js';
import { applySavedSidebarWidth, initSidebarResize } from './sidebar.js';
import { updateStatsRangeUI } from './stats.js';
import { loadAll, renderView } from './today.js';

(async function init() {
  mountSprite();
  initSidebarResize();
  initMosaicSelects();
  syncSettingsUI();
  bind();
  // 设置今天日期
  const d = new Date();
  $('#sidebar-date').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  try {
    await loadAll();
    renderView('today');
    applyPersistedUi();
    applySavedSidebarWidth();
    updateStatsRangeUI();
  } catch (e) {
    console.error(e);
    $('#today-timeline').innerHTML = `<div class="empty">加载失败：${escapeHtml(e.message)}</div>`;
  }
  startReminderEngine();
})();

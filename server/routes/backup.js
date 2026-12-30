// 备份路由：
//   GET  /api/backup  导出全部数据（单个 JSON 包，带 format / schemaVersion / exportedAt）
//   POST /api/backup  导入恢复（校验 → 迁移 → 先快照当前数据 → 整库替换并落盘）
// 导入同时是损坏隔离（.locked）资源的恢复通道：校验通过后清除锁定标记再写入。
'use strict';

const {
  store, persist, SCHEMA_VERSION, migrateData, writeMeta,
  clearDataLocks, getDataHealth, snapshotBeforeImport,
} = require('../store');
const { sendJson, readBody } = require('../http');
const { syncAchievements } = require('../achievements');
const { isValidDateStr } = require('../dates');

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function validateImportData(d) {
  if (!isPlainObject(d)) return '备份内容缺少 data 对象';
  for (const key of ['events', 'goals', 'moods']) {
    if (!Array.isArray(d[key])) return `备份缺少 ${key} 列表`;
  }
  if (!isPlainObject(d.settings)) return '备份缺少 settings 设置';
  for (const ev of d.events) {
    if (!isPlainObject(ev) || typeof ev.id !== 'string' || typeof ev.title !== 'string' ||
        typeof ev.start !== 'string' || typeof ev.end !== 'string') {
      return '备份里的事件记录不完整（需要 id / title / start / end）';
    }
    if (ev.achievementKind !== undefined) {
      if (!['milestone', 'goal'].includes(ev.achievementKind)) return '备份里的成就事件类型不合法';
      const hasRef = typeof ev.achievementRef === 'string' && !!ev.achievementRef;
      const hasLegacyRef = typeof ev.achievementRefId === 'string' && !!ev.achievementRefId;
      if (!hasRef && !hasLegacyRef) return '备份里的成就事件缺少来源标识';
      if (ev.completedAt !== undefined && typeof ev.completedAt !== 'string') return '备份里的成就事件完成时间格式不正确';
    }
    if (ev.achievementKind === undefined && ev.completedAt !== undefined && typeof ev.completedAt !== 'string') {
      return '备份里的事件完成时间格式不正确';
    }
    if (ev.repeat !== undefined && ev.repeat !== null) {
      if (!isPlainObject(ev.repeat)) return '备份里的重复设置格式不正确';
      if (!['daily', 'weekly', 'monthly'].includes(ev.repeat.freq)) return '备份里的重复频率不合法';
      if (ev.repeat.freq === 'weekly') {
        if (!Array.isArray(ev.repeat.weekdays) || ev.repeat.weekdays.length === 0) return '备份里的每周重复缺少星期';
        for (const w of ev.repeat.weekdays) if (!Number.isInteger(w) || w < 0 || w > 6) return '备份里的星期设置不合法';
      }
      if (ev.repeat.until !== null && ev.repeat.until !== undefined && !isValidDateStr(ev.repeat.until)) {
        return '备份里的重复截止日格式不正确';
      }
      for (const key of ['completedOccurrences', 'skippedOccurrences']) {
        if (ev[key] !== undefined && (!Array.isArray(ev[key]) || ev[key].some((d) => !isValidDateStr(d)))) {
          return '备份里的重复日程日期记录不合法';
        }
      }
      for (const key of ['occurrenceMoves', 'completedAtOccurrences', 'occurrenceReminders']) {
        if (ev[key] !== undefined && !isPlainObject(ev[key])) return '备份里的重复日程状态不合法';
      }
    }
  }
  for (const g of d.goals) {
    if (!isPlainObject(g) || typeof g.id !== 'string' || typeof g.title !== 'string' || !Array.isArray(g.milestones)) {
      return '备份里的目标记录不完整（需要 id / title / milestones）';
    }
  }
  for (const m of d.moods) {
    if (!isPlainObject(m) || typeof m.id !== 'string' || typeof m.date !== 'string' || typeof m.mood !== 'string') {
      return '备份里的情绪记录不完整（需要 id / date / mood）';
    }
  }
  if (d.trash !== undefined) {
    if (!Array.isArray(d.trash)) return '备份里的 trash 必须是列表';
    for (const it of d.trash) {
      if (!isPlainObject(it) || typeof it.id !== 'string' || typeof it.type !== 'string' || !isPlainObject(it.data)) {
        return '备份里的回收站记录不完整（需要 id / type / data）';
      }
      if (!['event', 'goal', 'mood'].includes(it.type)) return '备份里的回收站记录类型不合法';
    }
  }
  return null;
}

function currentData() {
  return {
    events: store.events,
    goals: store.goals,
    moods: store.moods,
    settings: store.settings,
    trash: store.trash,
  };
}

module.exports = async function handleBackup({ method, id, req, res }) {
  if (id) return false;

  if (method === 'GET') {
    const health = getDataHealth();
    return sendJson(res, 200, {
      format: 'mosaic-backup',
      app: 'mosaic',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      warnings: health.locked.map((l) => l.message),
      data: currentData(),
    });
  }

  if (method === 'POST') {
    let b;
    try {
      b = await readBody(req);
    } catch (e) {
      return sendJson(res, 400, { error: e.message === 'body too large' ? '备份文件超过 5 MB 上限' : '备份文件不是有效的 JSON' });
    }
    if (!isPlainObject(b) || b.format !== 'mosaic-backup') {
      return sendJson(res, 400, { error: '不是 Mosaic 备份文件' });
    }
    const fromVersion = Number.isInteger(b.schemaVersion) ? b.schemaVersion : 0;
    if (fromVersion < 0) return sendJson(res, 400, { error: '备份文件的 schemaVersion 不合法' });
    if (fromVersion > SCHEMA_VERSION) {
      return sendJson(res, 400, { error: `备份来自更高版本的数据格式（v${fromVersion}），当前程序只支持到 v${SCHEMA_VERSION}` });
    }
    const problem = validateImportData(b.data);
    if (problem) return sendJson(res, 400, { error: problem });

    const next = migrateData(b.data, fromVersion);
    const afterMigrate = validateImportData(next);
    if (afterMigrate) return sendJson(res, 400, { error: afterMigrate });

    let backupName;
    try {
      backupName = snapshotBeforeImport();
    } catch (e) {
      return sendJson(res, 500, { error: `导入前备份失败，已中止导入：${e.message}` });
    }

    const previous = currentData();
    try {
      clearDataLocks();
      store.events = next.events;
      store.goals = next.goals;
      store.moods = next.moods;
      store.settings = next.settings;
      store.trash = next.trash;
      for (const name of ['events', 'goals', 'moods', 'settings', 'trash']) persist(name);
      syncAchievements();
      writeMeta();
    } catch (e) {
      // 尽力回滚到导入前的内存与文件
      store.events = previous.events;
      store.goals = previous.goals;
      store.moods = previous.moods;
      store.settings = previous.settings;
      store.trash = previous.trash;
      for (const name of ['events', 'goals', 'moods', 'settings', 'trash']) {
        try { persist(name); } catch (_) { /* 回滚也失败时保留快照供人工恢复 */ }
      }
      return sendJson(res, 500, { error: `导入失败：${e.message}。导入前数据已保存在 data/backups/${backupName}` });
    }

    return sendJson(res, 200, {
      ok: true,
      imported: { events: store.events.length, goals: store.goals.length, moods: store.moods.length, trash: store.trash.length },
      schemaVersion: SCHEMA_VERSION,
      preImportBackup: backupName,
    });
  }

  return false;
};

// Mosaic 数据层：JSON 文件存储（原子写入 + 自动备份 + 损坏隔离 + schema 迁移）
// 路径规则：开发 = 项目 data/；打包后由 Electron 通过 MOSAIC_DATA_DIR 指向 exe 旁 data/
//
// 数据安全约定：
//   - 每次写盘前：把上一版复制为 <name>.json.bak；每天第一次写入前再把当日之前的版本
//     复制到 backups/<name>.<YYYY-MM-DD>.json（每个文件保留最近 BACKUP_KEEP_DAYS 天）
//   - 解析失败：把坏文件改名为 <name>.json.corrupt-<时间戳> 保留，并写 <name>.json.locked
//     标记；本进程及之后重启都拒绝写这个资源（persist 抛错），直到导入恢复或人工处理
//   - schemaVersion 存于 data/meta.json；旧数据启动时按 MIGRATIONS 逐级迁移
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.MOSAIC_DATA_DIR || path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP_DAYS = 14;
const PRE_IMPORT_KEEP = 10;
const SCHEMA_VERSION = 6;
const TRASH_RETENTION_DAYS = 30;

const FILES = {
  events: 'events.json',
  goals: 'goals.json',
  moods: 'moods.json',
  settings: 'settings.json',
  trash: 'trash.json',
};

const DEFAULT_UI = {
  alarmVolume: null, // 0–100；null 表示沿用旧版 localStorage 或默认值
  achievementVolume: null,
  sidebarWidth: null,
  lastEventType: null,
  mosaicMode: 'art', // art=纯色艺术墙 / aligned=日期对齐墙
  mosaicPoster: 'classic', // classic=经典海报 / annual=年度海报
};

const DEFAULT_SETTINGS = {
  // 旧版设置字段：保留默认值与 PUT 白名单只为兼容旧备份 / 旧前端，当前界面不读取
  userName: '我',
  weekStart: 1, // 0=周日 1=周一
  workStart: '09:00',
  workEnd: '18:00',
  hallFeatured: [], // 统计页陈列馆自选展示的 4 座目标 id；空数组表示自动取最近收录的 4 座
  ui: Object.assign({}, DEFAULT_UI),
};

// 只读保护信息：meta.json 的 schemaVersion 高于本程序支持的 SCHEMA_VERSION 时设置，见 runStartupMigrations()
let readOnlyInfo = null;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function pad2(n) { return String(n).padStart(2, '0'); }

// 本地日期 YYYY-MM-DD（按天轮转的备份名用本地日期，和用户感知一致）
function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 本地时间戳 YYYYMMDD-HHmmss-SSS（隔离文件 / 导入前快照用）
function localStamp(d = new Date()) {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}-${String(d.getMilliseconds()).padStart(3, '0')}`;
}

// ---------- 备份轮转 ----------

function pruneDailyBackups(base) {
  try {
    const prefix = base + '.';
    const names = fs.readdirSync(BACKUP_DIR)
      .filter((n) => n.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}\.json$/.test(n.slice(prefix.length)))
      .sort();
    while (names.length > BACKUP_KEEP_DAYS) {
      fs.unlinkSync(path.join(BACKUP_DIR, names.shift()));
    }
  } catch (e) {
    console.error(`[mosaic] 清理旧备份失败：${e.message}`);
  }
}

// 写入前调用：保留上一版 .bak；每天首次写入时额外存一份当日之前的日备份
function backupBeforeWrite(file) {
  if (!fs.existsSync(file)) return null;
  ensureBackupDir();
  const base = path.basename(file, '.json');
  const daily = path.join(BACKUP_DIR, `${base}.${localDateStr()}.json`);
  if (!fs.existsSync(daily)) {
    fs.copyFileSync(file, daily);
    pruneDailyBackups(base);
  }
  fs.copyFileSync(file, file + '.bak');
  return daily;
}

// ---------- 损坏隔离（持久锁定标记） ----------

const lockedResources = new Map(); // 绝对路径 -> { quarantinedTo, message }

function lockMarkerPath(file) { return file + '.locked'; }

function lockResource(file, info) {
  lockedResources.set(file, info);
  try {
    fs.writeFileSync(lockMarkerPath(file), JSON.stringify({
      file: path.basename(file),
      quarantinedTo: info.quarantinedTo ? path.basename(info.quarantinedTo) : null,
      message: info.message,
      lockedAt: new Date().toISOString(),
    }, null, 2), 'utf8');
  } catch (e) {
    console.error(`[mosaic] 写入锁定标记失败：${e.message}`);
  }
}

function readLockMarker(file) {
  const marker = lockMarkerPath(file);
  if (!fs.existsSync(marker)) return null;
  try {
    return JSON.parse(fs.readFileSync(marker, 'utf8'));
  } catch (_) {
    return { quarantinedTo: null, message: `数据文件 ${path.basename(file)} 处于锁定状态（.locked 标记不可读）` };
  }
}

// 把损坏 / 结构不符的文件改名保留（绝不删除），再写锁定标记；返回 fallback 供内存暂用
function quarantineCorrupt(file, fallback, reason) {
  let quarantinedTo = null;
  const stamp = localStamp();
  let target = `${file}.corrupt-${stamp}`;
  let i = 1;
  while (fs.existsSync(target)) target = `${file}.corrupt-${stamp}-${i++}`;
  try {
    fs.renameSync(file, target);
    quarantinedTo = target;
  } catch (re) {
    console.error(`[mosaic] 隔离损坏文件 ${path.basename(file)} 失败：${re.message}`);
  }
  const message = quarantinedTo
    ? `数据文件 ${path.basename(file)} ${reason}，已隔离为 ${path.basename(quarantinedTo)}；为避免覆盖，该资源已暂停写入`
    : `数据文件 ${path.basename(file)} ${reason}且隔离失败（原文件保留）；为避免覆盖，该资源已暂停写入`;
  lockResource(file, { quarantinedTo, message });
  console.error(`[mosaic] ${message}`);
  return fallback;
}

function loadJson(file, fallback) {
  // 之前进程隔离过、还没恢复：保持锁定，避免把空数据写回去
  const marker = readLockMarker(file);
  if (marker) {
    const info = {
      quarantinedTo: marker.quarantinedTo ? path.join(path.dirname(file), marker.quarantinedTo) : null,
      message: marker.message || `数据文件 ${path.basename(file)} 已锁定，暂停写入`,
    };
    lockedResources.set(file, info);
    console.error(`[mosaic] ${info.message}`);
    return fallback;
  }
  if (!fs.existsSync(file)) return fallback;
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    const message = `读取 ${path.basename(file)} 失败（${e.message}），为避免覆盖已暂停该资源写入`;
    lockResource(file, { quarantinedTo: null, message });
    console.error(`[mosaic] ${message}`);
    return fallback;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    // 坏文件改名保留（绝不删除），再写锁定标记
    console.error(`[mosaic] 数据文件 ${path.basename(file)} 解析失败：${e.message}`);
    return quarantineCorrupt(file, fallback, '解析失败');
  }
  // 语法合法但结构不符（例如 events.json 是 {}、null、"..."）同样隔离并锁定，
  // 否则后续 persist 会把错误形状的数据写回文件，或让业务代码在 null.filter 处崩溃。
  const expectArray = Array.isArray(fallback);
  const shapeOk = expectArray
    ? Array.isArray(parsed)
    : (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed));
  if (!shapeOk) {
    return quarantineCorrupt(file, fallback, `数据结构不符（期望${expectArray ? '数组' : '对象'}）`);
  }
  return parsed;
}

// 导入恢复时调用：清掉锁定标记，允许重新写入（调用方负责先校验备份内容）
function clearDataLocks() {
  for (const file of Array.from(lockedResources.keys())) {
    try {
      if (fs.existsSync(lockMarkerPath(file))) fs.unlinkSync(lockMarkerPath(file));
    } catch (e) {
      console.error(`[mosaic] 清除锁定标记失败：${e.message}`);
    }
  }
  lockedResources.clear();
}

function getDataHealth() {
  return {
    schemaVersion: SCHEMA_VERSION,
    backupKeepDays: BACKUP_KEEP_DAYS,
    locked: Array.from(lockedResources.entries()).map(([file, info]) => ({
      file: path.basename(file),
      quarantinedTo: info.quarantinedTo ? path.basename(info.quarantinedTo) : null,
      message: info.message,
    })),
  };
}

// ---------- 原子写入 ----------

function saveJson(file, data) {
  ensureDataDir();
  const tmp = file + '.tmp';
  const json = JSON.stringify(data, null, 2);
  // 先完整写入临时文件并 fsync，再替换正式文件
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, json, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  // 备份现有版本（备份失败不阻塞写入，但留下日志）
  try {
    backupBeforeWrite(file);
  } catch (e) {
    console.error(`[mosaic] 写入前备份失败（继续写入）：${e.message}`);
  }
  try {
    // Windows 下 Node 的 rename 会覆盖已存在文件；失败时保留原文件，绝不再先删原件
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
    throw e;
  }
}

// ---------- schemaVersion 与迁移 ----------

// 迁移函数按「目标版本」登记，必须幂等。v1 = 首个带版本号的基线：补齐早期数据缺失的缺省字段
const MIGRATIONS = {
  1(data) {
    for (const ev of data.events) {
      if (typeof ev.completed !== 'boolean') ev.completed = !!ev.completed;
      if (!Array.isArray(ev.deferredDates)) ev.deferredDates = [];
      if (!ev.achievementKind && !Object.prototype.hasOwnProperty.call(ev, 'reminderTracks')) ev.reminderTracks = null;
    }
    for (const g of data.goals) {
      if (!Array.isArray(g.milestones)) g.milestones = [];
      if (typeof g.done !== 'boolean') g.done = !!g.done;
      if (typeof g.archived !== 'boolean') g.archived = !!g.archived;
    }
    data.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
    if (!Array.isArray(data.settings.hallFeatured)) data.settings.hallFeatured = [];
    return data;
  },
  // v2：回收站 + 界面偏好（音量 / 侧栏宽度 / 上次事件类型）进入 settings.ui，不再只存在 localStorage
  2(data) {
    if (!Array.isArray(data.trash)) data.trash = [];
    const ui = data.settings.ui && typeof data.settings.ui === 'object' && !Array.isArray(data.settings.ui) ? data.settings.ui : {};
    data.settings.ui = Object.assign({}, DEFAULT_UI, ui);
    return data;
  },
  // v3：普通已完成事件补 completedAt；按目标状态重建只读的成就事件（幂等，重复执行不产生重复）
  3(data) {
    const ts = new Date().toISOString();
    const { pickTime, reconcileAchievements } = require('./achievements');
    for (const ev of data.events) {
      if (!ev || ev.achievementKind || !ev.completed || ev.completedAt) continue;
      const t = pickTime(ev.updatedAt, ev.createdAt, ts);
      if (t) ev.completedAt = t;
    }
    reconcileAchievements(data.events, data.goals, { now: ts });
    return data;
  },
  // v4：成就事件改为 achievementRef（ms:<gid>:<mid> / goal:<gid>）、1h 时段 [t−1h, t) 与标题「完成里程碑 / 达成目标」，
  // 清掉旧 achievementRefId 与提醒字段（reconcileAchievements 幂等）
  4(data) {
    const ts = new Date().toISOString();
    const { pickTime, reconcileAchievements } = require('./achievements');
    for (const ev of data.events) {
      if (!ev || ev.achievementKind || !ev.completed || ev.completedAt) continue;
      const t = pickTime(ev.updatedAt, ev.createdAt, ts);
      if (t) ev.completedAt = t;
    }
    reconcileAchievements(data.events, data.goals, { now: ts });
    return data;
  },
  // v5：重复日程（简单预设）。旧数据补 repeat:null；重复主记录补齐单次状态容器（幂等）
  5(data) {
    for (const ev of data.events) {
      if (!ev || ev.achievementKind) continue;
      if (ev.repeat && typeof ev.repeat === 'object' && !Array.isArray(ev.repeat)) {
        if (!Array.isArray(ev.completedOccurrences)) ev.completedOccurrences = [];
        if (!Array.isArray(ev.skippedOccurrences)) ev.skippedOccurrences = [];
        if (!ev.occurrenceMoves || typeof ev.occurrenceMoves !== 'object' || Array.isArray(ev.occurrenceMoves)) ev.occurrenceMoves = {};
        if (!ev.completedAtOccurrences || typeof ev.completedAtOccurrences !== 'object' || Array.isArray(ev.completedAtOccurrences)) ev.completedAtOccurrences = {};
        if (!ev.occurrenceReminders || typeof ev.occurrenceReminders !== 'object' || Array.isArray(ev.occurrenceReminders)) ev.occurrenceReminders = {};
      } else {
        ev.repeat = null;
      }
    }
    return data;
  },
  // v6：统一时间锚点——心情 date/time 以 createdAt（记录时刻）为准；补齐 MOSAIC 视图偏好（幂等）
  6(data) {
    const { moodAnchor } = require('./dates');
    for (const m of data.moods) {
      if (!m || typeof m !== 'object') continue;
      const anchor = moodAnchor(m);
      m.date = anchor.date;
      m.time = anchor.time;
      if (!m.createdAt) {
        const [y, mo, da] = anchor.date.split('-').map(Number);
        const [h, mi] = anchor.time.split(':').map(Number);
        m.createdAt = new Date(y, mo - 1, da, h, mi, 0, 0).toISOString();
      }
    }
    const ui = data.settings.ui && typeof data.settings.ui === 'object' && !Array.isArray(data.settings.ui) ? data.settings.ui : {};
    data.settings.ui = Object.assign({}, DEFAULT_UI, ui);
    return data;
  },
};

function migrateData(data, fromVersion) {
  const out = {
    events: Array.isArray(data && data.events) ? data.events : [],
    goals: Array.isArray(data && data.goals) ? data.goals : [],
    moods: Array.isArray(data && data.moods) ? data.moods : [],
    trash: Array.isArray(data && data.trash) ? data.trash : [],
    settings: Object.assign({}, DEFAULT_SETTINGS,
      data && data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings) ? data.settings : {}),
  };
  const from = Number.isInteger(fromVersion) && fromVersion >= 0 ? fromVersion : 0;
  // v1 的补缺省是幂等的（只补缺失字段、不覆盖已有值）：无论备份声明哪个版本都先补齐，
  // 这样即便手工改过 schemaVersion 或字段不全的备份也能安全导入
  if (SCHEMA_VERSION >= 1) MIGRATIONS[1](out);
  for (let v = Math.max(from + 1, 2); v <= SCHEMA_VERSION; v++) {
    if (MIGRATIONS[v]) MIGRATIONS[v](out);
  }
  return out;
}

const META_PATH = path.join(DATA_DIR, 'meta.json');

function readSchemaVersion() {
  try {
    if (!fs.existsSync(META_PATH)) return 0;
    const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
    return Number.isInteger(meta.schemaVersion) ? meta.schemaVersion : 0;
  } catch (e) {
    console.error(`[mosaic] 读取 meta.json 失败，按 v0 处理：${e.message}`);
    return 0;
  }
}

function writeMeta() {
  saveJson(META_PATH, { schemaVersion: SCHEMA_VERSION, updatedAt: new Date().toISOString() });
}

// ---------- 启动载入 ----------

const loadedSettings = loadJson(path.join(DATA_DIR, FILES.settings), {});
const store = {
  events: loadJson(path.join(DATA_DIR, FILES.events), []),
  goals: loadJson(path.join(DATA_DIR, FILES.goals), []),
  moods: loadJson(path.join(DATA_DIR, FILES.moods), []),
  settings: Object.assign({}, DEFAULT_SETTINGS, loadedSettings, {
    ui: Object.assign({}, DEFAULT_UI,
      loadedSettings.ui && typeof loadedSettings.ui === 'object' && !Array.isArray(loadedSettings.ui) ? loadedSettings.ui : {}),
  }),
  trash: loadJson(path.join(DATA_DIR, FILES.trash), []),
};

function persist(name) {
  if (readOnlyInfo) {
    const err = new Error(`${readOnlyInfo.reason}。当前为只读保护，未写入任何数据；请升级 Mosaic 后再修改`);
    err.code = 'DATA_READ_ONLY';
    throw err;
  }
  const file = path.join(DATA_DIR, FILES[name]);
  const lock = lockedResources.get(file);
  if (lock) {
    const err = new Error(lock.message + '。请导入备份恢复，或关闭 Mosaic 后手工处理隔离文件再重启');
    err.code = 'DATA_QUARANTINED';
    throw err;
  }
  saveJson(file, store[name]);
}

function runStartupMigrations() {
  const current = readSchemaVersion();
  if (current > SCHEMA_VERSION) {
    readOnlyInfo = {
      reason: `数据来自更新版本的 Mosaic（数据 schema v${current}，当前程序最高支持 v${SCHEMA_VERSION}）`,
    };
    console.warn(`[mosaic] meta.json 版本 v${current} 高于程序支持的 v${SCHEMA_VERSION}，跳过迁移`);
    return;
  }
  if (current === SCHEMA_VERSION) return;
  Object.assign(store, migrateData(store, current));
  for (const name of Object.keys(FILES)) {
    const file = path.join(DATA_DIR, FILES[name]);
    if (lockedResources.has(file)) continue; // 损坏隔离的资源保持原样，等待导入恢复
    try {
      persist(name);
    } catch (e) {
      console.error(`[mosaic] 迁移落盘 ${name} 失败：${e.message}`);
    }
  }
  try {
    writeMeta();
  } catch (e) {
    console.error(`[mosaic] 写入 meta.json 失败：${e.message}`);
  }
  console.log(`[mosaic] 数据 schema 已从 v${current} 迁移到 v${SCHEMA_VERSION}`);
}

runStartupMigrations();

// 只读保护：数据 schema 比当前程序新时，整个会话拒绝任何写入，避免旧代码用旧结构覆盖新数据
function isReadOnly() {
  return !!readOnlyInfo;
}

function getReadOnlyReason() {
  return readOnlyInfo ? readOnlyInfo.reason : null;
}

// 导入前把当前全部数据存一份完整快照（backups/pre-import-*.json，只留最近 PRE_IMPORT_KEEP 份）
function snapshotBeforeImport() {
  ensureBackupDir();
  const name = `pre-import-${localStamp()}.json`;
  const file = path.join(BACKUP_DIR, name);
  const bundle = {
    format: 'mosaic-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      events: store.events,
      goals: store.goals,
      moods: store.moods,
      settings: store.settings,
      trash: store.trash,
    },
  };
  fs.writeFileSync(file, JSON.stringify(bundle, null, 2), 'utf8');
  try {
    const names = fs.readdirSync(BACKUP_DIR)
      .filter((n) => /^pre-import-\d{8}-\d{6}-\d{3}\.json$/.test(n))
      .sort();
    while (names.length > PRE_IMPORT_KEEP) fs.unlinkSync(path.join(BACKUP_DIR, names.shift()));
  } catch (e) {
    console.error(`[mosaic] 清理旧导入快照失败：${e.message}`);
  }
  return name;
}

function uid() {
  return crypto.randomUUID();
}

function now() {
  return new Date().toISOString();
}

module.exports = {
  ROOT, DATA_DIR, PUBLIC_DIR, BACKUP_DIR,
  FILES, DEFAULT_SETTINGS,
  SCHEMA_VERSION, MIGRATIONS, BACKUP_KEEP_DAYS, TRASH_RETENTION_DAYS,
  ensureDataDir, loadJson, saveJson,
  store, persist, uid, now,
  migrateData, readSchemaVersion, writeMeta,
  clearDataLocks, getDataHealth, snapshotBeforeImport, isReadOnly, getReadOnlyReason,
};

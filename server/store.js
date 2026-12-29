// Mosaic 数据层：JSON 文件存储（原子写入）+ 内存 store + 持久化
// 路径规则：开发 = 项目 data/；打包后由 Electron 通过 MOSAIC_DATA_DIR 指向 exe 旁 data/
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.MOSAIC_DATA_DIR || path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');

const FILES = {
  events: 'events.json',
  goals: 'goals.json',
  moods: 'moods.json',
  settings: 'settings.json',
};

const DEFAULT_SETTINGS = {
  userName: '我',
  weekStart: 1, // 0=周日 1=周一
  workStart: '09:00',
  workEnd: '18:00',
  hallFeatured: [], // 统计页陈列馆自选展示的 4 座目标 id；空数组表示自动取最近收录的 4 座
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`[mosaic] 读取 ${path.basename(file)} 失败：${e.message}`);
    return fallback;
  }
}

function saveJson(file, data) {
  ensureDataDir();
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  // Windows 下 rename 覆盖已存在文件需要先删除目标
  try {
    fs.renameSync(tmp, file);
  } catch (e) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.renameSync(tmp, file);
  }
}

// 启动时载入一次；之后所有读写都走这个内存 store，写操作后调用 persist(name) 落盘
const store = {
  events: loadJson(path.join(DATA_DIR, FILES.events), []),
  goals: loadJson(path.join(DATA_DIR, FILES.goals), []),
  moods: loadJson(path.join(DATA_DIR, FILES.moods), []),
  settings: Object.assign({}, DEFAULT_SETTINGS, loadJson(path.join(DATA_DIR, FILES.settings), {})),
};

function persist(name) {
  saveJson(path.join(DATA_DIR, FILES[name]), store[name]);
}

function uid() {
  return crypto.randomUUID();
}

function now() {
  return new Date().toISOString();
}

module.exports = {
  ROOT, DATA_DIR, PUBLIC_DIR,
  FILES, DEFAULT_SETTINGS,
  ensureDataDir, loadJson, saveJson,
  store, persist, uid, now,
};

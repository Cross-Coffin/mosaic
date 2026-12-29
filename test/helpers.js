// 测试小工具：每个测试文件用独立临时数据目录，绝不碰项目 data/ 与真实用户数据
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function makeTempDataDir(prefix = 'mosaic-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// store 在 require 时读取 MOSAIC_DATA_DIR；清掉模块缓存重新 require 得到全新实例
function freshStore(dataDir) {
  const storePath = require.resolve('../server/store');
  process.env.MOSAIC_DATA_DIR = dataDir;
  delete require.cache[storePath];
  return require('../server/store');
}

function rmDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { makeTempDataDir, freshStore, rmDir };

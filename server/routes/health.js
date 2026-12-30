// 健康握手：GET /api/health 只暴露本机服务身份（不返回任何用户数据）。
// Electron 在端口被占用时用它判断：是同一版本的 Mosaic 可复用，还是别的程序 / 旧版本 → 换端口。
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { sendJson } = require('../http');
const { SCHEMA_VERSION, getDataHealth, isReadOnly, getReadOnlyReason } = require('../store');

const INSTANCE_ID = crypto.randomUUID();
let version = '0.0.0';
try {
  const pkgText = fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8').replace(/^\uFEFF/, '');
  const pkg = JSON.parse(pkgText);
  if (pkg && typeof pkg.version === 'string') version = pkg.version;
} catch (_) { /* 读不到版本号时保留兜底值，握手仍可按 appId 判断 */ }

function getHealthInfo() {
  return {
    appId: 'mosaic',
    service: 'mosaic-local-api',
    version,
    schemaVersion: SCHEMA_VERSION,
    instanceId: INSTANCE_ID,
    // 数据健康摘要（只含 schema 版本、锁定的数据文件名等元信息，不含任何用户数据）：
    // 前端首屏据此提示「只读保护 / 部分数据被隔离」，Electron 握手仍只比对 appId + version
    readOnly: isReadOnly(),
    readOnlyReason: getReadOnlyReason(),
    dataHealth: getDataHealth(),
  };
}

module.exports = async function handleHealth({ method, res }) {
  if (method !== 'GET') return false;
  return sendJson(res, 200, getHealthInfo());
};

module.exports.getHealthInfo = getHealthInfo;
module.exports.INSTANCE_ID = INSTANCE_ID;

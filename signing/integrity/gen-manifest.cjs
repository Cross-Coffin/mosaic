// 重新生成 <demoDir>\_SIGNATURE\MANIFEST.sha256（UTF-8 无 BOM）
// 遍历分发目录所有文件，排除 _SIGNATURE\ 与 data\，按相对路径排序，
// 每行：小写SHA256<TAB>字节数<TAB>相对路径(/)
// 用法: node gen-manifest.cjs [demoDir]
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = process.argv[2] || 'E:/DS/WORK/mosaic_demo';
const outPath = path.join(root, '_SIGNATURE', 'MANIFEST.sha256');
const EXCLUDE = ['_SIGNATURE', 'data'];

function sha256File(p) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(p, 'r');
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return h.digest('hex');
}

const files = [];
(function walk(dir, relBase) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? relBase + '/' + ent.name : ent.name;
    if (!relBase && EXCLUDE.includes(ent.name)) continue;
    if (ent.isDirectory()) walk(path.join(dir, ent.name), rel);
    else files.push(rel);
  }
})(root, '');
files.sort();

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

const lines = [
  '# Mosaic Demo 完整性清单 v1',
  '# 生成时间: ' + stamp,
  '# 签名证书: CN=Mosaic Demo Personal Code Signing, O=Mosaic Demo, C=CN',
  '# 指纹: E726E630F496CBC0A7CA8FB055F55C4D5D3CEF84',
  '# 格式: SHA256<TAB>字节数<TAB>相对路径',
];
for (const rel of files) {
  const full = path.join(root, ...rel.split('/'));
  const st = fs.statSync(full);
  lines.push(`${sha256File(full)}\t${st.size}\t${rel}`);
}
fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
console.log('manifest written:', files.length, 'records;', 'bytes=', fs.statSync(outPath).size);
for (const rel of files) {
  if (/Mosaic\.exe$|app\.asar$|integrity-check|启动|验证/.test(rel)) {
    const full = path.join(root, ...rel.split('/'));
    console.log('  ', rel, fs.statSync(full).size, sha256File(full).slice(0, 16) + '…');
  }
}

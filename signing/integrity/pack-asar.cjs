// 把 staging 目录重打包为 asar 并打印 raw header 的 SHA256（供写入 EXE 的 INTEGRITY/ELECTRONASAR 资源）
// 用法: node pack-asar.cjs <stagingDir> <out.asar> [nodeModulesDir]
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const nm = process.argv[4] || 'E:/DS/WORK/mosaic/node_modules';
const a = require(path.join(nm, '@electron', 'asar'));

(async () => {
  const src = process.argv[2];
  const dest = process.argv[3];
  if (!src || !dest) {
    console.error('usage: node pack-asar.cjs <stagingDir> <out.asar> [nodeModulesDir]');
    process.exit(2);
  }
  await a.createPackageWithOptions(src, dest, {});
  const raw = a.getRawHeader(dest);
  const hash = crypto.createHash('sha256').update(raw.headerString, 'utf8').digest('hex');
  console.log('packed:', dest, 'size=', fs.statSync(dest).size, 'headerString=', raw.headerString.length, 'sha256=', hash);
})().catch((e) => { console.error(e); process.exit(1); });

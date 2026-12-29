// Mosaic 启动完整性自检（仅打包态使用）
// 用内嵌在 app.asar 里的公钥验证 _SIGNATURE\MANIFEST.sha256 的数字签名，
// 再逐文件比对 SHA256 与字节数，并检查程序目录里是否有清单之外的多余文件。
// 私钥不随分发版提供；任何程序文件被改动、缺失或混入多余文件都会校验失败。
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// 测试版签名公钥（CN=Mosaic Demo Personal Code Signing，与私钥分离，可公开）
const PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAnN3w0rls3CuDulZSFjnk',
  '8iMBhYnTlASFFX/rSETMghd+QPyxD6rBLu79/g1hcMcC6XuRhgwTKhkRjhPX1xxC',
  '3k5a1Cz7yWb8bk6b7rwkvud95uwGhCXM5MlkgBwK5g2FrxrANbqmZbVxR+DHO81t',
  'ZK1eTDViHorEqNsz9lmivqZdfZy7uYv5hZvEKmrcbWXIXXT8SfueEouckMqJlZrZ',
  'c54ojqd1VDAfKHH/KXXZ3AxIiJcjLPJzJ5fKsNTQZzOrhmNmFPhJBstO4fxkmz1S',
  '+GTYsukQNxqqDfwQGdL+zTMGUBpe9yYM698n/syyRMrJEthqsnNh3xnaxDTKOs7n',
  '9QIDAQAB',
  '-----END PUBLIC KEY-----',
  ''
].join('\n');

// 运行时可写目录与签名元数据不参与「多余文件」检查
const EXCLUDE_TOP_DIRS = ['_SIGNATURE', 'data'];

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function fail(reason) {
  return { ok: false, reason };
}

// rootDir = exe 所在目录（打包后即分发根目录）
function verifyDistribution(rootDir) {
  // Electron 主进程里 fs 对 *.asar 路径有「透明解包」劫持：对 app.asar 本体做 stat/open/read 会被当成
  // 访问虚拟目录。校验期间临时置 process.noAsar = true，让 fs 按普通磁盘文件读取（校验完恢复）。
  const prevNoAsar = process.noAsar;
  const hasElectron = Boolean(process.versions && process.versions.electron);
  if (hasElectron) process.noAsar = true;
  try {
    return verifyDistributionInner(rootDir);
  } finally {
    if (hasElectron) process.noAsar = prevNoAsar;
  }
}

function verifyDistributionInner(rootDir) {
  const sigDir = path.join(rootDir, '_SIGNATURE');
  const manifestPath = path.join(sigDir, 'MANIFEST.sha256');
  const sigPath = path.join(sigDir, 'MANIFEST.sha256.sig');

  let manifestBytes;
  let sigBytes;
  try {
    manifestBytes = fs.readFileSync(manifestPath);
    sigBytes = fs.readFileSync(sigPath);
  } catch (e) {
    return fail('缺少签名清单');
  }

  let sigOk = false;
  try {
    sigOk = crypto.verify(
      'sha256',
      manifestBytes,
      { key: PUBLIC_KEY_PEM, padding: crypto.constants.RSA_PKCS1_PADDING },
      sigBytes
    );
  } catch (e) {
    sigOk = false;
  }
  if (!sigOk) return fail('签名清单无效');

  const records = [];
  for (const line of manifestBytes.toString('utf8').split(/\r?\n/)) {
    if (/^\s*(#|$)/.test(line)) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    records.push({ hash: parts[0].toLowerCase(), size: Number(parts[1]), rel: parts[2] });
  }
  if (!records.length) return fail('签名清单为空');

  const known = new Set();
  for (const r of records) {
    const rel = r.rel.replace(/\\/g, '/');
    if (!rel || rel.startsWith('/') || rel.split('/').indexOf('..') !== -1) return fail('签名清单路径非法');
    known.add(rel);
    const full = path.join(rootDir, ...rel.split('/'));
    let st;
    try {
      st = fs.statSync(full);
    } catch (e) {
      return fail('文件缺失：' + rel);
    }
    if (!st.isFile() || st.size !== r.size) return fail('文件被改动：' + rel);
    let hash;
    try {
      hash = sha256File(full);
    } catch (e) {
      return fail('文件无法读取：' + rel);
    }
    if (hash !== r.hash) return fail('文件被改动：' + rel);
  }

  // 清单之外多出来的程序文件
  const actual = [];
  const walk = (dir, relBase) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relBase ? relBase + '/' + ent.name : ent.name;
      if (!relBase && EXCLUDE_TOP_DIRS.indexOf(ent.name) !== -1) continue;
      if (ent.isDirectory()) walk(path.join(dir, ent.name), rel);
      else actual.push(rel);
    }
  };
  try {
    walk(rootDir, '');
  } catch (e) {
    return fail('无法遍历程序目录');
  }
  const extra = actual.filter((rel) => !known.has(rel));
  if (extra.length) return fail('发现多余文件：' + extra.slice(0, 3).join('、'));

  return { ok: true, count: records.length };
}

module.exports = { verifyDistribution };

// 给测试版 Mosaic.exe 注入 ASAR 完整性资源（INTEGRITY/ELECTRONASAR）并翻转 Electron fuses
// 用法: node apply-exe.cjs [demoDir] [nodeModulesDir]
// 注意: 注入资源会剥掉旧的 Authenticode 签名，之后必须重新运行 sign-demo.ps1 重签并重设 Medium 标签。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEMO = process.argv[2] || 'E:/DS/WORK/mosaic_demo';
const NM = process.argv[3] || 'E:/DS/WORK/mosaic/node_modules';
const { NtExecutable, NtExecutableResource, Resource } = require(path.join(NM, 'resedit'));
const { flipFuses, getCurrentFuseWire, FuseVersion, FuseV1Options } = require(path.join(NM, '@electron', 'fuses'));
const asar = require(path.join(NM, '@electron', 'asar'));

const exePath = path.join(DEMO, 'Mosaic.exe');
const asarPath = path.join(DEMO, 'resources', 'app.asar');

(async () => {
  // 1) 计算新 asar 的 raw header 哈希
  const raw = asar.getRawHeader(asarPath);
  const headerHash = crypto.createHash('sha256').update(raw.headerString, 'utf8').digest('hex');
  console.log('[1] asar headerString length:', raw.headerString.length, 'sha256:', headerHash);

  const integrityList = [
    { file: path.win32.normalize('resources\\app.asar'), alg: 'SHA256', value: headerHash },
  ];
  console.log('[1] integrity list:', JSON.stringify(integrityList));

  // 2) 注入资源 INTEGRITY / ELECTRONASAR（忽略旧证书，稍后重签）
  const buf = fs.readFileSync(exePath);
  console.log('[2] exe size before:', buf.length);
  const executable = NtExecutable.from(buf, { ignoreCert: true });
  const resource = NtExecutableResource.from(executable);
  const types = resource.entries.map((e) => `${e.type}/${e.id}`);
  console.log('[2] existing resource entries:', types.length, types.filter((t) => /INTEGRITY/i.test(t)).join(',') || '(no INTEGRITY yet)');

  // 若已有 INTEGRITY/ELECTRONASAR 先移除，避免重复
  for (let i = resource.entries.length - 1; i >= 0; i--) {
    if (String(resource.entries[i].type).toUpperCase() === 'INTEGRITY' && String(resource.entries[i].id).toUpperCase() === 'ELECTRONASAR') {
      resource.entries.splice(i, 1);
    }
  }

  const versionInfo = Resource.VersionInfo.fromEntries(resource.entries);
  if (versionInfo.length !== 1) throw new Error('versionInfo length !== 1: ' + versionInfo.length);
  const languages = versionInfo[0].getAllLanguagesForStringValues();
  if (languages.length !== 1) throw new Error('languages length !== 1: ' + languages.length);
  console.log('[2] lang/codepage:', JSON.stringify(languages[0]));

  resource.entries.push({
    type: 'INTEGRITY',
    id: 'ELECTRONASAR',
    bin: Buffer.from(JSON.stringify(integrityList)),
    lang: languages[0].lang,
    codepage: languages[0].codepage,
  });
  resource.outputResource(executable);
  fs.writeFileSync(exePath, Buffer.from(executable.generate()));
  console.log('[2] resource injected, exe size now:', fs.statSync(exePath).size);

  // 3) 翻转 fuses
  const sentinels = await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  });
  console.log('[3] fuses flipped, sentinels:', sentinels);

  const wire = await getCurrentFuseWire(exePath);
  console.log('[3] fuse wire:', JSON.stringify(wire));
  console.log('[3] named:',
    'RunAsNode=' + wire[FuseV1Options.RunAsNode],
    'NodeOptionsEnv=' + wire[FuseV1Options.EnableNodeOptionsEnvironmentVariable],
    'NodeCliInspect=' + wire[FuseV1Options.EnableNodeCliInspectArguments],
    'EmbeddedAsarIntegrity=' + wire[FuseV1Options.EnableEmbeddedAsarIntegrityValidation],
    'OnlyLoadAppFromAsar=' + wire[FuseV1Options.OnlyLoadAppFromAsar]);
})().catch((e) => { console.error(e); process.exit(1); });

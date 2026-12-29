# Mosaic 测试版 · 启动自检与 ASAR 完整性（防篡改加固）

> 目的：测试分发版（`E:\DS\WORK\mosaic_demo\`）里，只要有人改了程序文件（哪怕只改 `_SIGNATURE` 的清单、往目录里多放一个文件、删一个文件，或动了 `resources\app.asar` 内部），应用就**直接打不开**，而不是「`verify.ps1` 报错但 exe 照样跑」。
> 开发版 `mosaic/release/win-unpacked/` 不受影响（未注入资源、未翻 fuses）。

## 三层机制

| 层 | 做了什么 | 被破坏时的表现 |
|---|---|---|
| ① Electron fuses（`@electron/fuses` 写进 `Mosaic.exe` 的 sentinel） | 关闭 `RunAsNode` / `EnableNodeOptionsEnvironmentVariable` / `EnableNodeCliInspectArguments`；开启 `EnableEmbeddedAsarIntegrityValidation` + `OnlyLoadAppFromAsar` | 不能再用环境变量把 exe 当 Node 跑或注入调试参数；只能加载 asar |
| ② ASAR 完整性（`@electron/asar` 打包时每个文件写入 `integrity: {algorithm,hash,blockSize,blocks}`；`Mosaic.exe` 的 PE 资源 `INTEGRITY/ELECTRONASAR` 写入 `[{file:'resources\\app.asar', alg:'SHA256', value:<app.asar raw header 的 sha256>}]`） | Electron 启动时校验 asar header 与 exe 内资源一致、读取文件时校验 per-file integrity | 动 asar 内任一文件字节 → 约 0.5s 内静默退出（exit 1）；重打 asar 但没更新 exe 资源 → 约 5s 后 0x80000003 崩溃退出 |
| ③ 应用自检（asar 内 `integrity-check.js`，由 `main.js` 在 `app.whenReady()` 之前调用） | `crypto.verify('sha256', manifest, 内嵌公钥, sig)` 验 `_SIGNATURE/MANIFEST.sha256` 签名 → 逐文件比对 SHA256 与字节数 → 列出清单外多余文件；任何失败 → `dialog.showErrorBox('Mosaic · 完整性校验失败', …)` → `app.exit(1)` | 弹窗「Mosaic · 完整性校验失败 / 程序文件已被修改或损坏，无法启动。+ 具体原因（签名清单无效 / 文件缺失：xxx / 发现多余文件：xxx / 文件被修改：xxx）」后退出（exit 1） |

自检实现细节（踩过的坑，别改回去）：
- `integrity-check.js` 的 `verifyDistribution(rootDir)` 内先 `process.noAsar = true`（Electron 的 asar-fs 会把 fs 劫持进 asar 虚拟目录，必须临时关掉才能按普通磁盘文件读 `resources/app.asar` 与 `_SIGNATURE/*`），`finally` 恢复；再调 `verifyDistributionInner`。非 Electron 环境（Node 单测）自动跳过。
- 内嵌公钥是 `mosaic-demo-signing.cer` 的 SPKI（与 `_SIGNATURE/verify.ps1` 同一张证书），不读磁盘上的 `.cer`。
- 清单签名用 pfx 私钥（RSA-2048 / SHA256 / PKCS#1 v1.5），签名对象是 `MANIFEST.sha256` 的原始字节。
- 校验在 `app.whenReady()` 之前同步执行；失败弹窗用 `dialog.showErrorBox`（同步）后 `app.exit(1)`。成功时 `process.noAsar` 已恢复，`require` 后续 asar 内模块正常。
- 根目录里 `data\` 与 `_SIGNATURE\` 不参与清单（见 `_SIGNATURE\签名说明.md`「保护范围」），所以正常使用写数据不会触发自检。

## 目录内容

| 文件 | 作用 |
|---|---|
| `main.js` | **带启动自检的 main.js**（= 开发版 `mosaic/main.js` + 顶部 `require('./integrity-check').verifyDistribution(...)` 与失败弹窗/退出逻辑）。开发版 `mosaic/main.js` 本身**不含**这段，打包测试版时必须用这份覆盖 |
| `integrity-check.js` | 自检模块（纯 Node，内嵌公钥 + `verifyDistribution`） |
| `stage-app.ps1` | 组装 staging：拷开发版 6 项（`main.js` `preload.js` `server.js` `package.json` `server/` `public/`），用本目录 `main.js` 覆盖 + 加 `integrity-check.js` |
| `pack-asar.cjs` | `@electron/asar` 重打包，打印 raw header 的 sha256 |
| `apply-exe.cjs` | 读 asar header 哈希 → 写 PE 资源 `INTEGRITY/ELECTRONASAR` → 翻 fuses → 打印 fuse wire |
| `gen-manifest.cjs` | 重新生成 `_SIGNATURE/MANIFEST.sha256`（排除 `_SIGNATURE` `data`，UTF-8 无 BOM，74 条） |
| `sign-demo.ps1` | Authenticode 重签 exe → `icacls /setintegritylevel Medium` → 重生成清单 → pfx 私钥签清单（密码不落盘，运行时输入或 `-PfxPassword`） |
| `rebuild-demo.ps1` | 一键串起来：stage → pack → 换 asar → apply-exe → sign-demo → `verify.ps1` |

## 改了开发版前端/后端后，重打测试版（最省事）

在 **普通终端 / 管理员 PowerShell**（Medium 或更高完整性，不能在 DSH 低完整性沙箱里跑 `icacls`）里，先完全退出正在运行的 `mosaic_demo\Mosaic.exe`，然后：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File E:\DS\WORK\mosaic\signing\integrity\rebuild-demo.ps1
# 提示 pfx password 时输入；或 -PfxPassword '<密码>'（别写进文件/聊天记录）
```

脚本结束时 `verify.ps1` 退出码 0 即完成。若开发版 `mosaic/main.js` 有新增逻辑，请先把新增部分同步进本目录 `main.js`（两边唯一差异就是自检那段；用 `git diff` 或对比工具核对）。

## 手工步骤（等价）

1. `$stage = powershell -ExecutionPolicy Bypass -File stage-app.ps1`（输出 staging 目录）
2. `node pack-asar.cjs $stage $env:TEMP\app.asar.new E:\DS\WORK\mosaic\node_modules`
3. 复制 `app.asar.new` 覆盖 `E:\DS\WORK\mosaic_demo\resources\app.asar`
4. `node apply-exe.cjs`（默认 `E:/DS/WORK/mosaic_demo` + `E:/DS/WORK/mosaic/node_modules`）
5. `powershell -ExecutionPolicy Bypass -File sign-demo.ps1`（重签 exe + Medium 标签 + manifest + sig）
6. `powershell -ExecutionPolicy Bypass -File E:\DS\WORK\mosaic_demo\_SIGNATURE\verify.ps1` → exit 0

> ⚠️ 重打 `app.asar` 会让 exe 里旧的 `INTEGRITY/ELECTRONASAR` 哈希失效，所以第 4 步（apply-exe）必须在换 asar 之后、签名之前做；`apply-exe` 会剥掉 Authenticode 签名，所以必须再跑 `sign-demo.ps1`。`gen-manifest` 是最后一步写文件，签完名之后不要再动 `mosaic_demo` 里任何程序文件（否则 `verify.ps1` / 启动自检都会报被修改）。
> ⚠️ 在 DSH 低完整性沙箱里跑 `apply-exe`/`sign-demo` 会因写不了 Medium 标签/证书失败 → 用普通终端或提权 `pwsh`（`sandbox_permissions: danger-full-access`）。

## 实测（2026-12-29，隔离副本 `Temp\mosaic-integrity-test\demo`）

| 场景 | 结果 |
|---|---|
| 正常（未篡改） | 启动成功，`MainWindowTitle = MOSAIC`，存活 |
| 改 `_SIGNATURE/MANIFEST.sha256` 一个字符 | 弹窗 `Mosaic · 完整性校验失败 / 程序文件已被修改或损坏，无法启动。签名清单无效 / 请重新获取完整的 Mosaic 测试版。`，进程存活直到点确定（退出码 1） |
| 往目录里多放 `resources\extra.dll` | 弹窗 `…发现多余文件：resources/extra.dll…` |
| 移走 `LICENSE.electron.txt` | 弹窗 `…文件缺失：LICENSE.electron.txt…` |
| 翻 `app.asar` 内 `main.js` 一个内容字节（header 不变） | 约 0.5s 内退出，exit code 1（Electron asar per-file integrity） |
| 重打 `app.asar`（header 变）但不更新 exe 资源 | 约 5s 后退出 `0x80000003`（Electron embedded asar integrity） |
| 还原后 | `verify.ps1` exit 0；Node 侧 `verifyDistribution` → `{ok:true,count:74}` |

## 备注

- 改 `mosaic_demo/_SIGNATURE/签名说明.md` 不触发清单（`_SIGNATURE\` 不参与签名），可放心更新文档。
- 用户机器上若 `Mosaic.exe` 正在运行：改名/替换 exe 后旧进程仍用旧代码；换完请让用户重新打开。重打前先退出旧实例可避免 `app.asar` 被占用。
- 之前 `mosaic_demo` 的旧 `main.js` 被改回/重打时，记得用本目录这份带自检的 `main.js`。

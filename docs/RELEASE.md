# 打包、签名与发布（Mosaic）

> 目标：任何人在本机用一条命令能打出可运行的绿色版；分发版可验证、可回退。签名私钥永不入库。

## 1. 版本发布步骤

在 `main` 上：

1. `package.json` 的 `version` 与 `CHANGELOG.md` 顶部同步更新（语义化版本）。
2. `npm run check`（测试 + 密钥扫描）全绿；界面改动按 [DEVELOPMENT.md](DEVELOPMENT.md) 的「验证」实测。
3. 提交 `chore(release): vX.Y.Z`，打附注标签：`git tag -a vX.Y.Z -m "Mosaic vX.Y.Z"`。已发布标签只读，修复发新 patch。
4. 需要分发时再打包（见下）；`release/` 与 `data/` 不入库。

## 2. 开发版打包（未加固）

```powershell
cd E:\DS\WORK\mosaic
npm install            # 仅首次；devDependencies: electron 45.8.2 / electron-builder 26.18.0
npm run dist           # electron-builder，win.target = dir
```

产物：`release/win-unpacked/`（`Mosaic.exe`、`resources/app.asar`、`启动Mosaic.bat`）。

- `build.files`：`main.js`、`preload.js`、`server.js`、`server/**`、`public/**`、`package.json`；`extraFiles`：`build/启动Mosaic.bat` → 根目录。
- `asar: true`，`win.icon = build/icon.ico`，`appId = com.mosaic.app`。
- **只改了 `public/**`、`server/**` 等应用代码、没有重打 exe 时**，可只重打 `resources/app.asar`（用 `@electron/asar` 的 `createPackage`）：先把 `main.js`、`preload.js`、`server.js`、`package.json` 这 4 个文件和 `server/`、`public/` 两个目录拷进独立临时目录作为打包源目录（不要直接拿仓库根目录打包，否则会把 `node_modules/`、`.git/`、`release/` 一并塞进去），生成后全量解包比对哈希再覆盖目标 `app.asar`。开发版没有 fuses / asar 完整性校验，替换即生效。重打前先关闭正在运行的 Mosaic，不动其 `data/`。
- 开发版与用户正在用的测试分发版 `E:\DS\WORK\mosaic_demo` 分离：**不要**把开发版改动直接同步进测试版；用户要求同步时走第 3 节的签名流程。

## 3. 加固分发版（fuses + asar 完整性 + 自签名）

仅在用户明确要求更新测试版/分发版时执行。完整步骤见 [signing/签名说明.md](../signing/签名说明.md) 与 [integrity/README.md](../integrity/README.md)：

- 分发版 `Mosaic.exe` 已开启 fuses（禁用 RunAsNode / NodeOptions / NodeCliInspect；启用 `EnableEmbeddedAsarIntegrityValidation` + `OnlyLoadAppFromAsar`），PE 资源 `INTEGRITY/ELECTRONASAR` 记录 `app.asar` 头部的 SHA256；`app.asar` 内含启动自检 `integrity-check.js`，`main.js` 在 `app.whenReady()` 前校验，失败弹窗并退出。
- 改了 `public/**`、`server/**`、`server.js`、`preload.js`、`package.json` 后重打 asar **必须**同时更新 exe 的完整性资源并重签，否则新 asar 启动即失败。一键脚本：`integrity/rebuild-demo.ps1`（stage → pack → 换 asar → apply-exe → sign-demo → verify）。
- 签名与哈希必须是最后一次文件改动；之后任何程序文件变动都要重走签名步骤。
- 证书：`signing/mosaic-demo-signing.cer` 公钥可入库；`signing/mosaic-demo-signing.pfx`（含私钥）已在 `.gitignore` 中，**永不入库**；私钥密码只在交付时口头告知，不写入文件。私钥丢失/泄露即换新证书并更新分发版。
- 完整性清单：`_SIGNATURE/MANIFEST.sha256`（排除 `_SIGNATURE/` 与 `data/`）与 `MANIFEST.sha256.sig`（RSA-SHA256 PKCS#1 v1.5）。`mosaic_demo/验证完整性.bat` 通过后才可分发。

## 4. 运行环境注意

- 只监听回环地址，默认 `127.0.0.1:8730`。端口被占时 `main.js` 先 `GET /api/health` 握手：只有 `appId=mosaic`、`service=mosaic-local-api` 且版本相同的 Mosaic 才复用；其它程序或不同版本依次尝试 8731–8750，全部失败弹窗并退出。提醒轮询校验 `X-Mosaic-Instance` 与启动时一致，不一致即停止轮询。
- Chromium 沙箱策略：Windows 11 Build 26300 上沙箱会让渲染进程启动即崩溃（空白窗口），`main.js` 仅对该构建号在应用代码里追加 `--no-sandbox`；其它构建保持沙箱，若渲染进程在首次加载完成前崩溃，自动带 `--no-sandbox` 重启一次（防循环，二次失败弹窗）。`MOSAIC_FORCE_SANDBOX=1` 可强制保留沙箱以验证回退路径。随包备用 `启动Mosaic.bat` 与开发命令行仍显式传 `--no-sandbox`。
- `E:\DS\WORK` 带 Low Mandatory Level：exe 需要 Medium 标签（`启动Mosaic.bat` 已 `icacls ... /setintegritylevel Medium`，托盘图标才正常）。
- DSH 低完整性沙箱里 Electron / 无头 Edge 可能崩（`0x80000003` / `0x5`），界面验证不要在沙箱里直接起 exe；无头 Edge 用独立 `--user-data-dir` 且只结束自己 spawn 的 PID。
- 测试数据用 `MOSAIC_DATA_DIR` 指到临时目录；不要用真实 `data/` 或 `mosaic_demo/` 做实验。

## 5. 回退

- 代码：`git revert <commit>` 或检出上一 tag 重新打包；已发布 tag 不动。
- 数据：程序本身有 `.bak`、每日备份、导入前快照与回收站（见 [DATA-SAFETY.md](DATA-SAFETY.md)）；跨版本升级前先「导出全部数据」留一份手动备份。
- 分发版：保留上一版 `mosaic_demo` 目录副本与对应的签名清单，必要时整目录换回。

# Mosaic 开发说明（AGENTS.md）

> 只放"接手必读、必须遵守"的内容。细节在专题文档里，本文件不写变更日志。

## 这是什么

个人本机日程拼图桌面应用：四象限（重要×紧急）+ 目标拆解（里程碑）+ 情绪打卡 + 统计复盘。
数据只存本地 JSON（无账号、无云端）；绿色版拷贝 `release/win-unpacked/` 即用。

技术栈与硬约束：Node 零依赖 HTTP 服务（仅内置 `http/fs/path/crypto`，只监听 `127.0.0.1:8730`）；原生 HTML/CSS/JS 单页（无框架、无构建）；Electron 壳（electron 45.8.2、electron-builder 26.18.0）；JSON 原子写入。

## 先看哪里

| 主题 | 文档 |
|---|---|
| 架构、模块、扩展步骤、测试与验证 | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) |
| 数据模型、字段、API、回收站 | [docs/DATA-MODEL.md](docs/DATA-MODEL.md) |
| 备份、损坏隔离、迁移、恢复 | [docs/DATA-SAFETY.md](docs/DATA-SAFETY.md) |
| 视觉规范与文案克制准则 | [docs/ART-DIRECTION.md](docs/ART-DIRECTION.md) |
| Git 分支、提交、版本、发布 | [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) |
| 打包、签名、防篡改、分发 | [docs/RELEASE.md](docs/RELEASE.md) |
| 版本记录 | [CHANGELOG.md](CHANGELOG.md) |

## 目录速查

| 路径 | 作用 |
|---|---|
| `server.js` | 后端入口：启动 HTTP、挂路由 |
| `server/store.js` | 数据层：加载、原子保存、备份、损坏隔离、迁移 |
| `server/reminders.js` | 提醒排程与 `collectReminders()` |
| `server/stats.js` | 统计聚合 |
| `server/routes/*.js` | events / goals / moods / stats / settings / reminders / backup / search / trash |
| `public/js/app/*.js` | 前端 ES 模块（入口 `main.js`，事件绑定 `bind.js`，各视图一个模块：today / calendar / goals / mood / stats / search / trash / hall 等） |
| `public/js/shared/` | 多页面共享模块（audio、util、sprite） |
| `public/css/*.css` + `public/style.css` | 样式分区，入口只做 `@import` |
| `main.js` / `preload.js` | Electron 主进程 / 渲染层桥（`window.mosaicHost`） |
| `test/*.test.js` | `node:test` 自动化测试，全部用临时数据目录 |
| `docs/` | 专题文档、界面预览图 |
| `signing/` | 签名与防篡改工具（含私钥，永不入库） |

## 常用命令

```powershell
npm test                              # node --test "test/*.test.js"
npm run check                         # 测试 + 密钥扫描
node server.js                        # 纯后端调试 http://127.0.0.1:8730
npm run electron                      # 桌面调试（见下方沙箱坑）
npm run dist                          # 打包（见 docs/RELEASE.md）
```

## 硬约束（不可违反）

1. **零依赖**：运行时代码不引入 npm 包，前端无构建步骤；新增依赖先征得同意。
2. **数据只走数据层**：读写统一走 `server/store.js` 的 `loadJson` / `saveJson` / `persist`；不直接写数据文件；不硬编码数据路径（由 `MOSAIC_DATA_DIR` 决定）。
3. **改结构必须迁移**：`SCHEMA_VERSION + 1` → 在 `MIGRATIONS` 补幂等迁移 → 同步 `server/routes/backup.js` 的校验与导出 → 跑 `npm test`。
4. **改完必测**：`npm test` 全绿；涉及界面用浏览器实测（方法见 DEVELOPMENT 的"验证"一节）。
5. **不提交**：`release/`、`data/`、`node_modules/`、`*.pfx`、`*.key`、`*.pem`、`.env*`。`signing/mosaic-demo-signing.pfx` 永不入库。
6. **不改写已发布历史**：已打 tag 的提交只读；修复走新提交。
7. **文案克制**：遵守 [docs/ART-DIRECTION.md](docs/ART-DIRECTION.md) 1.1 节——界面自解释，不写多余解释文字。
8. **测试不碰真实数据**：只用临时 `MOSAIC_DATA_DIR`，不碰 `data/` 与 `mosaic_demo/`。
9. **Git 自动提交（用户已长期授权）**：本仓库改动完成并验证后可按 [docs/GIT-WORKFLOW.md](docs/GIT-WORKFLOW.md) 自动切分支、提交、`--no-ff` 合回 `main` 并删分支；按改动大小自动定版号（新功能 minor、修缺陷 patch、破坏性变更 major，用户指定版号时从用户）同步 `package.json`（与 `package-lock.json`）和 `CHANGELOG.md`，发版提交 `chore(release): vX.Y.Z` 并打附注 tag `vX.Y.Z`。`git push`、远端 Release 仍需用户明确要求。

## 运行环境坑（完整清单见 docs/DEVELOPMENT.md）

- DSH 低完整性沙箱里 Electron / 无头 Edge 可能崩（`0x80000003` / `0x5`）：不要从 DSH 直接启动 exe；无头 Edge 测试需提权，且只杀自己 spawn 的 PID、用独立 `--user-data-dir`。
- `E:\DS\WORK` 带 Low Mandatory Level：exe 需显式 Medium 标签（`icacls <exe> /setintegritylevel Medium`），否则托盘图标不出现。
- 端口 8730 被占时 `main.js` 先握手 `/api/health`：仅同版本 Mosaic 才复用；其它程序或不同版本依次尝试 8730–8750，全部失败弹窗退出。提醒轮询校验 `X-Mosaic-Instance`。
- Windows 11 Build 26300 上 Chromium 沙箱会让渲染进程启动即崩溃（空白窗口）：`main.js` 仅对该构建号追加 `--no-sandbox`，其它构建靠「首次加载前崩溃 → 自动带 `--no-sandbox` 重启一次」兜底。不要移除这套逻辑；`MOSAIC_FORCE_SANDBOX=1` 可验证回退路径。
- 开发版 `release/win-unpacked/` 与测试分发版 `mosaic_demo/` 分离：开发版改完 `public/`、`server/` 等代码即可重打 `resources/app.asar` 覆盖更新（先关运行中的开发版 Mosaic，不碰其 `data/`，无需签名）；仅测试分发版 `mosaic_demo/` 需用户明确要求才同步，并走 `docs/RELEASE.md` 第 3 节签名流程。
- 文档与代码冲突时，以代码与测试为准，并顺手修正文档。

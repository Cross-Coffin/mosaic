# Git 与开发规范（Mosaic）

目标：`main` 永远可运行、可回退；历史能读懂"为什么"；小步提交，不为流程加班。

## 1. 分支

| 分支 | 用途 | 生命周期 |
|---|---|---|
| `main` | 随时可运行、可打包；只接受合并与发布提交 | 长期 |
| `feat/<slug>` | 一个新功能（如 `feat/recurrence`） | 合并后删除 |
| `fix/<slug>` | 一个缺陷（如 `fix/stats-period`） | 合并后删除 |
| `docs/<slug>` `chore/<slug>` `refactor/<slug>` | 文档 / 工程杂务 / 不改行为的重构 | 合并后删除 |

- 一个分支只做一件事；分支从最新 `main` 切出，存活尽量不超过几天，避免长分支漂移。
- 合并回 `main` 用 `git merge --no-ff <branch>`，保留"这是一次功能合并"的边界，方便整体回退。
- 不 force-push `main`；不改写已打 tag 的历史。合并前 `git rebase main`（仅未共享的个人分支）或合并 `main` 进来解决冲突。

## 2. 提交信息（Conventional Commits，精简版）

```
<type>(<scope>): <做了什么，≤50 字，祈使句，中文可以>

<body：为什么这么做、取舍是什么；可省略>
```

`type`：`feat` 新功能 · `fix` 修缺陷 · `refactor` 不改行为的重构 · `docs` 文档 · `test` 测试 · `chore` 杂务/依赖/配置 · `build` 打包 · `perf` 性能 · `revert` 回退。
`scope` 取模块名：`store` `events` `reminders` `stats` `recurrence` `ui` `settings` `docs` `release` 等。

- 一个提交只做一件逻辑上的事：功能与它的测试一起提交；文档可以与代码同提交。
- 标题说清"做了什么"；正文说"为什么"和"有什么影响"（如迁移、破坏性变更、已知限制）。
- 破坏性变更在 type 后加 `!`（如 `feat(store)!: schema v3`），并在正文写明迁移方式。
- 不提交 `release/`、`data/`、`node_modules/`、`.env*`、私钥（见 `.gitignore`）。

## 3. 提交前检查

```powershell
npm run check     # 等价于 npm test + node scripts/check-secrets.mjs
git status        # 只应出现本次要提交的文件
git diff --staged # 通读一遍
```

- `npm test` 全绿；界面改动按 [DEVELOPMENT.md](DEVELOPMENT.md) 的"验证"一节实测。
- 涉及数据结构：`SCHEMA_VERSION` 已 +1、`MIGRATIONS` 已补、`server/routes/backup.js` 已同步、测试覆盖迁移与导入导出。
- 涉及界面：`docs/ART-DIRECTION.md` 相应章节与 `docs/previews/` 已更新（或说明不更新的原因）。
- 密钥扫描零命中；`git check-ignore` 确认敏感文件被忽略。

## 4. 版本与标签

- 语义化版本 `MAJOR.MINOR.PATCH`：新功能 → minor，修缺陷 → patch，数据格式/API 不兼容 → major。
- 版本号只出现在 `package.json`；`CHANGELOG.md` 顶部同步加一节（Added / Changed / Fixed / Removed / Security）。
- 发布时在 `main` 上：更新 `CHANGELOG.md` 与 `package.json` → 提交 `chore(release): vX.Y.Z` → 打附注标签 `git tag -a vX.Y.Z -m "Mosaic vX.Y.Z"` → 需要时重打 `app.asar`（见 [RELEASE.md](RELEASE.md)）。
- 已发布标签不可移动；发现缺陷就发新 patch 版本。

## 5. 远端

- 只用私有仓库；推之前跑 `npm run scan:secrets`。
- 推送 `main` 与标签；功能分支推不推随意，合并后删除。
- 远端只作备份与异地协作，不改变本地"数据只存本机"的承诺。

## 6. 回退

- 功能整体有问题：`git revert -m 1 <merge-commit>`，再补修复分支；不要 `reset --hard` 已共享历史。
- 数据问题：走 [DATA-SAFETY.md](DATA-SAFETY.md) 的备份/快照恢复流程，而不是改代码"绕过"损坏文件。

## 7. 工具配置

- `.gitignore`：忽略构建产物、运行时数据、依赖、日志、临时文件、环境文件、私钥与签名证书。
- `.gitattributes`：`* text=auto`；`*.bat`/`*.cmd` 强制 CRLF（bat 必须 CRLF）；`*.ps1` 标 `-text` 保留 BOM（PowerShell 5.1 需要 UTF-8 BOM）；图片、字体、asar、pfx 等标 `binary`。
- 提交者身份使用本机 `git config user.name/user.email`，不在仓库里写死。

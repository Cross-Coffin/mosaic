# Mosaic 数据安全说明（v1.2.0）

Mosaic 的数据都在本机 `data/`（打包后是 exe 旁的 `data/`）。本文说明 v1.1.0 起数据层怎么防止「写坏 / 写丢 / 被空数据覆盖」，以及出问题时怎么恢复；v1.2.0 起新增回收站（`trash.json`）。

## 目录里有什么

| 路径 | 说明 |
|---|---|
| `events.json` / `goals.json` / `moods.json` / `settings.json` / `trash.json` | 正式数据（`trash.json` 为 v1.2.0 新增的回收站，同样享有 `.bak`、日备份、损坏隔离与原子写入） |
| `<name>.json.bak` | 上一版（每次成功写入前自动保留） |
| `backups/<name>.<YYYY-MM-DD>.json` | 每日备份：每天**第一次**写入前复制一份，保留最近 **14** 天 |
| `backups/pre-import-<时间戳>.json` | 每次「导入恢复」前对当前全部数据的完整快照，保留最近 10 份 |
| `<name>.json.corrupt-<时间戳>` | 解析失败或结构不符（数组期望却读到对象 / null，或反之）时被隔离保留的坏文件（永不删除，供人工抢救） |
| `<name>.json.locked` | 隔离后的持久锁定标记：有这个标记就拒绝写这个资源 |
| `meta.json` | 数据格式版本 `schemaVersion`（当前 2）与更新时间 |

## 写入流程

1. 序列化数据 → 写 `<name>.json.tmp` → `fsync`。
2. 把现有正式文件复制为 `.bak`；若今天还没有日备份，再复制一份到 `backups/` 并按天清理（只留最近 14 份）。
3. `rename` 临时文件覆盖正式文件（Windows 下 Node 的 rename 可直接覆盖）。覆盖失败只清理 `.tmp` 并报错，**不再先删正式文件**。
4. 备份失败只记日志、不阻塞写入（备份是兜底，不是前置条件）。

## 解析失败 / 损坏

- 启动加载时 `JSON.parse` 失败：坏文件改名为 `<name>.json.corrupt-<时间戳>`（保留原内容），写入 `<name>.json.locked`。
- JSON 语法合法但结构不符（`events/goals/moods/trash` 期望数组却读到对象或 `null`；`settings` 期望对象却读到数组）：同样隔离并锁定，不会把错误结构当空库返回后覆盖。
- 该资源在**本进程**被标为锁定：`persist()` 抛 `DATA_QUARANTINED`，接口返回 500 带原因，**不会把空数据写回去覆盖**。
- 其它资源不受影响，仍可正常读写。
- **重启后**看到 `.locked` 标记仍然保持锁定（不会因为正式文件不存在就当成空库）。
- 解除方式只有两种：
  1. 在设置浮层「导入恢复」导入一份合法备份（导入接口在校验通过后会清掉锁定标记并整库写入）；
  2. 关闭 Mosaic，人工处理：从 `backups/` 或 `.corrupt-*` 里找回数据，放回 `<name>.json` 并删除 `<name>.json.locked`。

## 导出与导入恢复

入口：左下角「设置」→「数据」区。

- **导出全部数据**：调用 `GET /api/backup`，浏览器下载 `mosaic-backup-<YYYYMMDD-HHmm>.json`。内容为 `{ format: 'mosaic-backup', app, schemaVersion, exportedAt, warnings, data: { events, goals, moods, settings, trash } }`。若当前有被隔离的资源，`warnings` 会带上原因。
- **导入恢复**：选择备份文件 → 界面显示「日程 N · 目标 N · 情绪 N」摘要与「取消 / 确认恢复」→ 确认后调用 `POST /api/backup`：
  - 校验 `format`、`schemaVersion`（高于当前程序支持版本直接 400 拒绝）、四类数据存在、每条记录的基本字段（事件 id/title/start/end；目标 id/title/milestones；情绪 id/date/mood；回收站条目为合法对象）。
  - 校验通过 → 先把当前全部数据存一份 `backups/pre-import-*.json` 快照 → 清锁定标记 → 整库替换 → 五个文件落盘 → 写 `meta.json` → 前端 `refresh()` 重读并关闭设置浮层。旧备份没有 `trash` 时补 `[]`（不会清掉现有数据之外的东西——整库替换语义不变）。
  - 任何一步失败：内存与文件尽力回滚到导入前，错误信息里给出快照文件名。
- 导入是**整库替换**（不是合并）：备份里没有的数据会被清掉，这正是「恢复到某天」的语义。

## schemaVersion 与迁移

- `data/meta.json` 不存在视为 v0（首个带版本号的版本之前的数据）；启动时自动迁移到当前 `SCHEMA_VERSION` 并写回 `meta.json`。
- 迁移表在 `server/store.js` 的 `MIGRATIONS`：按「目标版本」登记、必须幂等；新增版本时在 `SCHEMA_VERSION` 上加 1 并补一个 `MIGRATIONS[n]`。
- v1 迁移内容：事件补 `completed`（默认 false）、`deferredDates`（默认 []）、`reminderTracks`（默认 null）；目标补 `milestones`（默认 []）、`done`/`archived`（默认 false）；设置补 `DEFAULT_SETTINGS` 缺省字段并保证 `hallFeatured` 是数组。
- v1 的补缺省是幂等的，导入时对任何版本的备份都会先补一遍缺失字段（不覆盖已有值），因此字段不全的旧备份也能安全导入。
- v2 迁移：补 `trash: []`；把 `settings.ui` 用 `DEFAULT_UI`（`alarmVolume` / `achievementVolume` / `sidebarWidth` / `lastEventType` 均为 `null`）补齐，旧的 `localStorage` 偏好由前端在首屏读到服务端 `null` 时继续沿用。
- 迁移落盘前同样会生成 `.bak` 与当日 `backups/` 备份，原始旧文件不会被直接丢掉。

## 回收站（v1.2.0）

- 删除日程 / 目标 / 情绪不再直接丢弃：记录完整深拷贝进 `trash.json`（含 `type`、`label`、`deletedAt`、`expiresAt`），接口返回 `trashId`。
- 保留 **30 天**（`TRASH_RETENTION_DAYS`）；读取 `GET /api/trash` 时惰性清理过期条目并落盘（没有定时器，不读就不会清理）。
- 恢复时若原集合已存在同 `id` 返回 409，不会覆盖新记录；彻底删除与清空不可恢复。
- 回收站随导出/导入一起走，因此导入一份旧备份会同时替换掉当前回收站（整库替换语义）。
- 说明：回收站只保护应用内的删除操作；磁盘文件损坏仍由 `.bak`、日备份与损坏隔离负责。

## 自动化测试

```powershell
cd E:\DS\WORK\mosaic
& D:\nodejs\node.exe --test
```

测试全部在系统临时目录建独立数据目录，不读写项目 `data/`，也不会碰 `mosaic_demo/`。覆盖：首次启动建库、`.bak` 与日备份、损坏隔离与持久锁定、迁移与 `.bak` 保留、备份路由（含隔离恢复通道）、API 导出/导入（校验失败不改数据、导入前快照、旧版本备份导入）、日期工具、提醒排程纯函数。

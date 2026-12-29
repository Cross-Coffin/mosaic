# Changelog

本项目的显著变更记录在此。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

## [1.2.1] - 2026-12-29

### 修复

- 侧栏左下角工具区统一为单列三行（搜索 / 回收站 / 设置），共用同一套 32px 砖图标 + 14px 中文 + 9px 英文小标的轻量样式，去掉搜索 / 回收站并排挤压的覆写样式。
- 新增 `ico-search-brick`、`ico-trash-brick` 两枚低饱和圆角砖图标替换原来的线性放大镜与高饱和像素垃圾桶；`ico-trash-pixel` 保留给删除确认、目标卡与回收站视图使用。

## [1.2.0] - 2026-12-29

功能增强与数据格式 v2。旧数据启动时自动迁移；备份格式向后兼容（旧备份可导入，新备份含回收站）。

### 新增

- 回收站：删除日程 / 目标 / 情绪改为软删除，保留 30 天；`GET /api/trash`、`POST /api/trash/:id/restore`、`DELETE /api/trash/:id`、`DELETE /api/trash`；到期条目在读取时惰性清理。侧栏新增「回收站」入口，可恢复或彻底删除。
- 全局搜索：`GET /api/search?q=&limit=` 跨日程（标题 / 描述 / 地点）、目标（标题 / 描述 / 里程碑）、情绪（随笔 / 补充 / 表情）搜索；侧栏新增「搜索」入口，结果按类型分组，点击直达对应视图 / 编辑浮层，支持 Esc 关闭与焦点圈定。
- 统计增强：新增时间范围切换（7 / 30 / 90 天 / 全部，`GET /api/stats?days=`）；新增计划时长 / 已完成时长与时长完成率卡片、四象限分布条、完成趋势迷你柱状图、「情绪 × 完成率」轻量关联（注明只是对照，不是心理测量）。
- 提醒新增 `missed` 状态：到点超过宽限期（默认 10 分钟）仍未触发即标记并静音，不再补响；界面显示「已错过提醒」。
- `settings.ui`：闹钟 / 成就音量、侧栏宽度、上次事件类型从 localStorage 迁入数据层（字段级合并 + 清洗），localStorage 仅作首屏缓存；`schemaVersion` 升至 **2**（`MIGRATIONS[2]` 补 `trash: []` 与 `settings.ui`）。
- 文档：`docs/DEVELOPMENT.md`、`docs/DATA-MODEL.md`、`docs/RELEASE.md`；`docs/DATA-SAFETY.md` 补充 v2 说明。
- 测试：新增 `test/features.test.js`（回收站、搜索、统计范围、设置清洗、提醒 missed）。

### 变更

- `data/` 新增 `trash.json`；备份包 `data` 增加 `trash`，导入旧备份（无 `trash`）时补空数组。
- 删除接口（日程 / 目标 / 情绪）返回 `{ ok: true, trashId }`，不再直接丢弃记录。
- 提醒 `collectReminders()` 结果新增 `config.missGraceMinutes`（默认 10）；`GET /api/reminders` 同时返回 `missed` 状态。

## [1.1.0] - 2026-12-29

数据安全与版本管理基线。数据格式与 API 向后兼容，旧数据启动时自动迁移。

### 新增

- 数据备份：设置浮层新增「数据」区 —— 「导出全部数据」下载单个 JSON 备份包（`format: mosaic-backup`，含 `schemaVersion`、`exportedAt` 与日程/目标/情绪/设置）；「导入恢复」选文件 → 摘要确认 → 整库替换并刷新界面。
- `GET /api/backup`（导出）与 `POST /api/backup`（导入，校验格式与记录完整性、拒绝更高版本、导入前自动快照）。
- 每次写盘前保留上一版 `.bak`；每天首次写入前另存 `data/backups/<name>.<YYYY-MM-DD>.json`，保留最近 14 天。
- 数据文件解析失败时改名为 `<name>.json.corrupt-<时间戳>` 保留并写 `<name>.json.locked` 标记；本进程与重启后都拒绝写该资源，直到导入恢复或人工处理。
- `data/meta.json` 记录 `schemaVersion`，启动时按迁移表逐级迁移（当前 v1：补齐旧数据缺失的缺省字段）。
- 自动化测试（`npm test`，Node 内置 `node:test`，零依赖）：数据层 / 备份路由 / API / 日期 / 提醒排程，全部使用临时数据目录。
- 文档：`docs/DATA-SAFETY.md`（数据安全说明与恢复步骤）。

### 变更

- `saveJson` 写临时文件后 `fsync` 再 `rename` 覆盖；不再在覆盖失败时先删除正式文件。
- 设置浮层的 Tab 焦点环改为按当前可见控件动态计算（导入确认条出现时也能正常循环）。
- 预览图 `docs/previews/settings.png` 刷新为含「数据」区的新版（685×705）。

## [1.0.0] - 2026-12-29

第一版基线。此前没有版本管理，以下为基线快照的概要。

### 包含

- 五个视图：今日（四象限 + 时间线）、日历（月视图 + 跨天泳道）、目标（里程碑 + 达成仪式）、情绪（打卡 + 30 天趋势）、统计（分布 + 陈列馆）。
- 事件增删改查、时间冲突检测（前端即时提示 + 后端保存校验）。
- 像素闹钟提醒：单日单轨、跨天双轨（开始前 / 截止前），提前量 0–72 小时，稍后提醒、排队、托盘常驻与右上角置顶悬浮窗。
- 目标里程碑、目标达成、成就奖杯、陈列馆收录与自选展示。
- 声音设置（闹钟 / 成就独立音量）。
- Electron 桌面壳 + 零依赖 Node 本地服务（127.0.0.1:8730）+ JSON 文件存储。
- 测试分发版的个人自签名、Electron fuses、asar 完整性校验与启动自检。

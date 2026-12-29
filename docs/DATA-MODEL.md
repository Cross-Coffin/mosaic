# Mosaic 数据模型与 API（schemaVersion 2）

> 所有数据在本机 `data/`（打包后是 exe 旁 `data/`）。当前格式版本 **2**（v1.2.0 起），版本号在 `data/meta.json`。迁移与备份细节见 [DATA-SAFETY.md](DATA-SAFETY.md)。

## 文件

| 文件 | 内容 | 缺省 |
|---|---|---|
| `events.json` | 日程数组 | `[]` |
| `goals.json` | 目标数组 | `[]` |
| `moods.json` | 情绪记录数组 | `[]` |
| `settings.json` | 设置对象 | `DEFAULT_SETTINGS` |
| `trash.json` | 回收站条目数组（v2 新增） | `[]` |
| `meta.json` | `{ schemaVersion, updatedAt }` | 启动时写入 |

## settings

| 字段 | 类型 | 缺省 | 说明 |
|---|---|---|---|
| `userName` | string | `'我'` | 称呼 |
| `weekStart` | 0/1 | `1` | 0=周日，1=周一 |
| `workStart` / `workEnd` | `'HH:mm'` | `'09:00'` / `'18:00'` | 工作时间 |
| `hallFeatured` | string[] | `[]` | 统计页陈列馆自选展示的目标 id（最多 4，只允许已归档目标）；空数组=自动取最近 4 座 |
| `ui` | object | `DEFAULT_UI` | 界面偏好（v2 新增），见下 |

### settings.ui（v2 新增）

| 字段 | 取值 | 缺省 | 说明 |
|---|---|---|---|
| `alarmVolume` | 0–100 整数 或 `null` | `null` | 闹钟提醒音量（%）。`null` = 还没保存过，回退到旧版 localStorage / 默认 100 |
| `achievementVolume` | 0–100 整数 或 `null` | `null` | 成就音效音量 |
| `sidebarWidth` | 数字（前端夹取 216–360）或 `null` | `null` | 侧栏宽度 px |
| `lastEventType` | string 或 `null` | `null` | 上次新建事件的类型 |

- `PUT /api/settings` 对 `ui` 做**字段级合并 + 合法性清洗**（`sanitizeUi`）：只接受上述字段；音量超 0–100、宽度非数字、未知字段都被丢弃并保留原值；不传 `ui` 时原值保留。
- 前端 `saveUiPref(patch)`（`core.js`）把 patch 合并进 `state.settings.ui` 后 `PUT /settings {ui}`；成功后用返回值回填。localStorage（`mosaic.alarmVolume` / `mosaic.achievementVolume` / `mosaic.sidebarWidth` / `mosaic.lastEventType`）仍作首屏与闹钟悬浮窗的缓存，但以数据层为准：`applyPersistedUi()` / `applySavedSidebarWidth()` 在每次 `refresh()` 与启动时把服务端值同步回缓存。

## 日程 event

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 唯一 id |
| `title` | string | 标题（必填，非空） |
| `description` / `location` | string | 可选 |
| `start` / `end` | `'YYYY-MM-DDTHH:mm'` 本地时间 | 起止（必填字符串） |
| `allDay` | boolean | 全天 |
| `type` | string | 类型（work / study / life / health / other 等，见 `shared/util.js` TYPE_LABEL） |
| `important` / `urgent` | boolean | 四象限 |
| `completed` | boolean | 完成 |
| `deferredDates` | string[] | 在哪些日期（`YYYY-MM-DD`）被「今天不做」隐藏，仅当天生效 |
| `reminderEnabled` | boolean | 单日/单轨提醒开关 |
| `reminderMinutes` | number | 提前量 0–4320 分钟 |
| `reminderStatus` | `'off' \| 'scheduled' \| 'ringing' \| 'expired' \| 'stopped' \| 'missed'` | `missed` 为 v1.2 新增：到点超过宽限期（默认 10 分钟）仍未触发则标记并静音，不再补响 |
| `reminderNextAt` | number(ms) \| null | 下次触发时刻 |
| `reminderLastFiredAt` / `reminderCount` / `reminderSnoozeMin` | number | 上次触发 / 次数 / 贪睡偏好 |
| `reminderTracks` | `{start:{enabled,minutes,status,nextAt,lastFiredAt,count}, due:{...}} \| null` | 跨天事件双轨（开始前 / 截止前），单日为 `null` |

## 目标 goal

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `title` / `description` | string | 标题必填 |
| `deadline` | `'YYYY-MM-DD'` 可选 | 截止日期 |
| `milestones` | `[{ id, title, done, doneAt? }]` | 里程碑 |
| `done` | boolean | 目标是否达成（100%） |
| `achievedAt` | ISO 字符串 可选 | 达成时间 |
| `archived` | boolean | 已收录进陈列馆 |
| `archivedAt` | ISO 字符串 可选 | 收录时间 |

## 情绪 mood

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | |
| `mood` | string | 基础 6 种或 `EXTRA_MOODS` 里的扩展值，或 `other`+`extra` |
| `extra` | string 可选 | 「其他」的补充表情/文字 |
| `note` | string | 随笔 |
| `date` | `'YYYY-MM-DD'` | 日期 |
| `time` | `'HH:mm'` | 时间 |
| `createdAt` | ISO 字符串 | 同日多条时用于稳定排序 |

## 回收站 trash（v2 新增）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 回收站条目 id（与 `data.id` 不同） |
| `type` | `'event' \| 'goal' \| 'mood'` | 原数据类型 |
| `label` | string | 删除时的标题/摘要（目标与日程取 `title`，情绪取 `note`/`mood`） |
| `deletedAt` | ISO 字符串 | 删除时间 |
| `expiresAt` | ISO 字符串 | 过期时间 = 删除 + **30 天**（`TRASH_RETENTION_DAYS`） |
| `data` | object | 被删记录的完整深拷贝（恢复时原样放回原集合头部） |

- 删除日程/目标/情绪 → 从原集合移除并 `persist(原集合)` + `persist('trash')`，接口返回 `{ ok: true, trashId }`。
- 恢复：`POST /api/trash/:id/restore` → 原集合已有同 `id` 返回 409；否则放回原集合、从回收站移除并分别落盘。`goal` 恢复时若已不在 `hallFeatured` 无需处理；归档状态保留在 `data` 里。
- 彻底删除：`DELETE /api/trash/:id`；清空：`DELETE /api/trash` → `{ ok: true, cleared: n }`。
- 过期：`GET /api/trash` 时 `purgeExpiredTrash()` 过滤 `expiresAt <= now` 并落盘（惰性清理，无定时器）。
- 备份包 `data.trash` 参与导出/导入；旧备份没有 `trash` 时补 `[]`。

## 迁移

- `SCHEMA_VERSION = 2`。`MIGRATIONS[1]`：补 `completed` / `deferredDates` / `reminderTracks` / `milestones` / `done` / `archived` / `settings.hallFeatured`。`MIGRATIONS[2]`：补 `trash: []` 与 `settings.ui`（用 `DEFAULT_UI` 补齐）。
- 启动时 `runStartupMigrations()` 读 `meta.json`，`current < SCHEMA_VERSION` 时逐级执行并写盘；`meta` 版本高于程序版本时跳过迁移并告警（不破坏数据）。
- 导入备份时同样走 `migrateData`，任何声明的版本都先补齐 v1 字段再执行 v2 迁移。
- 改结构必须：`SCHEMA_VERSION + 1` → 写幂等 `MIGRATIONS[n]` → 同步 `backup.js` 的校验与 `snapshotBeforeImport` → 加测试。

## API 一览

所有接口在 `/api` 下，JSON 进出。错误返回 `{ error: '中文说明' }`，状态码 400/404/409/500。

| 方法与路径 | 说明 |
|---|---|
| `GET /events` | 全部日程 |
| `POST /events` | 新建；返回 `{ event, conflicts }`（201）；与已有日程重叠时 409 冲突 |
| `PUT /events/:id` | 编辑 |
| `PATCH /events/:id/complete` | `{ completed }` |
| `PATCH /events/:id/defer` / `undefer` | `{ date }` 当天隐藏/恢复 |
| `POST /events/:id/reminder` | `{ action: 'snooze' \| 'stop', track?, minutes? }` |
| `DELETE /events/:id` | 软删除 → 回收站，返回 `{ ok, trashId }` |
| `GET /goals` / `POST /goals` / `PUT /goals/:id` / `DELETE /goals/:id` | 目标 CRUD（POST 返回目标对象，201；DELETE 软删） |
| `POST /goals/:id/achieve` / `archive` / `restore` | 达成 / 收录陈列馆 / 移回目标区 |
| `POST /goals/:id/milestones` / `PUT .../milestones/:mid` / `DELETE ...` | 里程碑 |
| `GET /moods` / `POST /moods` / `PUT /moods/:id` / `DELETE /moods/:id` | 情绪 CRUD（DELETE 软删） |
| `GET /stats?days=30` | 统计；`days=0` 全部时段 |
| `GET /settings` / `PUT /settings` | 设置；`ui` 字段级合并清洗 |
| `GET /reminders` | `collectReminders()` 结果 |
| `GET /backup` | 导出备份包 `{ format, schemaVersion, exportedAt, warnings, data }` |
| `POST /backup` | 导入恢复；校验→快照→替换→失败回滚；返回 `{ ok, imported, schemaVersion, preImportBackup }` |
| `GET /search?q=&limit=20` | 跨日程（标题/描述/地点）、目标（标题/描述/里程碑）、情绪（note/extra/mood）；大小写不敏感；`limit` 最大 50；空 q 返回空结果 |
| `GET /trash` | `{ items, retentionDays }`（顺带清理过期） |
| `POST /trash/:id/restore` | 恢复 |
| `DELETE /trash/:id` / `DELETE /trash` | 彻底删除 / 清空 |

## 统计返回结构（`computeStats(days)`）

- 时间范围：`from = dateStrDaysAgo(span)`（含今天共 span 天），`to = today`；`days<=0` 时 `from=null`，统计全部历史。
- `total / completed / pending / completionRate`
- `byType`（各类型数量）、`byQuadrant`（q1–q4）
- `typeDuration`（各类型计划分钟）、`typeCompletedDuration`（各类型已完成分钟）、`plannedMinutes`、`completedMinutes`、`durationCompletionRate`
- `daily`：最近 `span` 天（全部时段时 30 天）的 `[{ date, total, completed, rate }]`，最后一项是今天
- `moodTrend`：`[{ date, mood }]`（每天取最后一次）
- `moodCounts`：各情绪出现天数
- `moodCompletion`：`[{ mood, days, events, completionRate, score }]` —— 按当天最后一次情绪分组，只统计当天有日程的日子；`score` 是 1–5 的轻量对照分（不代表心理测量）

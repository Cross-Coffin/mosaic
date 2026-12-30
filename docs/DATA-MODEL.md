# Mosaic 数据模型与 API（schemaVersion 6）

> 所有数据在本机 `data/`（打包后是 exe 旁 `data/`）。当前格式版本 **6**（v2.0.0 起；v2 自 v1.2.0 起），版本号在 `data/meta.json`。迁移与备份细节见 [DATA-SAFETY.md](DATA-SAFETY.md)。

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
| `userName` | string | `'我'` | 旧字段：设置界面已不读取，仅为兼容旧备份/旧前端保留（`PUT /settings` 仍接受） |
| `weekStart` | 0/1 | `1` | 0=周日，1=周一 |
| `workStart` / `workEnd` | `'HH:mm'` | `'09:00'` / `'18:00'` | 旧字段：界面未使用，仅为兼容保留 |
| `hallFeatured` | string[] | `[]` | 统计页陈列馆自选展示的目标 id（最多 4，只允许已归档目标）；空数组=自动取最近 4 座 |
| `ui` | object | `DEFAULT_UI` | 界面偏好（v2 新增），见下 |

### settings.ui（v2 新增）

| 字段 | 取值 | 缺省 | 说明 |
|---|---|---|---|
| `alarmVolume` | 0–100 整数 或 `null` | `null` | 闹钟提醒音量（%）。`null` = 还没保存过，回退到旧版 localStorage / 默认 100 |
| `achievementVolume` | 0–100 整数 或 `null` | `null` | 成就音效音量 |
| `sidebarWidth` | 数字（服务端接受 180–600，前端夹取 216–360）或 `null` | `null` | 侧栏宽度 px |
| `lastEventType` | string 或 `null` | `null` | 上次新建事件的类型 |
| `mosaicMode` | `'art' \| 'aligned'` | `'art'` | MOSAIC 砖墙视图：`art`=纯色艺术墙（默认），`aligned`=日期对齐墙（每天/每周固定格子） |
| `mosaicPoster` | `'classic' \| 'annual'` | `'classic'` | MOSAIC 导出海报模板：`classic`=经典海报，`annual`=年度海报 |

- `PUT /api/settings` 对 `ui` 做**字段级合并 + 合法性清洗**（`sanitizeUi`）：只接受上述字段；音量超 0–100、宽度非数字、视图/海报取值非法、未知字段都被丢弃并保留原值；不传 `ui` 时原值保留。
- 前端 `saveUiPref(patch)`（`core.js`）把 patch 合并进 `state.settings.ui` 后 `PUT /settings {ui}`；成功后用返回值回填。localStorage（`mosaic.alarmVolume` / `mosaic.achievementVolume` / `mosaic.sidebarWidth` / `mosaic.lastEventType`）仍作首屏与闹钟悬浮窗的缓存，但以数据层为准：`applyPersistedUi()` / `applySavedSidebarWidth()` 在每次 `refresh()` 与启动时把服务端值同步回缓存。音量滑块拖动期间 `syncSettingsUI()` 以 localStorage 的实时值为准（否则会被数据层旧值弹回），松手 `change` 才经 `saveUiPref()` 提交到数据层。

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
| `completedAt` | ISO 字符串，可选 | 完成时间（v3 新增）。`PATCH /events/:id/complete` 每次传 `completed:true` 写入当前时间，传 `false` 删除该字段；旧数据按 `updatedAt \|\| createdAt` 近似 |
| `deferredDates` | string[] | 在哪些日期（`YYYY-MM-DD`）被「今天不做」隐藏，仅当天生效；当日提醒同步暂停（保留轨道状态与 `nextAt`），取消延期且未过宽限期可恢复 |
| `repeat` | `{ freq, weekdays?, until? } \| null` | **重复规则（v5 新增）**。`freq`：`'daily' \| 'weekly' \| 'monthly'`；`weekdays` 仅 `weekly` 使用，0=周日…6=周六、升序去重；`until` 为 `'YYYY-MM-DD'`，省略/空串表示一直重复。只允许单日事件（`start`/`end` 同一天）。非重复事件为 `null` |
| `skippedOccurrences` | string[] | **（v5）** 被跳过的「这一次」的原始日期（`YYYY-MM-DD`，升序） |
| `occurrenceMoves` | `{ [originDate]: 'YYYY-MM-DD' }` | **（v5）** 顺延映射：原日期 → 顺延后的日期；每次顺延 +1 天，可撤销（删除键） |
| `completedOccurrences` | string[] | **（v5）** 已完成的「这一次」的原始日期 |
| `completedAtOccurrences` | `{ [originDate]: ISO }` | **（v5）** 各次完成时间 |
| `occurrenceReminders` | `{ [originDate]: { enabled, minutes, status, nextAt, lastFiredAt, count, snoozeMin? } }` | **（v5）** 各次独立的提醒状态（字段同单日提醒）；某一次完成后状态置 `stopped`，取消完成时删除该次覆盖让其重新排程 |
| `reminderEnabled` | boolean | 单日/单轨提醒开关 |
| `reminderMinutes` | number | 提前量 0–4320 分钟 |
| `reminderStatus` | `'off' \| 'scheduled' \| 'ringing' \| 'expired' \| 'stopped' \| 'missed'` | `missed` 为 v1.2 新增：到点超过宽限期（默认 10 分钟）仍未触发则标记并静音，不再补响 |
| `reminderNextAt` | number(ms) \| null | 下次触发时刻 |
| `reminderLastFiredAt` / `reminderCount` / `reminderSnoozeMin` | number | 上次触发 / 次数 / 贪睡偏好 |
| `reminderTracks` | `{start:{enabled,minutes,status,nextAt,lastFiredAt,count}, due:{...}} \| null` | 跨天事件双轨（开始前 / 截止前），单日为 `null` |
| `achievementKind` | `'milestone' \| 'goal'`，可选 | 仅成就记录（v3 新增，只读派生数据），见下节 |
| `achievementRef` | string，可选 | 成就记录的来源键：里程碑 `ms:<goalId>:<milestoneId>` 或目标 `goal:<goalId>`（v4 新增，替代 v3 的 `achievementRefId`） |

## 重复日程 repeat（v5 新增）

- **主记录**：`events.json` 里只存一条带 `repeat` 的主记录，`start` / `end` 是系列的锚点（首日 + 起止时间）。不复制事件、不建新文件。
- **展开（纯函数 `server/recurrence.js`）**：`expandEvents(events, from, to)` 把重复主记录按规则展开成「这一次」的虚拟事件：`id = 主记录id~原始日期`、`seriesId = 主记录id`、`occurrenceDate = 原始日期`、`start` / `end` 落在 `原始日期`（或 `occurrenceMoves[原始日期]`）的同一时段，并带 `seriesStart` / `seriesEnd`；`completed` / `completedAt` 取自 `completedOccurrences` / `completedAtOccurrences`；`skippedOccurrences` 里的原始日期不出现；提醒字段取自 `occurrenceReminders[原始日期]`（无则继承主记录的单日提醒配置）。`resolveEvent(events, id)` 同时接受主记录 id 与单次 id。`patternDates(repeat, startDay, maxDay)` 生成日期：每天逐日；每周几取 `weekdays`；每月同日遇当月没有这一天跳过；都受 `until` 与 `maxDay` 限制。
- **查询**：`GET /events` 返回 `expandEvents(store.events, from, to)`；带 `from` / `to`（`YYYY-MM-DD`，按天闭区间相交）只展开区间内的每一次，不带 `to` 时最多展开到今天 +90 天；`GET /events?scope=series` 只返回带 `repeat` 的主记录数组（供前端编辑 / 撤销单次调整）。
- **写操作**：`PUT` / `DELETE /events/:id` 必须用主记录 id（编辑 / 删除整条系列；`PUT` 传 `repeat:null` 则回到单次事件并清掉单次状态字段）；`PATCH .../complete`、`POST .../skip`、`POST .../defer` 对重复日程**必须**用单次 id（`主记录id~原始日期`），传主记录 id 返回 400。`skip`：`{ skipped: true }` 跳过（同时清掉该次的顺延与提醒覆盖），`{ skipped: false }` 恢复。`defer`：`{ deferred: true }` 在 `occurrenceMoves` 里把该次顺延 +1 天（只影响这一次），`{ deferred: false }` 撤销。`complete`：`{ completed: true }` 把该次加入 `completedOccurrences` 并写 `completedAtOccurrences[origin]`、停止该次待响提醒；`{ completed: false }` 移除并删除提醒覆盖（重新排程）。
- **参与范围**：冲突检测 `findConflicts` 按展开后的每一次比较（编辑系列时排除自己的各次）；统计 `computeStats` 按展开后的每一次计数（跳过的不算）；搜索 `GET /search` 按展开后的每一次匹配；提醒 `collectReminders` 按今天（及昨天顺延到今天）展开的每一次排程，`upcoming` 里是单次 id；MOSAIC 时间砖带用 `completedOccurrences` / `completedAtOccurrences` 为每次完成各收一块砖。今日 / 四象限显示今天（含顺延到今天）的每一次，并在「今日调整」栏列出今天被跳过 / 被顺延的次供恢复或撤销。
- **限制**：重复只支持单日事件（`isMultiDaySpan(start, end)` 为真时 `normalizeRepeat` 返回错误）；暂不支持每 N 天 / 每 N 周、月末对齐、仅改某一次内容（例外日期）。

## 成就记录 achievement（v3 新增，v4 调整）

里程碑达成与目标达成不新建集合、不新建文件，而是由 [`server/achievements.js`](../server/achievements.js) 对账生成、存在 `events` 数组里的**只读事件**。

| 字段 | 值 |
|---|---|
| `id` | 生成时 `crypto.randomUUID()`，之后固定不变 |
| `title` | `完成里程碑 · <里程碑标题>` / `达成目标 · <目标标题>`（来源改名后对账同步） |
| `start` / `end` | 本地 `'YYYY-MM-DDTHH:mm'` 时段：`[t−1h, t)`，`t` 为 `completedAt`；跨午夜时 `start` 落在前一天 |
| `allDay` / `completed` | `false` / `true` |
| `type` | `'other'`（金色由成就字段决定，不靠 type） |
| `important` / `urgent` | `false` / `false` |
| `location` / `description` | 空字符串 |
| `deferredDates` | `[]` |
| `achievementKind` | `'milestone'`（里程碑）或 `'goal'`（目标） |
| `achievementRef` | `'ms:<goalId>:<milestoneId>'`（里程碑）或 `'goal:<goalId>'`（目标） |
| `completedAt` | 来源的 `doneAt` / `achievedAt`；缺失时依次回退 `updatedAt → createdAt → 当前时间`；更新时若来源仍无时间则沿用已有记录的 `completedAt`，不漂移 |
| 提醒字段 | **一律不写**；若记录上残留 `reminderEnabled` / `reminderMinutes` / `reminderTracks` 等 `reminder*` 字段，对账时全部清除 |
| `createdAt` / `updatedAt` | 生成时刻 / 最近一次字段真正变化的时刻 |

- **期望集合**：每个 `milestones[].done === true` 的里程碑 → 一条里程碑成就；每个 `goal.done === true` 的目标（含已归档）→ 一条目标成就。键为 `achievementRef`，一个来源至多一条；重复、非法、来源已不存在的派生记录在对账时被剔除，同一来源重复出现时保留数组里最靠前的一条。旧数据只有 `achievementRefId`（目标 `gid` 或里程碑裸 `mid`）时按 `goal:<gid>` / `ms:<gid>:<mid>` 归一化识别，并清除旧字段。
- **对账（reconcile）**：期望有实际没有 → 新建；两边都有 → 更新标题、`start/end`（`[completedAt−1h, completedAt)`）与 `completedAt`（保留原 `id`、`createdAt`）；实际有但已不在期望里 → 删除。取消里程碑勾选 / 删除里程碑 / 删除目标进回收站 → 对应成就消失；重新勾选 / 从回收站恢复目标 → 按新的 `doneAt` / `achievedAt` 重新生成（再次勾选里程碑会刷新 `doneAt`，色块随之搬到新时刻，不保留历史）；归档目标成就保留。
- **时机**：`server/store.js` 的 `MIGRATIONS[3]`（纯函数，首次升 v3 时）、`routes/goals.js` 的每个写操作（新建/改名/达成/归档/删除目标，里程碑增删改）、`routes/trash.js` 恢复目标后、`routes/backup.js` 导入成功后。`syncAchievements()` 只在校验出变化时 `persist('events')`。
- **只读**：`routes/events.js` 的 `PUT`、`DELETE`、`PATCH /complete`、`POST /reminder`、`POST /defer` 遇到成就记录返回 400 `成就记录由目标自动生成，不能直接修改`；`POST /trash/:id/restore` 恢复成就记录同样 400；成就记录从不进回收站。
- **出现范围**：只在「日历」（金色只读条）与 MOSAIC 时间砖带视图出现。`GET /events` 原样返回全部事件（含成就，供前端渲染）；今日列表与四象限、搜索（`routes/search.js` 显式跳过 `achievementKind`）、数据统计（`server/stats.js` 过滤 `!ev.achievementKind`，成就计数只出现在 MOSAIC 计数行）、提醒与今日进度（`reminders.js` 在 `collectReminders` 与 `todayQuest` 双重跳过 `achievementKind`）一律排除。本身已完成（`completed:true`），不参与 `findConflicts` 冲突检测，回收站与备份保留成就记录。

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
| `createdAt` | ISO 字符串 | **记录时刻（v6 起是情绪的唯一时间锚点）**；同日多条时用于稳定排序 |

- **时间锚点（v2.0.0 统一）**：情绪的 `date` / `time` 一律派生自 `createdAt`（本地日期与本地时钟），记的是「打卡/记录那一刻」，不是所回顾的那一天。`POST /moods` 写入当前时刻，`PUT /moods/:id` 只改内容与 `createdAt`，旧日期补记/导入也落在记录时刻；MOSAIC 情绪计数、情绪列表与统计按同一锚点展示，不再出现「砖墙按记录日、列表按日期」的分裂。迁移 `MIGRATIONS[6]` 会把旧记录的 `date` / `time` 回写到 `createdAt`，保证历史数据口径一致。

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

- `SCHEMA_VERSION = 6`。`MIGRATIONS[1]`：补 `completed` / `deferredDates` / `reminderTracks` / `milestones` / `done` / `archived` / `settings.hallFeatured`。`MIGRATIONS[2]`：补 `trash: []` 与 `settings.ui`（用 `DEFAULT_UI` 补齐）。
- `MIGRATIONS[3]`（v3，v1.4.0 新增）：已 `completed` 但缺 `completedAt` 的普通事件按 `updatedAt → createdAt → 当前时间` 补上，已有的不覆盖；再调用纯函数 `reconcileAchievements(data.events, data.goals)` 从已达成目标 / 已完成里程碑重建全部成就记录（重复、非法派生记录被清理）。幂等，重复执行结果不变。
- `MIGRATIONS[4]`（v4，MOSAIC 重构新增）：再补一次普通事件缺失的 `completedAt`，随后调用幂等 `reconcileAchievements(data.events, data.goals, { now })` 把全部既有成就重建为 v4 结构（`achievementRef`、`[completedAt−1h, completedAt)` 本地时段、新标题前缀、清除 `achievementRefId` 与全部 `reminder*` 字段）。
- `MIGRATIONS[5]`（v5，v1.8.0 新增）：重复日程。旧事件（非成就记录）没有 `repeat` 时补 `repeat: null`；带 `repeat` 的主记录补齐 `completedOccurrences: []`、`skippedOccurrences: []`、`occurrenceMoves: {}`、`completedAtOccurrences: {}`、`occurrenceReminders: {}`。幂等，不复制事件。
- `MIGRATIONS[6]`（v6，v2.0.0 新增）：统一时间锚点。逐条情绪按 `moodAnchor(m)` 取 `createdAt`（缺失时回退 `date + time` / 正午），把 `date` / `time` 回写为记录时刻，缺 `createdAt` 时补上对应的本地 ISO；并用 `DEFAULT_UI` 补齐 `settings.ui.mosaicMode` / `mosaicPoster`。幂等，不新增集合、不改事件。
- 启动时 `runStartupMigrations()` 读 `meta.json`，`current < SCHEMA_VERSION` 时逐级执行并写盘；`meta` 版本高于程序版本时跳过迁移并进入只读保护（不写盘，非 GET/HEAD 的 `/api` 请求 503，`GET /health` 返回 `readOnly:true` 与原因）。
- 导入备份时同样走 `migrateData`，任何声明的版本都依次执行到 v6 迁移；导入成功后路由再 `syncAchievements()` 一次，修复不一致的成就记录。
- 改结构必须：`SCHEMA_VERSION + 1` → 写幂等 `MIGRATIONS[n]` → 同步 `backup.js` 的校验与 `snapshotBeforeImport` → 加测试。

## API 一览

所有接口在 `/api` 下，JSON 进出。错误返回 `{ error: '中文说明' }`，状态码 400/404/409/500；只读保护期间（数据 schema 高于程序支持版本）任何非 GET/HEAD 请求返回 503。

| 方法与路径 | 说明 |
|---|---|
| `GET /events` | `expandEvents(events, from, to)`：`?from=&to=`（`YYYY-MM-DD` 闭区间）展开重复日程的每一次；`?scope=series` 只返回重复主记录数组；不带区间时重复日程展开到今天 +90 天 |
| `POST /events` | 新建；返回 `{ event, conflicts }`（201）；与已有日程重叠时 409 冲突（重复日程按展开后的每一次参与）；`repeat` 不合法 / 跨天重复返回 400 |
| `PUT /events/:id` | 编辑（成就记录 400）；重复日程用主记录 id 编辑整条系列，`repeat:null` 回到单次事件 |
| `PATCH /events/:id/complete` | `{ completed }`；普通事件：`true` 写入 `completedAt=now`，`false` 删除该字段；重复日程：必须用单次 id（`主记录id~原始日期`），写 `completedOccurrences` / `completedAtOccurrences` 并停/重排该次提醒（成就记录 400） |
| `POST /events/:id/skip` | `{ skipped }`：仅重复日程的某一次（单次 id）；跳过 / 恢复（成就记录 400） |
| `POST /events/:id/defer` | 普通事件 `{ date, deferred }` 当天隐藏/恢复；重复日程必须用单次 id：`{ deferred:true }` 该次顺延到明天，`{ deferred:false }` 撤销；成就记录 400 |
| `POST /events/:id/reminder` | `{ action: 'snooze' \| 'stop', track?, minutes? }`；成就记录 400 |
| `DELETE /events/:id` | 软删除 → 回收站，返回 `{ ok, trashId }`；成就记录 400、不进回收站 |
| `GET /goals` / `POST /goals` / `PUT /goals/:id` / `DELETE /goals/:id` | 目标 CRUD（POST 返回目标对象，201；DELETE 软删） |
| `POST /goals/:id/achieve` / `archive` / `restore` | 达成 / 收录陈列馆 / 移回目标区 |
| `POST /goals/:id/milestones` / `PUT .../milestones/:mid` / `DELETE ...` | 里程碑；`PUT` 支持部分更新（只传 `title` 时保留 `done`/`due`/`doneAt`，仅完成态翻转时重盖 `doneAt`） |
| `GET /moods` / `POST /moods` / `PUT /moods/:id` / `DELETE /moods/:id` | 情绪 CRUD（DELETE 软删） |
| `GET /stats?days=30` | 统计；`days=0` 全部时段 |
| `GET /settings` / `PUT /settings` | 设置；`ui` 字段级合并清洗 |
| `GET /reminders` | `collectReminders()` 结果 |
| `GET /health` | `{ appId, service, version, schemaVersion, instanceId, readOnly, readOnlyReason, dataHealth: { schemaVersion, backupKeepDays, locked: [{ file, quarantinedTo, message }] } }` |
| `GET /backup` | 导出备份包 `{ format, schemaVersion, exportedAt, warnings, data }` |
| `POST /backup` | 导入恢复；校验→快照→替换→失败回滚；返回 `{ ok, imported, schemaVersion, preImportBackup }` |
| `GET /search?q=&limit=20` | 跨日程（标题/描述/地点，**跳过成就记录**）、目标（标题/描述/里程碑）、情绪（note/extra/mood）；大小写不敏感；`limit` 最大 50；空 q 返回空结果 |
| `GET /trash` | `{ items, retentionDays }`（顺带清理过期） |
| `POST /trash/:id/restore` | 恢复；成就记录 400；恢复目标后对账重建其成就 |
| `DELETE /trash/:id` / `DELETE /trash` | 彻底删除 / 清空 |

## 统计返回结构（`computeStats(days)`）

- 时间范围：`from = dateStrDaysAgo(span)`（含今天共 span 天），`to = today`；`days<=0` 时 `from=null`，统计全部历史。
- `total / completed / pending / completionRate`
- `byType`（各类型数量）、`byQuadrant`（q1–q4）
- `typeDuration`（各类型计划分钟）、`typeCompletedDuration`（各类型已完成分钟）、`plannedMinutes`、`completedMinutes`、`durationCompletionRate`
- `daily`：最近 `span` 天（全部时段时 30 天）的 `[{ date, total, completed, rate }]`，最后一项是今天
- `moodTrend`：`[{ date, mood }]`（每天取最后一次）
- `moodCounts`：各情绪出现天数
- `moodCompletion`：`[{ mood, days, events, completionRate, score }]` —— 按当天最后一次情绪分组，只统计当天有日程的日子；`score` 是 1–5 的轻量对照分（不代表心理测量）；`other` 不参与计分，`score` 为 `null`

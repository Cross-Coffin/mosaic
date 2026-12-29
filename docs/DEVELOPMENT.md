# Mosaic 开发说明

> 面向接手开发的人：架构、模块边界、怎么加功能、怎么测。数据格式见 [DATA-MODEL.md](DATA-MODEL.md)，数据安全见 [DATA-SAFETY.md](DATA-SAFETY.md)，发布见 [RELEASE.md](RELEASE.md)。

## 架构总览

```
Electron 主进程 main.js（窗口 / 托盘 / 闹钟悬浮窗 / 本地服务子进程 / 全局快捷键）
        │ preload.js 暴露 window.mosaicHost（桌面能力桥）
        ▼
Node 零依赖 HTTP 服务 server.js（仅 127.0.0.1:8730；静态文件 + /api/*）
        │
        ├── server/http.js      JSON 响应 / 请求体解析 / 静态 MIME
        ├── server/store.js     数据层：loadJson / saveJson / persist / 迁移 / 备份 / 损坏隔离
        ├── server/dates.js     本地日期工具、事件日期计算
        ├── server/reminders.js 提醒排程、到点判定、missed 窗口
        ├── server/stats.js     统计聚合
        └── server/routes/*.js  各资源路由（events / goals / moods / stats / settings / reminders / backup / search / trash）
        ▼
public/ 原生单页（无框架、无构建）
        ├── index.html / style.css（只 @import css/ 分区）
        ├── js/app/*.js        ES 模块：main → bind → 各视图与浮层
        └── js/shared/*.js     audio / sprite / util（前端共享）
```

- 运行时代码**零 npm 依赖**：只用 Node 内置 `http/fs/path/crypto`；新增依赖需先征得同意。
- 数据只走 `server/store.js`：路由里用 `store` 内存对象读、`persist(key)` 写；不直接写数据文件。
- 前端无打包：改完刷新即可；所有界面状态放 `state`（`public/js/app/core.js`），通过 `loadAll()` 从 API 拉取。

## 模块速查

### 后端

| 文件 | 职责 |
|---|---|
| `server.js` | `createServer()` / `startServer(port, host)`（每次新建独立 `http.Server`，便于端口冲突换端口与测试多实例）；`/api/<route>/...` 按 `routes[seg]` 分发；`PORT` 环境变量覆盖端口 |
| `server/http.js` | `sendJson(res, status, data)`、`readBody(req)`、静态文件服务（支持 HEAD）、安全响应头（`CONTENT_SECURITY_POLICY`、`SECURITY_HEADERS`、`applySecurityHeaders`） |
| `server/store.js` | `store`（events/goals/moods/settings/trash）、`persist(key)`、`loadJson`、`saveJson`、`SCHEMA_VERSION`、`MIGRATIONS`、`migrateData`、`getDataHealth`、`clearDataLocks`、`snapshotBeforeImport`、`TRASH_RETENTION_DAYS` |
| `server/dates.js` | `todayStr`、`dateStrDaysAgo(n)`（n 含今天：n=7 → 今天往前 6 天）、`eventStartDay`、`eventEndDay`、`isMultiDaySpan`、`eventOnDate`、`isDeferredOnDate`、`sortMoods`；校验：`validateEventBody` / `isValidEventBody`、`validateMoodBody`、`isValidDateStr`、`isValidTimeStr`、`parseLocalDateTime`、`EVENT_TYPES`、`MOOD_IDS`、`EXTRA_MOOD_IDS`、`LIMITS` |
| `server/reminders.js` | `collectReminders(nowMs)` 汇总 active/upcoming/todayQuest/config；`initialReminderFields`、`initialTrackFields`、`buildReminderTracks`、`REMINDER_MISS_GRACE_MIN=10`；`persist('events')` 写回状态变化 |
| `server/stats.js` | `computeStats(days)`：`days<=0` 为全部时段；返回 total/completed/pending/completionRate/byType/byQuadrant/typeDuration/typeCompletedDuration/plannedMinutes/completedMinutes/durationCompletionRate/daily/moodTrend/moodCounts/moodCompletion |
| `server/routes/events.js` | GET/POST/PUT/PATCH complete/PATCH defer/PATCH undefer/POST reminder（snooze/stop）/DELETE（软删入回收站） |
| `server/routes/goals.js` | 目标与里程碑 CRUD、达成/归档、陈列馆；DELETE 软删 |
| `server/routes/moods.js` | 情绪 CRUD；DELETE 软删 |
| `server/routes/settings.js` | GET/PUT 设置；`ui` 字段经 `sanitizeUi()` 校验合并 |
| `server/routes/health.js` | `GET /api/health` 返回 `appId / service / version / schemaVersion / instanceId`；`getHealthInfo()`、`INSTANCE_ID` |
| `server/routes/stats.js` | `GET /api/stats?days=30`（缺省 30，0=全部） |
| `server/routes/reminders.js` | `GET /api/reminders` → `collectReminders()` |
| `server/routes/backup.js` | `GET /api/backup` 导出；`POST /api/backup` 校验/快照/替换/回滚（含 trash） |
| `server/routes/search.js` | `GET /api/search?q=&limit=` 跨日程/目标（含里程碑）/情绪，大小写不敏感 |
| `server/routes/trash.js` | `GET /api/trash`、`POST /api/trash/:id/restore`、`DELETE /api/trash/:id`、`DELETE /api/trash`；导出 `moveToTrash`、`purgeExpiredTrash` |

### 前端（`public/js/app/`）

| 文件 | 职责 |
|---|---|
| `main.js` | 启动：mountSprite → initSidebarResize → initMosaicSelects → syncSettingsUI → bind → loadAll → renderView('today') → applyPersistedUi/applySavedSidebarWidth/updateStatsRangeUI → startReminderEngine |
| `core.js` | `state`（含 statsDays、trashItems）、`api()`、`toast()`、日期格式化、`emptyState()`、`saveUiPref(patch)`（PUT /settings {ui}） |
| `bind.js` | `bind()` 所有事件委托/键盘/焦点环；`refresh()` = loadAll + renderView + applyPersistedUi + applySavedSidebarWidth + updateStatsRangeUI |
| `today.js` | 今日视图、`loadAll()`、`renderView(view)`、`switchView(view)` |
| `calendar.js` / `mood.js` / `goals.js` / `hall.js` / `goal-modal.js` / `event-modal.js` / `select.js` | 各视图与浮层 |
| `alarm-layer.js` / `reminder-form.js` / `achievements.js` | 闹钟浮层与轮询、提醒表单、成就动画与音效 |
| `settings.js` | 设置浮层、导出/导入确认、`syncSettingsUI`、`applyPersistedUi()`（服务端 ui 偏好 → localStorage 缓存） |
| `sidebar.js` | 侧栏拖宽；`applySidebarWidth` 同时 `saveUiPref({sidebarWidth})`；`applySavedSidebarWidth()` |
| `stats.js` | `renderStats`、`updateStatsRangeUI`、`setStatsRange(days)`（GET /stats?days= 后重绘） |
| `search.js` | 全局搜索浮层（180ms 防抖、请求序号防竞态、Ctrl+K、Enter 打开首条、Esc 关闭） |
| `trash.js` | 回收站浮层：渲染、恢复、彻底删除、二次点击清空 |

### 共享与桌面

| 文件 | 职责 |
|---|---|
| `public/js/shared/util.js` | 类型标签/颜色、转义、提醒提前量格式化等前后端共享小工具 |
| `public/js/shared/audio.js` / `sprite.js` | 音效与像素图标 sprite |
| `main.js`（根目录）/ `preload.js` | Electron 主进程 / `window.mosaicHost` 桥 |
| `scripts/check-secrets.mjs` | 提交前密钥扫描（npm run check 的一部分） |

## 怎么加一个功能（推荐步骤）

1. **数据**：确定字段；若改结构 → `SCHEMA_VERSION + 1`，在 `MIGRATIONS` 写幂等迁移，同时改 `backup.js` 的校验/导入导出、`store.js` 的 `DEFAULT_*` 与 `snapshotBeforeImport`。
2. **路由**：在 `server/routes/` 新建或扩展；在 `server/routes/index.js` 注册；所有写入经 `persist()`。
3. **测试**：先在 `test/` 写 API/数据层用例（临时 `MOSAIC_DATA_DIR`），再写前端。
4. **前端**：`index.html` 加结构 → `public/css/` 对应分区加样式（新分区记得在 `style.css` `@import`）→ `public/js/app/` 新模块或扩展视图 → `bind.js` 绑定 → 若是新浮层，补 Tab 焦点环与 Esc 分支。
5. **文档**：更新本文件、DATA-MODEL、CHANGELOG；`npm run check` 全绿；有界面改动跑一次无头浏览器冒烟（见下）。

## 验证

```powershell
npm test                 # node --test "test/*.test.js"（当前 47 条：API / 备份 / 数据层 / 日期 / 提醒状态机 / v1.2 功能 / v1.3 安全加固）
npm run check            # 测试 + 密钥扫描
node server.js           # 纯后端调试，浏览器打开 http://127.0.0.1:8730
```

- 测试文件：`test/api.test.js`、`backup-route.test.js`、`store.test.js`、`dates.test.js`、`reminders.test.js`、`features.test.js`（回收站/搜索/统计/设置 ui/missed 窗口），共用 `test/helpers.js`。
- 界面冒烟：用无头 Edge + CDP（临时 `--user-data-dir` 与临时 `MOSAIC_DATA_DIR`），启动 `startServer(0)` 后验证页面加载、统计切换、搜索、回收站恢复等；不要碰真实 `data/`。
- 已知环境坑：DSH 低完整性子进程里 Electron 可能崩；不要从 DSH 直接启动打包 exe。无头 Edge 冒烟需要能正常启动浏览器的普通环境。

## 设计约束（写代码前读）

- 文案克制：界面自解释，不写多余解释文字（见 [ART-DIRECTION.md](ART-DIRECTION.md) 1.1）。
- 删除统一走确认弹窗；现在后端是软删除（进回收站 30 天），界面删除后可在侧栏「回收站」恢复。
- 不引入新依赖、不加构建步骤；前端原生 ES 模块。
- 数据只存本地，不发任何网络请求（AI 接入需另立设计与用户授权，见 CHANGELOG 1.2 之后的计划）。

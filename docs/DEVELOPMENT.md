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
        ├── server/recurrence.js 重复日程：规则校验、按区间展开为每一次、单次 id 解析
        ├── server/reminders.js 提醒排程、到点判定、missed 窗口（重复日程按次排程）
        ├── server/stats.js     统计聚合
        ├── server/achievements.js 成就事件派生：里程碑/目标达成对账、只读保护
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
| `server.js` | `createServer()` / `startServer(port, host)`（每次新建独立 `http.Server`，便于端口冲突换端口与测试多实例）；`/api/<route>/...` 按 `routes[seg]` 分发；`PORT` 环境变量覆盖端口；只读保护期间除 GET/HEAD 外的 `/api` 请求统一 503，不进入路由 |
| `server/http.js` | `sendJson(res, status, data)`、`readBody(req)`、静态文件服务（支持 HEAD）、安全响应头（`CONTENT_SECURITY_POLICY`、`SECURITY_HEADERS`、`applySecurityHeaders`） |
| `server/store.js` | `store`（events/goals/moods/settings/trash）、`persist(key)`、`loadJson`、`saveJson`、`SCHEMA_VERSION`（6）、`MIGRATIONS`（v3：补 `completedAt` + 对账；v4：成就改 `achievementRef` / 1h 时段 / 去提醒字段；v5：重复日程补 `repeat:null` 与单次状态容器；v6：情绪锚点回写 `createdAt` + 补 MOSAIC 视图偏好）、`migrateData`、`getDataHealth`、`clearDataLocks`、`snapshotBeforeImport`、`TRASH_RETENTION_DAYS`；`isReadOnly()` / `getReadOnlyReason()`：数据 schema 高于程序支持版本时进入只读，`persist()` 抛 `DATA_READ_ONLY` |
| `server/recurrence.js` | 重复日程纯函数：`normalizeRepeat(input, start, end)`（`daily` / `weekly` + `weekdays` / `monthly`；只允许单日；`until` 可空）、`patternDates(repeat, startDay, maxDay)`（每月同日遇缺日跳过）、`buildOccurrence(master, origin)`（`id = 主记录id~原始日期`、`seriesId`、`occurrenceDate`、按 `occurrenceMoves` 落位、单次完成态）、`expandEvents(events, from, to)`（不带 `to` 最多到今天 +90 天）、`resolveEvent(events, id)`（主记录或单次 id）、`splitOccurrenceId`、`repeatText` |
| `server/achievements.js` | 成就事件派生与只读保护：`reconcileAchievements(events, goals, opts)` 纯函数对账（按 `achievementRef` 新建 / 更新 `[completedAt−1h, completedAt)` 时段与标题 / 删除 / 去重，清除 `achievementRefId` 与 `reminder*` 字段）、`syncAchievements(opts)` 运行时对账并 `persist('events')`；`expectedAchievements`、`achievementRefFor`、`achievementTitle`、`spanOf`、`localDayOf`、`completedDayOf`、`pickTime`、`isAchievement`、`ACHIEVEMENT_ERROR`、`KINDS`、`REMINDER_KEYS`。不 require `reminders.js`（避免循环依赖） |
| `server/dates.js` | `todayStr`、`dateStrDaysAgo(n)`（n 含今天：n=7 → 今天往前 6 天）、`eventStartDay`、`eventEndDay`、`isMultiDaySpan`、`eventOnDate`、`isDeferredOnDate`、`moodMoment` / `moodAnchor`（统一以 `createdAt` 为情绪记录时刻锚点，回退 `date + time` / 正午）、`eventMoment`（完成时刻优先）、`sortMoods`；校验：`validateEventBody` / `isValidEventBody`、`validateMoodBody`、`isValidDateStr`、`isValidTimeStr`、`parseLocalDateTime`、`EVENT_TYPES`、`MOOD_IDS`、`EXTRA_MOOD_IDS`、`LIMITS` |
| `server/reminders.js` | `collectReminders(nowMs)` 汇总 active/upcoming/todayQuest/config；`initialReminderFields`、`initialTrackFields`、`buildReminderTracks`、`REMINDER_MISS_GRACE_MIN=10`；`persist('events')` 写回状态变化；重复日程按 `expandEvents(events, 昨天, 今天+90)` 的每一次排程（昨天顺延到今天的那一次也要提醒），单次提醒状态存在主记录 `occurrenceReminders[原始日期]`，跳过 / 完成的次不提醒 |
| `server/stats.js` | `computeStats(days)`：先 `expandEvents` 再聚合（重复日程按每一次计数，跳过的不算）；`days<=0` 为全部时段；返回 total/completed/pending/completionRate/byType/byQuadrant/typeDuration/typeCompletedDuration/plannedMinutes/completedMinutes/durationCompletionRate/daily/moodTrend/moodCounts/moodCompletion |
| `server/routes/events.js` | GET（`?from=&to=` 展开、`?scope=series` 只取重复主记录）/POST/PUT/PATCH complete/POST skip/POST defer/POST reminder（snooze/stop）/DELETE（软删入回收站）；重复日程：PUT/DELETE 用主记录 id，complete/skip/defer 必须用单次 id（`主记录id~YYYY-MM-DD`），冲突检测按展开后的每一次；`PATCH complete` 写/删 `completedAt`，取消完成时把因完成而停止的提醒重新排程（单日 `reminderStatus==='stopped'`、跨天 `reminderTracks[*].status==='stopped'`，重新按提前量算 `nextAt`；重复日程删除该次 `occurrenceReminders` 覆盖）；对成就记录这些写操作返回 400 `ACHIEVEMENT_ERROR` |
| `server/routes/goals.js` | 目标与里程碑 CRUD、达成/归档、陈列馆；DELETE 软删；每个写操作成功后 `syncAchievements()` 对账；`PUT /goals/:id` 可整表提交 `milestones`（有 `id` 的保留 `done/doneAt/due`，无 `id` 的新增，缺席的删除），标题为空/重复 id 等整单 400 不落盘 |
| `server/routes/moods.js` | 情绪 CRUD；DELETE 软删 |
| `server/routes/settings.js` | GET/PUT 设置；`ui` 字段经 `sanitizeUi()` 校验合并 |
| `server/routes/health.js` | `GET /api/health` 返回 `appId / service / version / schemaVersion / instanceId / readOnly / readOnlyReason / dataHealth`；`dataHealth = { schemaVersion, backupKeepDays, locked: [{ file, quarantinedTo, message }] }`；`getHealthInfo()`、`INSTANCE_ID` |
| `server/routes/stats.js` | `GET /api/stats?days=30`（缺省 30，0=全部） |
| `server/routes/reminders.js` | `GET /api/reminders` → `collectReminders()` |
| `server/routes/backup.js` | `GET /api/backup` 导出；`POST /api/backup` 校验（含成就字段 `achievementKind`/`achievementRef`（兼容旧 `achievementRefId`）/`completedAt`）/快照/替换/回滚（含 trash），导入后 `syncAchievements()` |
| `server/routes/search.js` | `GET /api/search?q=&limit=` 跨日程/目标（含里程碑）/情绪，大小写不敏感；事件遍历跳过成就记录 |
| `server/routes/trash.js` | `GET /api/trash`、`POST /api/trash/:id/restore`（拒绝成就记录 400；恢复目标后对账）、`DELETE /api/trash/:id`、`DELETE /api/trash`；导出 `moveToTrash`、`purgeExpiredTrash` |

### 前端（`public/js/app/`）

| 文件 | 职责 |
|---|---|
| `main.js` | 启动：mountSprite → initSidebarResize → initMosaicSelects → syncSettingsUI → bind → loadAll → renderView('today') → applyPersistedUi/applySavedSidebarWidth/updateStatsRangeUI → startReminderEngine |
| `core.js` | `state`（含 statsDays、trashItems）、`api()`、`toast()`、日期格式化、`emptyState()`、`saveUiPref(patch)`（PUT /settings {ui}） |
| `bind.js` | `bind()` 所有事件委托/键盘/焦点环；`refresh()` = loadAll + renderView + applyPersistedUi + applySavedSidebarWidth + updateStatsRangeUI |
| `today.js` | 今日视图、`loadAll()`（并行拉 events/goals/moods?days=0/settings/stats/health）、`renderView(view)`、`switchView(view)`、`renderDataHealth()`（主视图顶部数据健康横幅：只读原因或资源隔离提示，无异常时隐藏）；今日列表、四象限与今日时间线排除成就记录 |
| `calendar.js` / `mood.js` / `goals.js` / `hall.js` / `goal-modal.js` / `event-modal.js` / `select.js` | 各视图与浮层；`calendar.js` 把成就记录渲染成金色只读条（`.cal-bar.ach.ach-goal\|.ach-milestone`，`data-ach`、无 `data-edit`、无删除线），日期详情浮层中为只读条目，`n 项安排` 计数排除成就 |
| `repeat-form.js` / `repeat.css` | 事件弹窗的「重复」区（`#ev-repeat-box`）：`initRepeatFields(ev)` 回填频率 / 截止日 / 每周几，`refreshRepeatUI()` 切换星期按钮与校验提示（跨天不支持重复、每周未选星期、截止日早于开始日），`getRepeatFromForm()` 收集 `{ freq, weekdays?, until }` 或 `null`；`bindRepeatControls()` 绑定下拉 change、星期按钮切换、开始/结束/截止日变化；打开弹窗后还要 `syncMosaicSelect('ev-repeat')` 同步自绘下拉的显示文案。布局（v1.8.1）：与「开始 / 结束」同款两列字段（左「重复」下拉半栏宽，右「截止日」date 输入；未选重复时 `#ev-repeat-until-wrap.is-off` 隐藏占位并禁用控件），不再用整块卡片底；选「每周几」时下方出现 7 枚 34×32 紧凑暖橙星期砖片（选中态同 `.remind-chip.active`），`.ev-repeat-hint` 一行提示当前规则 |
| `today.js` 重复日程部分 | `loadEvents()` 按 `eventsWindow()`（当前日历月前后各补一周、近 28 天、当年）请求 `/events?from=&to=` 与 `/events?scope=series`；今日时间线给重复日程的某一次加「顺延 / 跳过」（顺延到今天的那一次显示「撤销」），时间线底部「今日调整」栏列出今天被跳过 / 被顺延的次（`[data-unskip-occ]` / `[data-undefer-occ]`）；点开某一次编辑的是系列主记录（`event-modal.js` 里 `clicked.seriesId` → `state.series` 找主记录），`checkConflicts` 排除自己系列；日历翻月时 `bind.js` 的 `shiftCalendar()` 先 `loadEvents()` 再 `renderCalendar()` |
| `alarm-layer.js` / `reminder-form.js` / `achievements.js` | 闹钟浮层与轮询、提醒表单、成就动画与音效 |
| `settings.js` | 设置浮层、导出/导入确认、`syncSettingsUI`、`applyPersistedUi()`（服务端 ui 偏好 → localStorage 缓存） |
| `sidebar.js` | 侧栏拖宽；`applySidebarWidth` 同时 `saveUiPref({sidebarWidth})`；`applySavedSidebarWidth()` |
| `stats.js` | `renderStats`、`updateStatsRangeUI`、`setStatsRange(days)`（GET /stats?days= 后重绘下方数据统计）；统计页自上而下为陈列馆 → 数据统计，不再渲染拼图。统计范围按钮 `[data-stats-days]`（7/30/90/0）在 `.stats-data-section` 区头 |
| `puzzle.js` | MOSAIC **纯函数规则层**（不碰 DOM）：`EVENT_TYPES`（日程 5 类型色）、`MOOD_TILES`（12 心情各自取色）、`MILESTONE_COLOR` / `GOAL_COLOR`、`VIEW_COLS`（周 12 / 月 24 / 年 24，窄屏 8 / 12 / 12）、`NARROW_WIDTH = 640`、`EXPORT_WIDTH = 1104`、`EXPORT_MARGIN = 56`、`MOSAIC_MODES`（`art` / `aligned`）、`MOSAIC_POSTERS`（`classic` / `annual`）、`EXPORT_LIMITS`（单边 ≤12000px、总像素 ≤6400 万、基准倍率 3）。`makeMosaicRange(range, now)`：周 = 近 7 天、月 = 近 28 天（均含今天）、年 = 当年 1 月 1 日至今；`collectMosaicBricks({events, moods, goals, rangeInfo})` 收 `completed === true` 的事件（`completedAt` 回退 `updatedAt` / `createdAt`）与**每一条心情记录**（统一 `createdAt` 锚点），每块砖带 `ds`（发生日 `YYYY-MM-DD`）、`source`/`sourceId`（可点击跳回）、`at`/`moment`/`occurrences`；`brickTooltipLines`、`buildLegendGroups`（日程 5 / 心情 12 / 成就 2）、`buildWall`（纯色艺术墙，row-major、等大方砖零缝）、`buildAlignedWall`（日期对齐墙：每天/每周有固定格子，砖落在对应日期格，带周起算与日期刻度）、`computeExportCanvas`（按 `EXPORT_LIMITS` 降倍率，极端情况再降逻辑宽确保不超 Canvas 上限）、`buildMosaicModel({range, now, width, events, moods, goals, forExport, mode, poster, weekStart})`、`buildExportModel`（经典海报 / 年度海报两套主题与版式，年度海报含月度布局与年度统计）和 `puzzleSvgMarkup(model, {forExport})`（非导出砖带 `role=button` / `tabindex=0` / `aria-label` / `data-mosaic-source*`）。
| `mosaic.js` | MOSAIC **薄视图层**：`initMosaicEntry(navigate)` 绑定 `.view-head .view-swatches` 与 `.brand` 进入 `#view-mosaic`，`playMosaicBurst(trigger, point)` 从鼠标点击落点（键盘触发回退按钮中心）播 28 枚五色小砖 + 细环，最多 6 层并发；`renderMosaicPage()` / `replayMosaicTiles()`；`initMosaic()` 绑定周 / 月 / 年 `[data-mosaic-range]`、艺术墙/日期墙 `[data-mosaic-mode]`、经典/年度海报 `[data-mosaic-poster]`、`#mosaic-export`、悬停/键盘/触屏 tooltip（`bindTooltip`：pointerenter/focusin/click 与 260ms 长按，砖块点击或 Enter/Space 由 `openSource(id)` 打开**只读详情、不切视图**：日程 / 里程碑 / 目标 → `openMosaicDetail()`，心情 → `openMoodDetail(id, { readOnly: true })`）、`#view-mosaic` 内任意点击从指针处播彩砖特效（「返回」除外）、ResizeObserver / resize 防抖重绘；`renderMosaic()`、`setMosaicRange(range)`、`setMosaicMode(mode)`、`setMosaicPoster(poster)`（后两者通过 `saveUiPref` 持久化到 `settings.ui`）、`exportMosaicPng()`（按 `computeExportCanvas` 缩放后导出 PNG，超限自动降倍率）。`#mosaic-back` / Esc 返回 `state.mosaicReturnView`（只读详情或心情详情打开时 Esc 只关详情）；无翻页、无 hash，状态为 `state.mosaicRange`（默认 `week`，不持久化）、`state.mosaicReturnView`、`state.mosaicMode` / `state.mosaicPoster`（来自 `settings.ui`） |
| `mosaic-detail.js` | MOSAIC 只读详情浮层：`openMosaicDetail(kind, payload)` / `closeMosaicDetail(restoreFocus)` / `visibleMosaicDetail()`，以 chips 与键值行渲染事件、目标、里程碑的静态详情，无表单控件与写接口 |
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
npm test                 # node --test "test/*.test.js"（当前 97 条：API / 备份 / 数据层 / 日期 / 提醒状态机 / v1.2 功能 / v1.3 安全加固 / 成就与迁移 / MOSAIC 时间砖带规则与画布边界 / v1.7 回归 / v1.8 重复日程 / v2.0 日期对齐墙、海报、导出尺寸保护、时间锚点与跳转）
npm run check            # 测试 + 密钥扫描
node server.js           # 纯后端调试，浏览器打开 http://127.0.0.1:8730
```

- 测试文件：`test/api.test.js`、`backup-route.test.js`、`store.test.js`、`dates.test.js`、`reminders.test.js`、`features.test.js`（回收站/搜索/统计/设置 ui/missed 窗口）、`achievements.test.js`（对账/只读保护/v4 迁移/`achievementRef`/去提醒字段/统计与搜索过滤）、`puzzle.test.js`（`completedAt` 锚点、跨午夜裁剪、三层覆盖顺序、色温取色、周/月/年形态与导出模型）、`v17.test.js`（完成→取消完成的提醒复活、整表目标编辑、情绪 `other` 计分、health 健康摘要）、`repeat.test.js`（v1.8 重复日程：规则 / 展开 / 单次完成跳过顺延 / 编辑系列 / 冲突 / 统计搜索 / 回收站恢复 / 按次提醒）、`readonly.test.js`（独立进程：高版本 schema 只读、写入 503 且文件不变）、`health-locked.test.js`（独立进程：损坏隔离后的 health 提示），共用 `test/helpers.js`。
- 界面冒烟：用无头 Edge + CDP（临时 `--user-data-dir` 与临时 `MOSAIC_DATA_DIR`），启动 `startServer(0)` 后验证页面加载、统计切换、搜索、回收站恢复等；不要碰真实 `data/`。
- 已知环境坑：DSH 低完整性子进程里 Electron 可能崩；不要从 DSH 直接启动打包 exe。无头 Edge 冒烟需要能正常启动浏览器的普通环境。

## 设计约束（写代码前读）

- 文案克制：界面自解释，不写多余解释文字（见 [ART-DIRECTION.md](ART-DIRECTION.md) 1.1）。
- 删除统一走确认弹窗；现在后端是软删除（进回收站 30 天），界面删除后可在侧栏「回收站」恢复。
- 不引入新依赖、不加构建步骤；前端原生 ES 模块。
- 成就记录只在日历（金色只读条）与 MOSAIC 时间砖带视图出现，今日/搜索/统计/提醒一律排除；它是派生只读数据，不要在任何 routes 里手工增改，统一走 `syncAchievements()` 对账。
- 重复日程只存一条主记录 + 单次状态（不复制事件）；任何消费日程的新功能（统计、搜索、提醒、冲突检测等）都应先 `expandEvents(events, from, to)` 再处理，不要直接遍历 `store.events`（成就记录仍是普通事件，按原规则跳过）。单次 id 是 `主记录id~YYYY-MM-DD`（原始日期，不是顺延后的日期）；`complete` / `skip` / `defer` 对重复日程必须带单次 id，`PUT` / `DELETE` 用主记录 id。
- 数据只存本地，不发任何网络请求（AI 接入需另立设计与用户授权，见 CHANGELOG 1.2 之后的计划）。

# Changelog

本项目的显著变更记录在此。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

## [1.4.3] - 2026-12-30

「时间拼图」并入统计页并改名 MOSAIC，里程碑与目标达成自动落为金色已完成事件；顺带修复主窗口全站无法滚轮下滑的旧样式问题。数据格式 `schemaVersion` 由 3 升至 4，启动时自动迁移并保留 `.bak`。

### 新增

- MOSAIC 拼图：统计页顶部为纯色块拼图（周 = 最近 7 天、月 = 最近 28 天、年 = 当年 1 月 1 日至今，独立周期切换）与七色情绪色温 / 暖金里程碑 / 亮金目标图例、色块计数行，支持导出 PNG。仅绘制 `completed === true` 的事件，一块一事件，锚点 `completedAt` 覆盖 `[completedAt−1h, completedAt)` 分钟精确区间，跨午夜只画当日部分；色块按真实时间直接重叠，层级为普通 < 里程碑 < 目标达成，普通色取当天最后一次情绪打卡色温；年视角在日格内按完成时刻叠细条。新增纯函数模块 `public/js/app/puzzle.js` 与测试 `test/puzzle.test.js`。
- 成就事件自动派生与对账：达成里程碑或目标时由后端幂等生成 1 小时只读金色已完成事件（`achievementKind`、`achievementRef`，无提醒）；取消勾选、删除与回收站还原级联同步。日历显示金色标题条，MOSAIC 中按层级置顶；不参与今日、四象限/时间线、提醒、冲突检测、全局搜索与下方业务统计，编辑/删除入口只读保护。

### 变更

- 统计页结构改为 MOSAIC 拼图 → 陈列馆（原有预览、挑选展示、详情、收录/移回能力不变）→ 数据统计；原页头的 7/30/90/全部时间范围按钮下移至「数据统计」，与拼图周期互不影响；侧栏与 hash 路由不新增项。
- 数据迁移与备份：`schemaVersion` 升至 4，`MIGRATIONS` 补幂等迁移（旧 v3 全天成就转 1h 并去提醒字段、旧 `achievementRefId` 归一化去重；v2 及更早路径同步兼容）；备份导出与导入校验同步 v4，仍可导入旧备份。

### 修复

- 页面滚动：主样式不再混入闹钟悬浮窗专用的 `alarm-popup.css`（其 `html, body { overflow: hidden }` 曾让主窗口全站无法滚轮下滑，也使统计页超出窗口后被截断）；主窗口内嵌闹钟弹窗卡片的 `max-height` 与内部滚动一并恢复。`alarm.html` 改为单独引入该样式，悬浮窗透明背景与自适应卡片行为不变。

### 验证

- `npm run check` 全部通过（63 项测试 + 密钥扫描）；界面经无头 Edge 实测三视角切换、导出 PNG、陈列馆交互、今日/搜索/统计过滤及真实滚轮滚动到底。

## [1.4.2] - 2026-12-30

补齐 v1.4.1 漏掉的一处回收站显示修复。数据格式与 API 不变。

### 修复

- 回收站：过期时间缺失或无法解析的条目不再被当作 0 天并误显示为「即将清除」，改为显示「不过期」；合法过期时间仍按剩余天数或即将清除展示。

### 验证

- `npm run check` 全部通过（54 项测试 + 密钥扫描）。

## [1.4.1] - 2026-12-30

修复若干交互与提醒缺陷。数据格式（schemaVersion 3）与 API 不变。

### 修复

- 今日延期：被延期的今日事件不再触发提醒、不进 upcoming；正在响铃的会停掉，同事件的明日未来排程保留。今日进度只统计未完成的今日有效事件（排除今日延期、非今日事件与只读成就），延期后提醒与侧栏进度同步刷新。
- 设置保存：界面偏好保存改为串行队列，连续修改不会互相覆盖；音量滑杆的预览提交合并去抖，避免拖动时频繁写盘。
- 弹窗焦点：事件 / 目标 / 删除确认等弹窗统一记住打开前焦点、关闭后归还，Tab 焦点环留在弹窗内，Esc 走关闭流程；事件保存成功先刷新再关闭，失败时留在原处。
- 今日完成：完成勾选支持键盘（Enter / Space），完成接口失败时有错误提示兜底。
- 搜索：关闭搜索弹窗后焦点回到搜索按钮，搜索输入不再被全局快捷键劫持。
- 新建日程：默认开始时间取下一个可用整点且不早于 30 分钟后，其它日期默认 09:00；结束时间为 1 小时后并正确跨午夜，避免默认时段已过去或出现「24:00」。
- 目标里程碑：编辑时按里程碑 id 对比保存——改名保留完成状态、达成时间与截止日期，支持新增与删除；保存失败保留弹窗并先刷新，避免基于过期列表误删。
- 目标列表：截止日期与里程碑达成时间也做 HTML 转义。
- 测试：`test/features.test.js` 的硬编码日期改为相对日期，统计测试不再随跨天失效。

### 验证

- `npm run check` 全部通过（54 项测试 + 密钥扫描）；新增今日延期提醒 / 进度与里程碑按 id 部分更新的回归测试。

## [1.4.0] - 2026-12-30

成就痕迹与拼图。数据格式升到 schemaVersion 3（旧数据与旧备份自动迁移）。

### 新增

- 事件完成时间 `completedAt`：`PATCH /api/events/:id/complete` 完成时写入当前时间、取消完成时删除；旧数据按 `updatedAt || createdAt` 近似。
- 成就记录：里程碑勾选完成、目标标记达成时由 `server/achievements.js` 自动派生为只读事件（存于 `events`，带 `achievementKind` + `achievementRefId` + `completedAt`），标题为「里程碑达成 · …」「目标达成 · …」。来源改名同步标题；取消勾选 / 删除里程碑 / 删除目标进回收站 → 成就消失；重新勾选 / 从回收站恢复目标 → 按新时间重建；归档目标仍保留；重复对账不翻倍。成就记录不能编辑、删除、完成、延期、提醒或进回收站，不参与统计、搜索、冲突检测与提醒的今日进度。
- 日历：里程碑 / 目标成就在完成当天显示为哑光古金 / 亮金只读条（无删除线，目标达成带轻量慢速扫光，`prefers-reduced-motion: reduce` 时停用）；点击或查看日期详情浮层时为只读条目，不进入事件编辑；当月「n 项安排」不计成就。
- 统计页「拼图」（陈列馆上移其下，数据统计原样在后）：周 / 月 / 年三种自然周期网格，周按 `settings.weekStart` 对齐；上色优先级「目标达成 > 里程碑达成 > 普通完成心情色」，普通完成 1 项 / 2–3 项 / ≥4 项分三档深浅，当日情绪取最后一次打卡（`other` 取 `extra`，无记录用中性灰）；默认当前月，切换周期回到当前周期，上一 / 下一周期翻页且不可翻到未来；每格原生 `<title>` 展示日期、心情、完成数、成就名；图例只列本期出现过的心情 / 成就，摘要显示「完成 N 项 · 里程碑 M · 目标达成 K」（全零显示「本期还没有记录」）。
- 导出 PNG：只导出拼图区块（标题、周期名、网格、图例、摘要），宽 3600px，背景与配色取实时计算后的 CSS 变量（暗色主题正确），文件名 `mosaic-YYYY-MM.png` / `mosaic-YYYY-Www.png` / `mosaic-YYYY.png`；导出期间按钮禁用并提示；不引第三方库。
- `loadAll()` 的情绪改为 `/moods?days=0` 全量拉取，拼图翻到往年也有情绪色。

### 数据

- `SCHEMA_VERSION` 2 → 3；`MIGRATIONS[3]` 给旧已完成事件补 `completedAt` 并幂等重建成就记录；备份导出 / 导入校验接受成就字段，导入后对账修复。

### 验证

- `npm run check` 全部通过（51 项测试 + 密钥扫描；新增 `test/achievements.test.js`，既有测试同步 schemaVersion 3）。
- 纯函数对账、重复 / 非法派生记录清理、v2→v3 迁移、HTTP 只读保护与回收站联动、搜索 / 统计 / 提醒过滤均有自动化覆盖。
- `test/features.test.js` 的硬编码日期改为相对日期，统计测试不再随跨天失效。

## [1.3.1] - 2026-12-29

### 修复

- 修复直接双击 `Mosaic.exe` 出现空白窗口：v1.3.0 移除了 `app.commandLine.appendSwitch('no-sandbox')`，但在本机 Windows 11 Build 26300 上 Chromium 沙箱会让渲染进程启动即崩溃（`render-process-gone: crashed`），窗口虽在但页面为空。渲染进程在 `main.js` 执行后才派生、会继承该开关，因此必须在建窗前追加。
- 现在的策略：只在已知有问题的构建号（Windows 11 Build 26300）上关闭沙箱；其它系统保持沙箱开启，若渲染进程在首次加载完成前崩溃，自动带 `--no-sandbox` 重启一次（带防循环保护，再次失败弹窗提示）。`MOSAIC_FORCE_SANDBOX=1` 可在本机强制保留沙箱以验证回退路径。
- `main.js` 与 `signing/integrity/main.js` 同步修改。

### 验证

- 无参数启动 `release/win-unpacked/Mosaic.exe`（等同双击）：主进程 + 2 个渲染进程存活，窗口标题 `MOSAIC`，`/api/health` 200。
- 仅传 `--remote-debugging-port` 启动：CDP 读取页面为 `MOSAIC`，5 个侧栏导航与今日页正文正常渲染。
- `MOSAIC_FORCE_SANDBOX=1` 模拟未知构建：首次渲染进程崩溃后自动重启为带 `--no-sandbox` 的新进程，CDP 读取页面正常。
- `npm test` 47 项全部通过；`node --check` 两份主进程文件通过。

## [1.3.0] - 2026-12-29

安全加固与可靠性。数据格式（schemaVersion 2）与 API 向后兼容。

### 安全

- 应用代码不再全局关闭 Chromium 沙箱：移除 `main.js` 与 `signing/integrity/main.js` 里的 `app.commandLine.appendSwitch('no-sandbox')`（主进程沙箱初始化早于 main.js 执行，该调用本来也来不及生效）。保留 `启动Mosaic.bat` 的 `--no-sandbox` 兜底与开发命令行显式参数。
- 本地服务启动握手：新增 `GET /api/health`（`appId` / `service` / `version` / `schemaVersion` / `instanceId`）与每个响应的 `X-Mosaic-Instance` 响应头。`main.js` 启动时先监听 8730；端口被占先握手，只有**同版本** Mosaic 才复用，其它程序或不同版本依次尝试 8731–8750，全部失败弹窗并退出；提醒轮询发现实例 token 与启动时不一致则停止轮询。`startServer()` 每次创建独立的 `http.Server`（新增导出 `createServer`）。
- 安全响应头：CSP（`default-src 'self'`、`script-src 'self'`、`style-src 'self' 'unsafe-inline'`、`object-src 'none'`、`frame-ancestors 'none'` 等）、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`、`Cross-Origin-Resource-Policy: same-origin`、`Permissions-Policy`；静态文件支持 HEAD。
- 静态服务遇到畸形百分号编码 / NUL 路径返回 400 而不是抛到未捕获；请求处理整体 try/catch，非法 JSON → 400、过大 → 413。

### 修复 / 加固

- 服务端输入校验：`validateEventBody` 校验标题非空与长度、开始 / 结束为真实存在的本地日期时间、结束晚于开始、类型枚举、描述 / 地点长度；`validateMoodBody` 校验情绪枚举、`other` 的 extra、日期、便签长度。日程 POST/PUT 与情绪 POST 返回 400 中文错误。
- `PUT /api/settings` 改为白名单合并：只接受 `userName` / `weekStart` / `workStart` / `workEnd` / `ui` / `hallFeatured`，未知键丢弃，非法值保留原值，`ui` 继续字段级清洗。
- `loadJson` 增加结构校验：期望数组却读到对象 / null、期望对象却读到数组时按损坏隔离并锁定，不再把错误结构当空库返回。
- 前端表单 `maxlength` 与服务端限制对齐（事件标题 / 地点 120、描述 2000、情绪便签 1000）。

### 测试

- 新增 `collectReminders` 状态机回归：到点前 upcoming / 到点 ringing 只计一次 / 10 分钟宽限边界 / 已完成 stopped / snooze 重排计数 +1 / 跨天双轨独立触发与完成双停 / 旧版单轨兼容 / upcoming top30 排序 / todayQuest 统计与延期日期边界。
- 新增结构不符隔离、日期与情绪校验、设置白名单、健康握手字段与响应头、CSP / 安全头、畸形 URL、HEAD、`startServer` 端口占用等用例；测试总数 28 → 47。
- 无头 Edge 实测 CSP 下首页正常渲染，无 CSP 拦截日志。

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

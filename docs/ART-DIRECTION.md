# MOSAIC 视觉设计基调

> **一句话：把日程拼成一块块彩砖，深色工作台托住明亮画布。**
> 马赛克不是装饰贴图，而是产品隐喻：每块砖很小、颜色各异，但拼在一起就是完整的生活图景。

![MOSAIC 当前界面](ui-preview.png)

> 五视图总览见 [ui-gallery.png](ui-gallery.png)，单视图原图在 [previews/](previews/)。

本文是 `public/` 界面的设计基线。新增视图、组件或图标时，先对齐这里的色彩、材质、尺度与交互；确实需要突破时，先更新本文，再改代码。

---

## 1. 核心概念

| 关键词 | 含义 | 落到界面 |
|---|---|---|
| **马赛克 / 彩砖** | 圆角小方块是最小视觉单位 | 软件图标、MOSAIC 字标、5 个导航图标、拖拽手柄、底部分隔装饰都由彩色圆角砖拼成 |
| **拼图 / 秩序** | 小块各归其位，拼出整体 | 四象限、日历格、里程碑、统计条：网格清楚、边界克制、信息块可一眼扫读 |
| **深色工作台 + 明亮画布** | 导航是安静的暗面，内容是留白的纸面 | 侧栏 `#1b1e2c` 配淡网格与两处低饱和光晕；主区 `#f6f7fb` 配白色卡片 |
| **克制的活力** | 颜色集中在“砖块”和状态上，不铺满整屏 | 彩砖用高饱和取色；卡片、边框、正文保持中性；同一屏主强调色不超过 3–4 种 |
| **轻量、亲近** | 个人本机工具，不是企业后台 | 圆角、软阴影、短动效（0.15–0.2s）、口语化空状态文案；不用厚重拟物和金属质感 |
| **UI 自解释、文案克制** | 组件自己能说明的，绝不再写文字解释它 | 装饰图形不配音、按钮不解释自己、规则仅出错时提示；状态与进度用短词和数值，不写旁白或说教句 |

整体比例：**约 80% 中性色骨架 + 15% 深色导航 + 5% 彩砖点睛**。彩色永远服务于“这是哪一类信息 / 当前选中了什么”，而不是单纯为了热闹。

### 1.1 文案克制准则：不写多余解释性文字（2026-12-29 定为之后扩展的标准）

**之后所有新增界面、组件、浮层、空状态与功能扩展都必须遵守这一条：界面（UI）自己把话说清楚，不额外配解释性的旁白文字。** 宁可少一行字、让图形和留白说话，也不要用「小贴士 / 说明 / 注解」把界面填满。

1. **装饰与情绪图形不配解说词**：爱心、像素钟、奖杯、彩砖、进度环、光芒等图形本身就传递了情绪（轻松、鼓励、达成），**不要在图形旁边加文字去解释这个比喻**（反例：三颗像素心旁写「不掉血 · 慢慢来」；进度环旁写「这代表你今天的完成进度」）。
2. **按钮不解释自己**：按钮文案直接写动作与对象（「停止」「10 分钟后提醒我」「保存」），**不在按钮下方或卡片底部加操作说明脚注**（反例：「点『停止』或按 Esc 不再响铃 · 绝不自动消失」「点任意表情可放大查看」）。Esc、快捷键等行为照常实现，说明只放在 `title` / `aria-label` 里供悬停与读屏使用，不占可视版面。
3. **规则按需出现，不常驻解释约束**：默认值与上下限通过输入框默认值、`min`/`max` 属性、预设项选中态表达。**不常驻显示**「默认 10 分钟 · 上限 24 小时」「留空按默认 10 分钟」这类规则说明，也不把合法输入换算成另一句话复述一遍（按钮已经是「60 分钟后提醒我」，不要再加一行「即 1 小时 · 15:30 再轻轻叫你」）。**只有用户输入非法或越界时**，才显示一行极短的约束提示（如 `范围 1–1440 分钟`），恢复正常立即 `hidden` 隐藏；越界值显示在按钮上让用户直接看到生效结果。
4. **状态与进度用短词/数值，不写描述句**：能用 `3 / 5`、`提前 10 分钟`、`14:20 响铃`、`未开启`、`还有 1 个` 表达的，不写完整句（反例：「已开启 · 到点轻轻叫你」「今天 5 件小事，第一块拼图等你点亮」「后面还有 1 个提醒排队」）。
5. **游戏正向激励靠美术与点亮反馈，不靠说教或鸡汤**：激励感来自像素造型、饱满色彩、进度砖被点亮、数字增长与干脆的短动效；**不在弹窗里放劝导长句、心灵鸡汤或人生建议**（反例：「提前一点点准备，接下来的你会感谢现在的自己」「这就是到点时你会看到的提醒小窗，不用紧张……」）。次级动作链接用简短动宾短语即可（如「点亮这块拼图」）。
6. **预览态只用一个短标识区分**：预览浮层只在眉题/kicker 处标注 `预览 · PREVIEW`，内部胶囊、数值、文案与正式效果保持一致，不在多处重复贴「预览」标签、也不加「预览模式：不会写入排程……」这类解释句。操作反馈 toast（用户刚做完某个动作后的确认）可以简短保留，但也不附带说教尾巴。

| 场景 | ❌ 反例（多余解释性文字） | ✅ 正例（UI 自解释） |
|---|---|---|
| 像素爱心装饰 | `♥♥♥ 不掉血 · 慢慢来` | 仅 `♥♥♥` 三颗像素心 |
| 稍后提醒标签右侧 | `多少分钟后提醒我   默认 10 分钟 · 上限 24 小时` | 仅 `多少分钟后提醒我`（输入框默认已是 `10`） |
| 稍后提醒合法输入时 | `60 分钟后提醒我` 下方再写 `即 1 小时 · 15:30 再轻轻叫你` | 不显示提示行；越界时才出现 `范围 1–1440 分钟` |
| 闹钟底部 | `轻响只奏 3 轮 · 点「停止」或按 Esc 不再响铃` | 删除该行（按钮「停止」已自明） |
| 今日进度条 | `今日节奏  今天 5 件小事，第一块拼图等你点亮` + 砖块 | `今日点亮  0 / 5` + 点亮砖块 |
| 弹窗预览 | 眉题、胶囊都写「预览」，副文写「这就是你会看到的提醒小窗……」 | 仅眉题 `闹钟预览 · PREVIEW`，其余与正式弹窗一致 |

---

## 2. 色彩系统

### 2.1 中性色（骨架）

| 角色 | 色值 | 用法 |
|---|---|---|
| 主区底色 | `#f6f7fb` | 页面背景 |
| 卡片 / 面板 | `#ffffff` | 所有内容面板、弹窗 |
| 描边 | `#e7e9f0` | 卡片、输入框、次级按钮边框 |
| 主文字 | `#2b2f3a` | 标题、正文 |
| 次文字 | `#8a90a0` | 说明、时间、占位符 |
| 浅底格 | `#fafbfe` | 四象限格、日历格、未激活区域 |
| 侧栏底色 | `#1b1e2c` | 侧栏基底（其上叠加低饱和渐变与网格） |
| 图标底 | `#1f2130` | 品牌图标容器、激活态导航图标容器 |
| 侧栏正文 | `#cfd2e0` / `#b9bfd4` | 侧栏基础文字 / 导航未选中 |
| 侧栏弱文字 | `#7f88a3` | 导航英文小标；hover 时提亮到 `#b5bdd6`，激活时 `#c7c0ff` |
| 侧栏分隔 | `rgba(255,255,255,.08)` | 底部日期区上边线 |

### 2.2 强调色与彩砖色（点睛）

| 色名 | 色值 | 主要落点 |
|---|---|---|
| 主紫 | `#6c5ce7` | 主按钮、激活态、重点时间、品牌砖 |
| 浅紫 | `#a29bfe` | 焦点描边、激活边线、渐变的亮端 |
| 紫底 | `#eee9ff` | 选中日历格、浅色标签底 |
| 珊瑚红 | `#ff6b6b` | 重要且紧急、情绪图标、警示砖 |
| 橙 | `#ffa94d` | 重要不紧急 / 今日图标中心 / 活力砖 |
| 浅橙 | `#ffd6a5` | 今日图标外圈、暖色点缀 |
| 绿 | `#2ecc71` / `#55efc4` | 已完成、统计柱、清新砖 |
| 蓝 | `#4d96ff` / `#74b9ff` | 紧急象限、日历 / 统计砖 |
| 深紫砖 | `#6656d9` → `#a7a0ff` 等图标取色 | MOSAIC 字标的 6 组渐变砖色 |

象限语义色固定，不随主题漂移：**Q1 重要且紧急 `#ff6b6b`、Q2 重要不紧急 `#4d96ff`、Q3 不重要但紧急 `#ffa94d`、Q4 不重要不紧急 `#a8b0bf`**。新增视图若引入新语义，优先复用这套色板，不要另起一套高饱和色。

### 2.3 侧栏的光

侧栏背景为三层叠加（见 `public/style.css` 的 `.sidebar`）：

1. 左上角淡紫光晕：`radial-gradient(120% 45% at 0% 0%, rgba(108,92,231,.24), transparent 62%)`
2. 右下角薄荷微光：`radial-gradient(80% 36% at 100% 100%, rgba(85,239,196,.07), transparent 70%)`
3. 基底 `#1b1e2c`

其上的 `::before` 是 24px × 24px 的极淡网格（白 2.2% 透明线），从上到下渐隐，只在侧栏上半部可感知。**光晕和网格都很轻，不能压过文字；不要增加第三条亮色光晕。**

---

## 3. 字体与字标

- 字体栈：`"Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`，正文 14px / 1.5，主标题 24px / 700，二级标题 15px / 600。
- 导航中文 15px / 600 / 字距 0.08em；导航英文 9px / 700 / 大写 / 字距 0.2em。英文小标是节奏点缀，永远不抢中文主标签。
- 日期、时间等数字保持系统字体的等宽数字观感（现有 `font-variant-numeric: tabular-nums` 用于宽度提示等需要稳定的位置）。
- **品牌字标不是文字排版**：左上角必须使用 `public/brand/mosaic-wordmark.svg`，不得用 `<span>MOSAIC</span>` 加粗替代。

### MOSAIC 字标规格（2026-12-28 加粗紧凑版）

| 项 | 值 |
|---|---|
| 画布 | `159.0 × 32.3`，宽高比约 `4.92:1`（上一版 165.4×37.8 / 4.38:1；旧版 180.8×35.2 / 5.14:1） |
| 字母 | 6 个，M / O / S / A / I / C，全大写，每个为 5 列 × 6 行点阵（上一版为 5×7，偏高） |
| 笔画 | **每一笔至少 2 块砖宽**（不再用单条砖块拼笔画）；M / A 的斜撑、S 的转折也由 2 块以上砖组成 |
| 砖块 | 122 块圆角矩形，单块 `4.4 × 4.8`，`rx=1.2`，横纵缝 `0.5 / 0.7` |
| 字母步距 | `27.0`（字母宽 24.0，字间空隙 `3.0`；比上一版 28.2 / 3.8 更紧凑） |
| 配色 | 逐字母取自软件图标：紫 / 珊瑚红 / 橙 / 绿 / 蓝 / 紫，单块砖保留细微明度变化 |
| 显示尺寸 | 品牌区最大宽度 `112px`（上一版 120px、旧版 160px）；侧栏最窄 216px 时仍留 8px 余量 |
| 容器 | `.brand` 左右 padding 4px，图标与字标间距 12px；字标投影 `drop-shadow(0 2px 6px rgba(0,0,0,.32))` |

**字标规则**：只使用官方 SVG，不拉伸、不旋转、不改宽高比、不换普通字体；若需更大尺寸，整组等比放大。左上角只保留“软件图标 + MOSAIC 字标”，不添加中文副标题或口号。

---

## 4. 图标与马赛克语言

- **软件图标**：源文件 `build/icon.png`，界面内用同内容副本 `public/brand/mosaic-icon.png`。左上角以 `44 × 44`、圆角 `13px` 容器展示；容器带 `#1f2130` 底、1px 白色 10% 细环和 4px 淡紫外环光晕。不要把图标裁切、改色或加圆角以外的蒙版。
- **导航图标**：`public/index.html` 顶部内联 SVG sprite（`.ui-sprite`），5 个 symbol：
  - `ico-today` 太阳：橙色中心 + 暖橙外圈 + 珊瑚红菱形光点
  - `ico-calendar` 日历：珊瑚红 / 橙装订 + 浅紫日历格 + 一格绿色
  - `ico-goals` 靶心：紫 / 浅紫外环 + 珊瑚红靶环 + 橙色靶心
  - `ico-mood` 像素爱心：珊瑚红主体 + 浅橙高光
  - `ico-stats` 柱状图：蓝 / 绿 / 橙三列方块
- 所有导航图标都由圆角矩形（`rect`，`rx` 约 25–30%）拼成，`viewBox="0 0 24 24"`，显示 `23 × 23`；**不使用线性描边图标、不混入 emoji、不做写实渐变**。
- 导航项统一结构：`.nav-item > .nav-icon > svg.nav-ico + .nav-text > .nav-label + .nav-en`；新增视图照抄结构，并补一个同风格的 sprite symbol。图标方块之间允许 1–2px 的呼吸缝，缝太宽会失去“拼在一起”的感觉。
- **功能 sprite `ico-trophy`**（非导航项，不进侧栏）：与导航图标同为 `viewBox="0 0 24 24"` 的圆角砖拼图标，26 块 `rect`（`rx≈0.9`）拼出金橙 `#ffa94d` 杯身 + 浅橙 `#ffd6a5` 高光 + 珊瑚 `#ff6b6b` 点缀。**只用于成就与陈列场景的大图展示**：成就浮层奖牌 `.ach-medal`（60px）、陈列馆详情大奖杯 `.hall-hero-medal`（70px）、陈列馆展台 `.hall-niche`（52–58px）与陈列馆弹层页头徽标 `.hall-head-emblem`（28px）；放在深紫徽章方块或展台砖托上，不单独放大成整页插画，也不用于行内小徽标（行内用 `ico-trophy-pixel`）。别把这个大图标拿去另做小徽标：26 块大小不一的实心砖在 15px 下会糊成一团橙色。
- **功能 sprite `ico-trophy-pixel`**（2026-12-29 重做，非导航项）：里程碑体系的**小奖杯徽标专用**（`.ms-trophy` 行内徽标与 `.goal-trophies` 奖杯架两处使用，`public/app.js` 两处 `<use href="#ico-trophy-pixel"/>`）。采用 **12×12 网格、与 `#ico-bell` 完全一致的统一圆角砖规格**（`1.7×1.7`、pitch 2.0、`rx=.4`、起点 `0.15`，正好占满 24×24），共 **70 块纯金橙三色砖**（主金 `#ffa94d`、高光 `#ffd6a5`、暗金 `#f39c2b`），不混紫绿蓝杂色底座：杯口 8 砖宽 + 两侧外伸 U 形双耳（杯耳与杯身之间留 1 砖宽的孔洞负空间）+ 杯腹内收 + 居中 2 砖细杯柄 + 阶梯底座，15px 下杯耳与杯柄空隙清楚可辨。
- **功能 sprite `ico-medal-ceremony`**（2026-12-29 新增，非导航项）：`.goal-complete-pill`「目标达成」胶囊的**专属隆重勋章**，不与 `.ms-trophy` 混用。同为 `1.7×1.7` 统一圆角砖（共 **80 块**）：上方红金 V 字绶带（珊瑚红 `#ff6b6b` + 浅金 `#ffd6a5` 条纹）收拢成结，下方八角形金奖章（左高光右暗边）嵌一枚奶油色 `#fff6e5` 五角星。胶囊内 svg 放大为 **18px**，胶囊配暖金细描边与浅金光晕，正式庄重。两图标放大对照见 `docs/previews/trophy-pixel.png`。
- **侧栏底部装饰**：日期上方一条 34×6 的五色分段短线（紫 / 红 / 橙 / 薄荷 / 蓝），是调色板的收尾回声，不承担功能；不要放大成横幅。

---

## 5. 侧边栏：深色拼图工作台

侧栏是产品气质的锚点，改版后定为“**深色玻璃工作台**”：不透明暗底 + 两处微弱光晕 + 细网格 + 半透明激活层。

### 5.1 结构与尺寸

- 宽度由 CSS 变量 `--sidebar-width` 驱动（默认 `240px`，范围 **`216–360px`**）；`.sidebar` 同时使用 `width` 和 `flex-basis: var(--sidebar-width)`，**新增布局不得写死侧栏宽度**。
- 侧栏 `position: sticky; top: 0; height: 100vh; z-index: 30`；保留 `z-index: 30`，否则伸出的拖拽手柄会被主区盖住。
- 内边距 `22px 16px 16px`；顶部品牌区下留 22px，再接导航；底部日期区 `margin-top: auto` 沉底，不随导航项增减浮动。
- 导航项：圆角 12px，内边距 `8px 11px 8px 10px`，项间距 6px；图标容器 36×36 / 圆角 10px；激活态左侧有 3px 渐变竖条、淡紫 38% 边框、紫色半透明渐变底和内高光。
- **左下角工具组 `.sidebar-utils`**（2026-12-29 改版）：停靠在日期区正上方（`margin: 0 0 10px`，随日期区一起沉底），内含三个**单列等宽**入口——搜索 `#btn-open-search`（`#ico-search-brick`：石板灰砖圆环 + 顶部浅紫点缀 + 紫砖手柄）、回收站 `#btn-open-trash`（`#ico-trash-brick`：浅珊瑚提手 + 珊瑚盖 + 石板灰桶身）、设置 `#btn-open-settings`（`#ico-settings` 三排滑杆）。三行共用 `.sidebar-settings`：透明底、圆角 12px、内边距 `6px 9px 6px 8px`、32px 图标容器（内联 `<svg><use …/></svg>` 21px）+ 双行小标（14px 半粗 + 9px 大写字距，同导航项），行间距 2px；hover 提亮、`:focus-visible` 淡紫外环。三者都**不带 `data-view`**，不参与视图切换，分别打开搜索浮层、回收站浮层、`#settings-modal` 声音设置浮层（见 6.10）。**不要再把其中两个并排挤成两列小按钮、缩字号或隐藏英文小标**；新增底部入口照抄单列规格，图标用圆角砖拼（不用线性描边）。

### 5.2 可调宽度交互

| 操作 | 行为 |
|---|---|
| 拖动侧栏右缘 | 实时改变宽度，限制在 216–360px；拖动时显示当前像素值提示 |
| 双击手柄 | 恢复默认 240px |
| 聚焦手柄后 `←` / `→` | 每次 ±8px（按住 `Shift` 为 ±24px） |
| `Home` / `End` | 最小 216 / 最大 360 |
| `Enter` | 恢复 240 |
| 持久化 | 写入 `localStorage['mosaic.sidebarWidth']`，刷新后保留；值损坏或越界时回退 / 收敛到合法范围 |

拖拽手柄是 10px 宽的透明热区，右侧伸出 5px；常态只显示 4×48 的五色渐变竖条（透明度 0.28），hover / 聚焦 / 拖动时提亮并伸长到 72px，带淡紫光晕。提示气泡用 `#121522` 底、11px 半粗体、等宽数字，贴着侧栏内缘显示。**所有新增可拖拽边缘都应保留 10px 热区和 `focus-visible` 样式，不能只靠鼠标。**

---

## 6. 内容区：彩砖画布（2026-12-28 统一改版）

左侧深色工作台负责气质，右侧亮色主区负责好用：**白纸般的面板 + 少量彩色砖块作为信息单位**。五视图共用同一套页头、面板、空状态和交互反馈，只通过各自的视图强调色区分气质，不把右侧做成五套互不相干的皮肤。

### 6.1 视图强调色与页头

主区 `.main`：`flex: 1; min-width: 0; padding: 28px 32px; max-width: 1200px`，并设为容器查询容器（`container-type: inline-size; container-name: content`）。每个视图只改自己的局部变量：

| 视图 | `--view-accent` | `--view-accent-2` | `--view-accent-soft` | `--mark-a` / `--mark-b` |
|---|---|---|---|---|
| 今日 | `#ff9f43` | `#ff6b6b` | `#fff1e2` | `#ffa94d` / `#ff6b6b` |
| 日历 | `#4d96ff` | `#6c5ce7` | `#eaf2ff` | `#4d96ff` / `#6c5ce7` |
| 目标 | `#6c5ce7` | `#2ecc71` | `#eee9ff` | `#6c5ce7` / `#a29bfe` |
| 情绪 | `#ff6b6b` | `#ffa94d` | `#ffecec` | `#ff6b6b` / `#ffa94d` |
| 统计 | `#2ecc71` | `#4d96ff` | `#e8f8ef` | `#2ecc71` / `#4d96ff` |

- **页头 `.view-head`**：底距 20px，左 `.view-heading` 为 50×50、圆角 15px 的深色 `.view-emblem`（`#272b45 → #1b1e2c` 渐变 + 视图色 42% 左上光晕 + 视图色 11% 外环光）+ 标题组。图标 30×30，沿用侧栏同一 sprite。
- **页头小标 `.view-kicker`**：`01–05` 编号（视图色）+ 20×2px 渐变短线 + 全大写英文（10px / 700 / 0.18em）。下方 H1 24px / 700、副标题 13px 次文字色。
- **右侧 `.view-tools`**：五色色板 `.view-swatches`（9×9、圆角 3px，固定顺序 紫 `#6c5ce7` / 珊瑚红 `#ff6b6b` / 橙 `#ffa94d` / 绿 `#2ecc71` / 蓝 `#4d96ff`，白玻璃小条内衬）+ 主操作按钮。色板是“整块调色板还在”的回声，不参与交互。
- **面板标题**：`h2` 15px / 600，前置 12×12 圆角 3.5px 的 2×2 棋盘砖（`conic-gradient`，取该视图 `--mark-a / --mark-b`）；`.panel-head` 左右分布、底距 12px。
- **计数 / 英文小标**：`.panel-count` 为视图柔和底 + 视图色文字 + 20% 视图色描边的小胶囊（11px / 600）；完成态 `.is-done` 用绿底绿字 `#1e9e5a`。`.panel-en` 为 9px / 700 / 0.16em 的英文眉题（`BY TYPE` / `BY QUADRANT`）。

### 6.2 共享的彩砖装置

- **面板基座**：白底、1px `#e7e9f0`、圆角 14px、内边距 18px、阴影 `0 4px 20px rgba(40,50,90,.06)`。`.quadrant-panel`、`.timeline-panel`、`.stat-panel`、`.mood-checkin`、`.mood-trend`、`.calendar-panel` 共用；`.goal-card` 与 `.stat-card` 另有自己的网格和内衬，但沿用同一描边、圆角与阴影。
- **五色分段顶条**：上述面板以及 `.goal-card`、`.stat-card` 的 `::before` 统一为左上角（`left: 20px`）72×4px 的五色短线：紫 12px / 珊瑚红 12px / 橙 12px / 绿 12px / 蓝 12px，段间 3px 透明缝，底角圆 4px，透明度 0.92。**新增同层面板时，把选择器加进这条共享规则，不要单独再造一条彩条。**
- **彩色只做单位，不做大底**：小色砖出现在 h2 标记、视图色板、统计四宫格标记、情绪 emoji 底砖、日历事件色条、目标进度环、条形图填充和完成勾选上。卡片正文仍为深色文字，语义浅底最多约 8–15% 混色。
- **空状态**：用 `app.js` 的 `emptyState(text)` 生成 `.empty-state`：居中、次要文字色、13px；上方 `.empty-mosaic` 为 2×2 的 11px 彩砖（依次珊瑚红 / 橙 / 蓝 / 绿，圆角 3.5px，透明度 0.55，微旋 -3°）。紧凑场景用 `.mini`（7px、不旋转、透明度 0.38）。四象限空态使用 `.quad-empty`，保留 `.sr-only` 说明。
- **动效**：悬停只做 1–2px 上浮、语义色 40–55% 描边和很轻的彩色阴影，时长 0.15s；`prefers-reduced-motion` 下统一缩短到 0.01ms。

### 6.3 五个模块的右侧设计

**今日 · 四象限 + 时间线**

- `.today-grid` 为 `1.1fr 1fr`、gap 20px、`align-items: stretch`；两个面板均 `display: flex; flex-direction: column`，高度随较高一侧对齐。
- 四象限 `.quadrant` 为 2×2、gap 10px、`grid-auto-rows: 1fr`。每格 `.quad-cell` 用该象限色：顶部 3px 语义色条、16% 混色描边、165° 的 8% 极浅色渐变到 `#fbfcff`、圆角 12px、min-height 130px。**不整格填色**。每格头部为 `.quad-key`（Q1–Q4 色块，10px / 700）+ 中文名（12px / 600）+ 右侧计数 `.quad-n`。
- 象限内条目 `.quad-item`：白底、圆角 9px、极浅描边、13px；左侧 `.chk` 为 16×16 圆角 5px 的方形勾选砖，完成后绿底白✓、文字划线；右侧 `.tm` 为 `#f4f5fa` 时间胶囊（10.5px 等宽数字），跨天事件加 `.tm-multi` 显示 `剩 N 天` / `今天截止`（`quadTm(e)`）。hover 描边染象限色并上浮 1px。**整行可左键点击**（`data-edit`）打开事件编辑弹窗；`.chk` 仍只切换完成状态，不触发弹窗。Q1 清空后使用 `.quad-empty` 空态。
- 时间线 `.tl-item`：白到 `#fcfdff` 的微渐变、圆角 12px、gap 12px、padding 10px 11px，**左侧 46×42px `.tl-time` 彩色时间砖**（语义色 12% 底 / 22% 边 / 72% 混深字，圆角 11px，12px / 700；当天才开始的跨天事件显示 `HH:mm`，早于今天已开始跨天事件加 `.tl-time-live` 显示「进行中」；未完成且 `end < 此刻` 的事件加 `.is-overdue` 珊瑚红描边 + 浅红底，时间砖改 `.tl-time-overdue`「已超时」并悬停显示截止时间；已完成事件无论原本是开始时间、「进行中」还是「已超时」，一律改为 `.tl-time-done` 薄荷绿底深绿字「已完成」，不降透明度）；排序为「已超时未完成置顶 → 未完成按原序 → 已完成沉底」，勾选完成时立刻重排。中间 `.tl-title` 14px / 600 + `.tl-meta` 11.5px（跨天事件在类型前放 `.tl-dday` 倒计时胶囊：浅暖橙底深橙字 `还有 N 天截止`、剩 ≤1 天加 `.soon` 珊瑚浅底，`今天截止` 同理，悬停 `title` 显示完整截止时间；副行另写 `MM-DD HH:mm 截止`）；右侧 `.tl-side` 内放 22×22 `.tl-done` 完成勾选砖，跨天且截止日在明天的条目另放 `.tl-defer`「延期」短词按钮（白底灰紫边圆角胶囊，11px，`role="button"`，`title="今日不再显示，明天继续显示"`）。完成态标题划线。**整行可左键点击**打开事件编辑弹窗；完成勾选与延期按钮 `stopPropagation` / 委托优先处理不触发弹窗。
- **今日延期（仅当天隐藏）**：跨天事件「延期」调 `POST /api/events/:id/defer { date: todayStr(), deferred: true }`，只把该日期写入 `ev.deferredDates`（不改动 `end` 与提醒轨道，完成标记也不动）。当天 `isDeferredOn(e, today)` 的条目从今日日程与四象限移除，统一收在时间线底部 `.tl-deferred-bar`（`已延期 N` 灰字标签 + 若干 `.tl-def-chip[data-undefer]` 浅紫胶囊「事件名 恢复」），点击恢复即 `deferred: false` 立即回到今日；次日日期变化后自然不在延期日期集合内，正常恢复显示。延期当日不触发提醒（正在响的轨道置 `stopped`，`scheduled` 与 `nextAt` 保留），取消延期且在提醒宽限内可恢复；闹钟浮层今日进度同步排除已延期项。排序为「今日仍在继续的跨天项在前，其余按开始时间」。

**日历 · 月历画布**

- 整块月历收进 `.calendar-panel`（`position: relative`），`.panel-head` 为 `月历` 与 `#cal-count` 月份事件计数（按月份区间相交 `eventStartDay <= monthEnd && eventEndDay >= monthStart` 统计，跨月长事件不漏计）；视图右上 `.cal-nav` 为白玻璃胶囊分段控件（‹ / 今天 / ›），按钮透明底，hover 白底 + 主紫。
- 星期 `.dow` 11px / 700 / 0.08em，周末用暖灰 `#c08a7a`；外层 `.cal-weeks` 纵向排列各周 `.cal-week`（`position: relative`，gap 7px）。每周内 `.cal-week-cells` 为 7 列网格（gap 7px），日期格 `.cal-cell` 圆角 12px、`#fbfcff` 底、极浅描边、`min-height: max(96px, calc(46px + var(--cal-rows, 2) * 22px))`（行高随本周泳道数自适应，行号 `--cal-rows` 由 `.cal-week` 内联提供）；相邻月 `.other` 透明度 0.45。
- 今日格：紫 `--accent` 60% 描边、`#f1eeff → #fbfbff` 微渐变和淡紫外环；日期数字 `.dn` 变成 23×23、圆角 7px 的紫底白字砖，hover 其他日期则显示浅灰底。
- **跨天分段泳道（不跨格）**：每周 `.cal-week-bars` 绝对定位覆盖在日期格数字区下方（`top: 35px`、7 列网格、`column-gap: 7px`、`grid-auto-rows: 19px`、`row-gap: 3px`、`pointer-events: none`，内部按钮 `pointer-events: auto`）。本周与区间相交的所有事件按「跨天优先（跨度长优先）→ 开始时间」排序分配不重叠泳道 `lane`；跨天事件仍占同一泳道，但按天拆成多枚 `.cal-bar.span`，每枚只占自己日期格的一列（`grid-column: c+1`），不再横跨日期格间隙。每枚左右各留 3px、圆角 7px，落在日期卡内部；未到结束日的段加 `.has-next`（右内边距 15px，`::after` 画 4px 半透明折角提示后续），最后一天无折角。色条沿用事件类型色 16–18% 混白底 + 左侧 3px 色砖点 + 11px 单行省略标题；完成加 `.done` 降透明度划线，点击任一天段都打开同一条事件编辑弹窗。成就金色只读条同样按天分段，保留 `ach-goal::after` 扫光。
- **每格最多 3 条泳道与「+N」浮层**：`CAL_MAX_LANES = 3`，第 4 条及以后不占额外行，而是把该列溢出的条数累计成 `.cal-bar-more[data-cal-more="YYYY-MM-DD"]`「+N」（放在 `lane 3` 那一行 `grid-row: visibleLanes + 1`，`+N` 所在格的最底行计数含所有被折叠项）。点 `+N` 打开挂在 `.calendar-panel` 内的绝对定位浮层 `#cal-day-pop.cal-day-pop`（宽 236px、白底圆角 12px、`z-index: 80`、自动夹在面板左右边界内、上方空间不足时翻到锚点上方）：头部 `MM-DD 周X` + `.cdp-close` ×，中间 `.cdp-list` 列当日全部相交事件 `.cdp-item[data-edit]`（含被折叠的单日项，跨天项时间位写「跨天」），底部 `.cdp-add[data-cal-new]`「＋ 新建当日事件」。`Esc`、×、点浮层外或选完一项即关闭。点击日期格空白区域：当日 0 件新建、1 件直接编辑、多件打开当日浮层。
- 底部 `.calendar-foot` 用虚线上边线与月历隔开：`.cal-legend` 为五类事件的小色砖（9×9、圆角 3px）图例。

**目标 · 双列紧凑卡片 + 顶右进度环 + 卡底收口栏**

- `#goal-list` 为双列网格 `repeat(2, minmax(0, 1fr))`、gap 16px、`align-items: start`（卡片保持各自自然高度，不互相拉出内部留白）；容器宽 `≤900px` 时改单列且 `.goal-card` 限宽 `680px`。单张 `.goal-card` 为纵向 flex、padding `16px 18px 14px`、紧凑而不压抑；`.goal-card.long` 用紫 `--goal-tone: #6c5ce7`，`.goal-card.short` 用绿 `#2ecc71`，局部变量 `--goal-tone-2` 与 `--goal-tone-soft` 派生进度环/徽标色。**里程碑只是阶段性结果**：只有最后一步「达成目标」确认完成后（目标字段 `done === true`，接口 `POST /api/goals/:id/achieve`）才加 `.goal-card.complete`：`--goal-tone` 切换为暖金 `#f39c2b`（`--goal-tone-2: #ffd6a5`、`--goal-tone-soft: #fff1df`）。右上角 `.goal-ring` **84×84px** 进度环（`--ring-size: 84px; --ring-inset: 9px`，白内切圆直径 66px）：保留 `conic-gradient(var(--goal-tone) calc(var(--pct) * 1%), #e9ecf5 0)` + 每 30° 白色刻度，内层只放 `.goal-pct`（**22px** / 800，`small` **11px**；`100%` 宽约 46px，内切圆内留 ≥10px 余量），`role="img"` + `aria-label` 标完成度。**百分比只读 `--pct`，不要用图片或 SVG 替掉这个环。**
- 卡头 `.goal-top`：`nowrap` 不换行（左文右环垂直居中、`align-items: center`、gap 14px），左侧 `.goal-heading`（`flex: 1; min-width: 0`）内含顶部 `.goal-topline`（左 `GOAL 01` `.goal-kicker` 8px 2×2 小棋盘 + 9px / 700 / 0.16em，右 `.goal-actions` = `.goal-badge` 短期绿/长期紫胶囊 + ✎ 与像素垃圾桶图标钮 `.icon-btn-svg` 16×16 引用 `#ico-trash-pixel`）、`.goal-title`（16.5px / 700，`margin-top: 5px`，`overflow-wrap: anywhere`）与 `.goal-meta`（横排可换行放 `.goal-deadline` 浅灰小胶囊 + 9×9 色砖与 `.goal-desc` 12.5px 副文本），让左侧信息块纵向高度贴近 84px 大环、不显得环下空；右侧直接放 `.goal-ring`（不再用 `.goal-side` 包裹）。
- 里程碑 `.ms`：紧凑行 `padding: 5px 8px`、gap 1px、行高约 30px；`.milestones` 限高 `209px`（配合加大奖杯后的行高，约容纳 6 行，超出内部细滚动条，防止多里程碑目标撑成超长卡）。18×18、圆角 6px 的 `.chk` 方形勾选砖（`role="checkbox"` + `tabindex="0"`，支持鼠标点击与键盘 `Enter`/`Space` 切换完成，完成绿底白✓、标题划线）；标题与截止日包在 `.ms-open` 按钮内，**左键点击打开里程碑编辑弹窗**。已完成里程碑旁 `.ms-trophy`（**24×24** 圆角 7px 米金砖托 + **17px** `#ico-trophy-pixel`）。**行内不放删除图标**；`.ms-add` 虚线输入框（12.5px、padding `5px 10px`），占位“＋ 添加里程碑”，回车保存。
- **卡底收口栏 `.goal-foot`**（填满卡片右下角、不再留空白区块）：顶部 `1px dashed #e7eaf3` 细分隔线，`margin-top: 11px; padding-top: 11px`、左右两端对齐且可换行。左组 `.goal-foot-info` 横排 `.goal-aside-count`（`done / total 里程碑`）+ 奖杯架 `.goal-trophies`（**24×24** `.goal-trophy`、**17px** svg、圆角 7px，与行内 `.ms-trophy` 同规格，最多 5 枚 + 金色 `+N`，0 座不渲染）+ 仅达成时出现的 `.goal-complete-pill`「目标达成」（专属 **18px `#ico-medal-ceremony` 红金绶带勋章**）；右侧固定放 `.goal-achieve-btn[data-achieve-goal]` 或已达成 `.goal-final-done` 胶囊（均带 `margin-left: auto`，窄卡换行后仍贴右下角，不留空角）。未达成按钮为紫渐变主按钮「达成目标」（`padding: 7px 16px`）；里程碑全亮未达成时卡片加 `.ready`（仅 34% 暖金细描边，按钮变 `#f5a63b → #ef9220` 暖金渐变，仍可随时点击、不写催促文案）；达成后右侧换成 `.goal-foot-end` 横排容器（右对齐可换行、`margin-left: auto`），内放 `.goal-final-done`「日期 · 已达成」胶囊 + 暖金浅底按钮 `.goal-archive-btn[data-archive-goal]`「收录陈列馆」（19px `#ico-trophy-pixel` 双耳金杯，点击调 `POST /api/goals/:id/archive` 收入统计区陈列馆并从 `#goal-list` 移除，详见 6.9）。未达成「达成目标」点击后打开专属二次确认弹窗 `#goal-achieve-modal`（见 6.5）。`#goal-list` 只渲染未收录目标（`!g.archived`）。
- **百分比公式（`goalProgress(g)`）**：把「达成目标」视为第 `total + 1` 步，未达成时 `pct = round(done / (total + 1) * 100)`（例如 4 个里程碑全完成但未点达成 = 80%，0 个里程碑未达成 = 0%，数学上永不到 100%），目标达成后恒为 `100%`；逾期判断 `over` 与镀金 `complete` 均只看 `!achieved` / `achieved`，不看里程碑是否全勾。

**情绪 · 情绪砖 + 打卡条 + 30 天趋势 + 详情浮层**

- 情绪色固定：开心 `#ffa94d`、平静 `#2ecc71`、一般 `#a8b0bf`、难过 `#4d96ff`、生气 `#ff6b6b`、焦虑 `#6c5ce7`，通过 `[data-mood]` 映射到局部 `--mood`，按钮、趋势砖、展开块、详情大砖与选中态共用（`--mood` 回退灰为 `#a8b0bf`）。「其他」默认灰 `#a8b0bf` + ✨；选中额外表情后整条记录仍是 `mood: 'other'`，附带 `extra` id 与 `data-extra` 属性，颜色与文案统一由 `app.js` 顶部的 `EXTRA_MOODS` 维护：`[data-extra]` 配色与 CSS 变量一一对应，**不要在后端或别处硬编码第二份颜色表**。
- `.mood-buttons` 为 6 基础心情胶囊 + 第 7 颗「其他」胶囊（`.mood-btn.mood-other`，默认 ✨、带小箭头 `.mood-caret`，展开时 `.open` 旋转 180°）。每个按钮左侧 34×34 圆角 10px 的 emoji 色砖 `.emo`（情绪色 13% 底），右侧文字 `.mood-label`；选中 `.sel` 时描边染情绪色、外环 3px 同色 14%、emoji 底砖填满情绪色，右上角浮出 18×18 圆角 6px 的 ✓ 徽标。选中某个额外表情后，「其他」胶囊保持选中态并直接换成该表情的 emoji、文案（`其他 · <label>`）与 `--mood` 色。
- **「其他」可选表情托盘 `#mood-extras`**：默认 `hidden`（收起时完全不占高度），点「其他」展开（`aria-expanded` / `aria-controls`），里面是浅色便签板（圆角 14px、`#fbfcff → #f5f7fc` 渐变 + 左上角 9% 橙光、顶部 8px 四色棋盘小砖「更多表情」+ 11px 灰提示「挑一个更贴近此刻的」+ `.mood-extras-grid` 6 个小胶囊 `.mood-btn.extra-btn`）：兴奋 🤩 `#ffa94d`、得意 😎 `#6c5ce7`、心动 🥰 `#ff6b6b`、委屈 🥺 `#4d96ff`、疲惫 😪 `#a8b0bf`、治愈 🌱 `#2ecc71`。小胶囊比主胶囊略紧凑（`28×28` emoji 砖、12.5px 文字、圆角 11px），选中态沿用同一 `.sel` 样式。再点「其他」、点击托盘外或按 `Esc` 收起托盘（Esc 关闭后焦点回到 `.mood-other`）；选中任一额外表情后自动收起托盘并把焦点留在 `.mood-other`。切换离开情绪视图时也会自动收起。趋势小砖 `.trend-emo`、展开小块 `.ftile` 与详情浮层对带 `extra` 的记录显示对应 emoji 和 label（详情大砖通过 `.mood-detail-card[data-extra="…"]` 染色，文案显示「兴奋 / 得意 / …」而非「其他」）。
- `.mood-compose` 将便签输入 `textarea.input`（`flex: 1`、可纵向拉伸、min-height 46px）与「记一笔」主按钮并成一行；容器 `≤700px` 时换行、按钮占满整行。打卡面板**不设便签列表**，记录只进趋势，避免面板过长。
- `.mood-trend-grid` 为 `repeat(auto-fill, minmax(58px, 1fr))`、gap 8px。每格 `.mood-day` 圆角 11px、白底浅描边；上方 `.emos` 一排最多 5 个 `.trend-emo` 小情绪砖（30×30 圆角 9px，`--mood` 13% 底 + 22% 边，hover 上浮并染情绪色阴影），下方 `.dt` 10px 等宽日期。当天超过 5 条时末尾出现 `.trend-more`「+N」小砖（30×30 圆角 9px、`#f0f2f8` 底、可点、hover 染视图强调色）。
- 点「+N」后该 `.mood-day` 加 `.expanded`（`grid-column: 1 / -1` 横跨整行）：隐藏 `.emos`，展开 `.emos-full`（`flex-wrap`，全部 `.ftile` 小砖 + 右侧 `.mood-day-collapse`「收起」按钮）。`.ftile` 为 `--mood` 9% 底 + 22% 边、圆角 12px 的小按钮，内 `.femo` 26px emoji + `.ftime` 10px 等宽时间；hover 上浮染情绪色阴影。点「收起」折叠回 5 个。
- **详情浮层 `.mood-detail`**（点任意情绪砖打开，实现「表情放大 + 时间记录 + 背景虚化」）：全屏 `position: fixed; inset: 0; z-index: 120` 遮罩（`rgba(18,22,38,.5)` + `backdrop-filter: blur(10px) saturate(1.1)`）。中央 `.mood-detail-card` 白底圆角 18px、max-width 560px、顶部 4px 五色砖条，横向布局：左 `.mood-detail-emo` 128×128 圆角 24px 的 `--mood` 渐变 emoji 大砖（76px），右 `.mood-detail-body`（`.mood-detail-label` 22px / 700 情绪名 + `.mood-detail-time` 13px 等宽时间 + `.mood-detail-note` 15px 记录、空记录 `.empty` 斜体占位 + `.mood-detail-del`「删除这条」浅红描边按钮）。右上角 `.mood-detail-close` × 按钮；Esc / 点遮罩 / × 关闭，`body.mood-detail-open` 锁滚动。窄屏 `@media (max-width: 560px)` 改纵向：emoji 砖缩到 96×96、文字换到下方。无记录时趋势区 `emptyState()` 横跨整行。

**统计 · 四色数据卡 + 条纹砖柱**

- `.stat-cards` 为 4 列、gap 16px、底距 20px。四张 `.stat-card` 分别 `tone-violet`（事件总数）/ `tone-green`（完成率）/ `tone-orange`（待办事项）/ `tone-blue`（已规划时长），各自设 `--tone / --tone-2`，卡面叠 9% 色调的右上角径向光。
- 每卡顶部 `.stat-top`：`.stat-mark` 为 2×2 的 7px 小砖（四块分别用 tone / tone-2 与 0.8、0.35 透明度）+ 9px / 700 / 0.16em 英文眉题（`TOTAL` / `COMPLETION` / `PENDING` / `PLANNED`）；下方 `.num` 30px / 700 等宽数字，`.lbl` 12px 次文字色。
- `.stat-panels` 为两列、gap 20px，分别“事件类型分布 BY TYPE”“优先级分布 BY QUADRANT”。`.bar-row`：左侧 `.bar-name` 宽 92px、13px，前有 8×8 圆角 2.5px 色砖；中间 `.bar-track` 高 22px、圆角 8px、`#f0f2f8` 底、padding 3px；填充 `.bar-fill` 只由 JS 写 `width`，颜色取 `--bar-tone`，上面叠 `repeating-linear-gradient(90deg, transparent 0 8px, rgba(255,255,255,.82) 8px 10px)` 的 8px 砖缝；右侧 `.bar-val` 宽 46px、12px、右对齐的“N 项”。
- 无数据时 `.bar-chart` 内用 `emptyState('暂无数据')`；象限无数据时不再画四条 0% 空柱。
- 下方另有全宽 `.hall-panel` 陈列馆预览面板（`.panel-head`：左 `陈列馆` + `.panel-en HALL OF FAME`，右总数胶囊 `#hall-count-pill`「N 座」、暖金字 `.hall-enter-btn#hall-pick-quick`「挑选展示」（无奖杯时隐藏）与紫字按钮 `.hall-enter-btn[data-open-hall="list"]`「进入陈列馆 →」），主体 `#hall-preview` 展示 **4 座**奖杯（默认最近收录 4 座，用户可自选展示哪几座，见 **6.9 节**）。

### 6.4 基础控件仍沿用

- 按钮：圆角 10px、14px、padding `9px 16px`；主按钮紫渐变白字（hover 加深），次按钮白底描边，危险操作浅红底 `#ffeaea` + `#d63031`。按钮里不用彩色马赛克填充。
- 输入框 `.input` 白底、`#e7e9f0` 描边、圆角 9px；`focus` 时主紫描边。目标添加里程碑用虚线样式，情绪打卡输入框嵌在 `.mood-compose` 行内。
- `:focus-visible` 保持 2px 主紫外描边、offset 2px；拖拽手柄与侧栏宽度逻辑不变。

### 6.5 弹窗：彩砖子页（事件 / 目标 / 里程碑）

新建 / 编辑事件与目标的弹窗，以及编辑里程碑的弹窗，是主画布的「子页」，共用同一套五色砖顶条、视图色头图、色板与表单砖点。预览见 `docs/previews/modal-event.png`（新建单日事件：更多选项折叠 + 提醒预设单行）、`docs/previews/modal-event-multi.png`（编辑跨天事件：更多选项自动展开 + 双轨默认折叠）、`docs/previews/modal-event-remind.png`（展开「开始前提醒」轨道）、`docs/previews/modal-event-custom.png`（自定义提前量按需展开）、`docs/previews/modal-goal.png`、`docs/previews/modal-milestone.png`。

- 结构：`.modal-backdrop > .modal.modal-event | .modal.modal-goal`（`role="dialog" aria-modal="true"`，`aria-labelledby` 指向 `#event-modal-title` / `#goal-modal-title` / `#milestone-modal-title`；里程碑弹窗 `#milestone-modal` 复用 `.modal-goal` 的目标紫语义色）。头部 `.modal-head > .modal-heading(.view-emblem.modal-emblem > svg.view-ico + .modal-heading-text(.view-kicker > .kicker-index + .kicker-line + .kicker-en + h3)) + .modal-tools(.view-swatches.modal-swatches + button.modal-close[data-close])`。`#event-modal-kicker` / `#goal-modal-kicker` 随新建 / 编辑在 `NEW EVENT` ↔ `EDIT EVENT`、`NEW GOAL` ↔ `EDIT GOAL` 间切换（`openEventModal()` / `openGoalModal()`）；里程碑弹窗固定 `EDIT MILESTONE`，由 `openMilestoneModal(goalId, milestoneId)` 打开。每个字段 `label` 带 `for`，关闭按钮 `aria-label="关闭"`。
- 语义色：`.modal-event` 取今日橙 `#ff9f43 / #ff6b6b / #fff1e2`（编号 `01`，复用 `#ico-today`）；`.modal-goal` 取目标紫 `#6c5ce7 / #2ecc71 / #eee9ff`（编号 `03`，复用 `#ico-goals`）。两者同时设 `--modal-accent*` 与 `--view-accent*`，emblem、kicker、色板、focus 环用同一组色。
- 外形：`.modal` 560px、圆角 20px、`max-height: 90vh`、flex 列（头 / 脚固定、`.modal-body` 内部滚动）；`.modal::before` 五色砖顶条同 `.panel::before`；入场 `modal-in` 0.2s（`translateY(10px) scale(.98)` → 原位）；背板 `rgba(18,22,38,.46)` + 4px blur。`.modal-head` 用 accent 13% 径向光 + accent-soft 渐变，底部 12% accent 混色分隔线；`.modal-foot` 用 accent 24% 虚线 + accent-soft 渐变，`.modal-actions` 靠右，仍用 `.btn.ghost` + `.btn.primary`（主按钮保持全应用统一紫渐变，不随视图换色）。
- 删除选项：编辑已有事件时，`.modal-foot` 左侧（`margin-right: auto`）出现 `.btn.danger.modal-delete`「删除事件」；新建事件时该按钮 `hidden`。里程碑编辑弹窗同样在脚部左侧放「删除里程碑」。脚部危险按钮 `.modal .modal-delete.btn.danger` 统一精修为浅珊瑚底 `#fff4f4` + `rgba(255,107,107,.28)` 边 + `#e05252` 字（hover `#ffe8e8`），不与主紫按钮争抢视线。点击后不弹浏览器原生 `confirm()`，而是打开统一删除二次确认层 `#delete-confirm-modal`（见下方专条）。`.btn[hidden] { display: none; }` 保证隐藏按钮不占位。
- **删除事件 / 目标 / 里程碑二次确认弹窗 `#delete-confirm-modal`**（`.modal-backdrop.modal-del-backdrop` z-index `150` → `.modal.modal-del` 宽 460px，预览 `docs/previews/modal-delete-{event,goal,milestone}.png`，dsf 1.25 外扩 24px 裁切输出 635px 宽）：复用 `.modal` 彩砖骨架，`--modal-accent / --view-accent` 局部覆写为珊瑚 `#ff6b6b`、副色暖橙 `#ffa94d`，顶部保留五色分段砖，emblem 内嵌专用像素垃圾桶 `#ico-trash-pixel`（75 块圆角小砖 12×12 网格珊瑚红垃圾桶，非导航 symbol；目标卡右上删除钮也改用同一图标的 16px SVG 版本，去掉 emoji 🗑 色差）。kicker 按对象显示 `01 · REMOVE EVENT` / `03 · REMOVE GOAL` / `03 · REMOVE MILESTONE`，标题固定「删除事件 / 删除目标 / 删除里程碑」；正文 `.del-target-box`（浅珊瑚→暖奶油渐变圆角 12px 盒）只放类型英文小标（`EVENT`/`GOAL`/`MILESTONE`）、对象全名 `#delete-confirm-name`（16px / 700，`overflow-wrap:anywhere`）与短信息胶囊 `.del-chip`（事件=起止时间+开启中的提前量，目标=`里程碑 done / total`+`完成 pct%`，里程碑=截止日期+完成状态，不写解释句）；下方 `.del-bricks` 用一排 20×13 小砖表达对象结构（目标按里程碑完成态填色/`.dim` 灰砖，末尾一枚高亮上移的珊瑚砖 `.pick` 代表「要拿走的这块」，无里程碑回退四色砖+`.pick`）。脚部右侧仅 `取消`（`.btn.ghost`）与 `确认删除`（`.btn.del-confirm-btn` 珊瑚红渐变 `#ff7070→#f25555` 白字）。**默认聚焦「取消」**防误按回车；`取消` / `×` / Esc / 点背板均只关闭确认层（不连带关掉下层编辑弹窗）并回焦打开来源按钮，Tab 在 `#delete-confirm-close / #delete-confirm-cancel / #delete-confirm-confirm` 三键内循环（优先级低于到点闹钟、高于其它弹窗）。确认调 `confirmPendingDelete()`：事件 `DELETE /api/events/:id`（并关事件编辑窗、清 `editingEventId`）、目标 `DELETE /api/goals/:id`、里程碑 `DELETE /api/goals/:goalId/milestones/:mid`（并关里程碑编辑窗），成功后 toast「已删除」并 `refresh()`；防重入标志 `deleteConfirmBusy`，接口报错保留确认层并恢复按钮。
- 表单：字段 `label` 前 6×6 圆角砖点（accent）；`.modal .input` 圆角 10px、`#fbfcff` 底、`#e2e5ef` 描边，hover 混入 32% accent，focus 为 accent 描边 + 3px 16% accent 光环；类型下拉改为自绘的 `.select` 彩砖下拉（见 6.6），触发器与选项的 2×2 砖块各自取 `OPTION_COLOR` 语义色（`select.js` 里 `.select-swatch` 用 `var(--opt, var(--accent))`，选项不再被默认 accent 抢值）；重复下拉加 `data-no-option-swatch="true"`，选项为纯文字、触发器保留彩砖。事件两枚 `.check`（v1.8.3 起 `.ev-flags` 为两列等宽 grid、gap 10px，右列整体 `justify-content:flex-end` 与类型下拉底对齐；每枚是 40px 高、圆角 10px 的彩砖开关，原生 input 视觉隐藏、`::before` 画 16px 勾选方砖）勾选后用 `--chip` 染色：重要 `#ff6b6b`、紧急 `#ffa94d`（`:has(input:checked)` 的 10% tint 底 + 55% 边框，`::before` 变 `--chip` 底 + 白色 ✓；`:has(input:focus-visible)` 外环）；全天勾选已从界面移除（旧全天事件编辑时保持原值，新建一律 `false`）；里程碑弹窗用 `.modal-context` 灰底圆角条显示「所属目标」与目标名，完成勾选 chip 用绿色 `--chip: #2ecc71`。
- **重复区（v1.8.3，`repeat.css` / `#ev-repeat-box`）**：与「开始 / 结束」同款的两列字段——左「重复」自绘彩砖下拉（`.select`），右「截止日」`input[type=date]`（`.ev-repeat-until`，同样带砖点 label）；未选重复时截止日列 `.is-off`（`display:none`、控件 disabled），「重复」下拉拉通整行（`.ev-repeat-row:has(.ev-repeat-until.is-off) > div:first-child { flex: 1 1 100% }`），不再留右侧空白。选「每周几」时在字段下方排 7 枚等宽星期砖片（`.ev-repeat-weekdays`，`grid-template-columns: repeat(7, minmax(0, 1fr))`、gap 6px、高 34px，铺满整行）：未选 `#fbfcff` 底 + `#e2e5ef` 边 + `#5b6172` 字，选中态复用 `.remind-chip.active` 同一套暖橙渐变 / `#ffa94d` 边 / `#a85b00` 字；下方 `.ev-repeat-hint` 一行 11.5px 暖棕提示（如「每周三、五」「每月 30 日（当月没有这一天则跳过）」），校验告警用 `.warn`。只有字段名与短提示，不写解释句。
- **事件弹窗渐进披露（v1.8.3 调整）**：一级区依次为标题 / 开始·结束 / 类型（半栏彩砖下拉）+ 重要·紧急（`.ev-flags` 两列等宽 `.check` 砖片，与下拉底对齐、右缘齐平） / 重复（v1.8.3：不重复时整行，选了重复才出现右侧截止日） / 闹钟提醒；其下是一条 `.ev-more-toggle` 虚线圆角条（左「更多选项」+ 三色砖点 `.ev-more-dots`，右 `.ev-more-count` 摘要 + `.ev-more-caret` 箭头，`aria-expanded` / `aria-controls="ev-more-panel"`），展开后的 `.ev-more-panel` **只放地点与描述**（整行、与标题同宽；不再有半栏拼排、类型、勾选或全天）。**新建默认折叠；编辑已有事件且地点 / 描述有内容时自动展开**。折叠时 `.ev-more-count` 仍显示已填项摘要（`地点 · 描述`：有值才计入，空则 `hidden`）；折叠面板时自动收起已打开的彩砖下拉菜单。新建事件的类型继承上次保存的类型（`localStorage['mosaic.lastEventType']`），重要 / 紧急与地点 / 描述清空；全天沿用原事件值，新建为 `false`。弹窗高度：新建默认约 620 CSS px（视口 907 时），展开更多选项约 816（`max-height: 90vh`，`.modal-body` 内约 15px 滚动）；编辑跨天事件含更多选项约 836。
- 事件起止改为跨天（`ev-end` 日期 > `ev-start` 日期）时，`.ev-remind` 内部在单轨道面板 `#ev-remind-single` 与双轨道面板 `#ev-remind-multi`（两张 `.remind-track`：开始前 / 截止前）之间切换（详见 6.8 A）；切模式保留原提醒偏好（单→双带入「开始前」，双→单优先取「开始前」其次「截止前」）。跨天双轨**默认只显示两行轨道摘要**（折叠态弹窗约 836 CSS px，含更多选项展开）；展开一条轨道约 922 CSS px、再展开自定义行约 962 CSS px，常规 1200px+ 视口无需内部滚动。
- **里程碑逐条输入 `.ms-builder`**（新建 / 编辑目标）：不用多行 textarea 一次读一整段，而是「一行一个里程碑」的彩砖清单。每行 `.ms-builder-row` = 28×28 圆角 8px 的 `.ms-idx` 序号砖（按 `nth-child(5n+1…5)` 循环五色）+ 单行 `.input.ms-input`（placeholder `里程碑1` / `里程碑2` …）+ 仅非首行显示的 `.ms-del` ×；底部 `.ms-add` 虚线圆角按钮内嵌彩色 `＋` 小砖（hover 变实线并染目标紫），点击即追加新空行并聚焦，行内 `Enter` 同样追加下一行；删除后自动重排序号，仅剩一行时清空该行而不留空列表。保存时由 `getMsBuilderValues()` 逐条读取、过滤空值，沿用彩砖输入语言，不出现大段纯文本框。
- **达成目标二次确认弹窗 `#goal-achieve-modal`**（`.modal.modal-goal.modal-achieve`，宽 480px，预览 `docs/previews/modal-goal-achieve.png`）：复用目标紫 modal 骨架、五色顶条、`#ico-goals` emblem 与 kicker `03 · FINAL STEP`、标题「达成目标」。**文案只做纯二次确认，绝不带怀疑/质问意味**（不用「你确定吗」「真的要达成吗」「确认后不可撤销」或未完成警告）。正文两块圆角 12px 小卡：上方 `.ga-goal-box` 展示 `GOAL` 小标与目标全名（16px / 700）；下方 `.ga-stage` 用 `.ga-bricks` 画出里程碑进度小砖（24×14，已完成填五色循环 `--ga-c`，未完成 `#e6e9f2` 灰砖，不标红）并在末尾紧跟一枚高亮金色终局砖 `.final`（28×16 + 金色外环光晕），底部 `.ga-meta` 左侧等宽短数值 `里程碑 done / total`、右侧一句肯定短句 `最后一块拼图，就位`。脚部仅 `取消`（`.btn.ghost`）与 `确认达成`（`.btn.primary`，默认聚焦，原生 Enter 即确认）。打开函数 `openGoalAchieveModal(goalId)`，确认 `confirmGoalAchieve()` 调 `POST /api/goals/:id/achieve` 后关窗、`refresh()` 并弹 `celebrateGoal(goalId)`；取消按钮、`×`、Esc、点背板均走 `closeGoalAchieveModal(true)` 并把焦点还给该卡的「达成目标」按钮，`Tab` 在 `#goal-achieve-close` / `#goal-achieve-cancel` / `#goal-achieve-confirm` 间循环。
- 窄屏 `@media (max-width: 560px)`：背板 padding 12px、头 / 脚 padding 18px、emblem 40px、h3 19px；`.modal .row:not(.checks)` 才改单列（`.checks` 也是 `.row`，不能一起竖排，否则三枚 chip 会居中堆叠）；`.modal-foot` 允许换行（`flex-wrap: wrap`），删除按钮靠左、`.modal-actions` 靠右。

### 6.6 彩砖下拉：select 的自绘菜单

事件「类型」与目标「类型」的下拉不再露出浏览器原生外观：原生 `<select class="select-native">` 只保留取值，界面上是 `.select > .select-trigger`（`role="combobox"`，`aria-haspopup="listbox"`，`aria-expanded` / `aria-controls`）与挂在 `body` 下的 `.select-menu`（`role="listbox"`，`position: fixed`，不被 `.modal-body` 滚动裁切）。预览见 `docs/previews/select-menu.png`。

- 触发器：与 `.modal .input` 同款圆角 10px、`#fbfcff` 底、`#e2e5ef` 边、min-height 40px；左 `.select-swatch`（22×22 圆角 7px 砖托，内 2×2 彩砖四格由 `--opt` 与 52% / 72% / 88% 混白得到）+ `.select-value` + 右 `.select-caret`（24×24 圆角 7px 的 accent 10% 淡底 + accent 62% 图标）。hover 描边混 32% `--modal-accent`；聚焦 / 展开时白底 + accent 描边 + 3px 16% accent 光环，箭头旋转 180°、底加深到 18%。
- 菜单：白底、圆角 14px、`1px #e7e9f0`、padding 9px、大阴影、入场 `select-in` 0.14s；顶部 `::before` 48×3px 五色砖条（紫 / 珊瑚红 / 橙 / 绿 / 蓝，各 8px + 2px 缝，左 16px）。
- 选项 `.select-option`：圆角 9px、13.5px，左侧同样的 2×2 彩砖色块 + 文字 + 18×18 圆角 6px 的 ✓ 砖。每个选项按语义给 `--opt`：事件 工作 `#4d96ff` / 学习 `#6c5ce7` / 生活 `#2ecc71` / 健康 `#ff6b6b` / 其他 `#a8b0bf`；目标 长期 `#6c5ce7` / 短期 `#2ecc71`。hover / 键盘高亮用 9% 混色底 + 28% 混色边；选中项 `aria-selected="true"` 用 12% 底 + 42% 边 + 600 字重，✓ 砖填 `--opt` 实色，未选中隐藏 ✓。
- 交互（`public/app.js` 的 `initMosaicSelects()`）：点击 / `ArrowDown` `ArrowUp` `Enter` `Space` 展开；`↑ ↓ Home End` 移动高亮（`aria-activedescendant` 指向当前项），`Enter` / 点击选中并回写原生 select 后派发 `change`，`Esc` / `Tab` / 点击外部 / 页面滚动 / 窗口缩放关闭；支持首字快选。`syncMosaicSelect(id)` 在 `openEventModal()` / `openGoalModal()` 回填时同步触发器显示与选中项。菜单宽度跟随触发器（min-width 取触发器等宽），下方放不下时翻到上方，左右夹在视口内。

### 6.7 成就浮层：里程碑阶段奖杯与目标最终奖杯（2026-12-28 新增，2026-12-29 拆分）

浮层 `#achievement`（结构在 `index.html` 尾部，样式见 `style.css`「里程碑成就浮层」段）有两种明确的触发入口，共用 `showAchievementModal()` 与 `closeAchievement()`，不再互相串用：
- **里程碑阶段成就 `celebrateMilestone(goalId, milestoneId)`**：里程碑从「未完成」变成「完成」时（行内 `.chk` 点击或 `Enter`/`Space`、里程碑编辑弹窗勾选完成保存）。**只在未完成 → 完成这一刻触发**：取消勾选、删除、普通保存编辑、点标题打开弹窗都不触发；即使这次点亮的是最后一个里程碑，也**只弹阶段成就、不再升级成目标达成**。旧的 `goals.json` 没有 `doneAt` 字段也能正常补显奖杯徽标与奖杯架（`title` 退化为「已达成」）。
- **目标最终奖杯 `celebrateGoal(goalId)`**：用户在目标卡点击「达成目标」、在二次确认弹窗点「确认达成」、`POST /api/goals/:id/achieve` 落盘成功且 `refresh()` 后触发，进入 `.is-complete` 目标达成样式。

- 层次与材质：全屏 `position: fixed; inset: 0; z-index: 130` 遮罩（比情绪详情 `120` 高一层，`rgba(16,20,36,.58)` + `blur(12px)` 虚化，`body.achievement-open` 锁滚动）。中央 `.ach-card` 白底圆角 24px、max-width `392px`、顶部 5px 五色砖通栏 `.ach-topline`、顶部暖金径向微光、入场 `achPop` 0.38s 回弹；右上角 30×30 圆角 9px 的 `.ach-close` × 按钮。
- 奖杯主视觉 `.ach-emblem`（132×132）：底层 `.ach-rays` 为 `repeating-conic-gradient` 金色扇形光芒（径向遮罩淡出、18s 缓慢自转），中层 `.ach-medal` 为 96×96、圆角 28px 的**深紫黑徽章方块**（`#343a5c → #1b1e2c` 径向渐变，呼应深色侧栏工作台 + 5px 白环与 1px 金环 + 柔和落影，内嵌 60px `#ico-trophy` 马赛克奖杯），弹出时 `achMedal` 0.55s 旋转落位；外圈三颗圆角小方砖 `.ach-spark`（珊瑚 / 蓝 / 绿）轻闪。
- 信息层级（里程碑阶段态）：`.ach-eyebrow` 金色棋盘小标 `成就解锁 · ACHIEVEMENT UNLOCKED` → `.ach-label` 金色胶囊 `里程碑达成` → `.ach-title` 23px / 700（里程碑标题）→ `.ach-sub` 13px 灰（`来自目标「…」`）→ `.ach-progress` 浅灰圆角面板（里程碑进度砖排 `.ach-bricks`：每座里程碑一枚 20×12 小砖，已达成填金橙渐变，未达成 `#e6e9f2` + 等宽数字进度 `done / total 里程碑已达成`）→ 全宽主按钮 `#ach-ok`「继续前进」。
- **目标达成态 `.achievement.is-complete`**：只在 `celebrateGoal()` 触发——卡片顶部径向金光更浓、光芒与奖牌金环更亮、眉题 `目标达成 · GOAL COMPLETE`、胶囊 `目标达成`、主标题显示**目标名**、副标题 `完成度 100%`、进度砖排在里程碑小砖末尾追加一枚紫渐变终局砖 `.ach-bricks i.final-goal`、主按钮「收下这座奖杯」。全程不需要另做一套弹窗，只切 `.is-complete` 与文案。
- **彩砖纸屑 `.ach-confetti`**：遮罩内绝对定位层（`pointer-events: none`），每次弹出重新生成 28 片 6–13px 圆角 30% 的小彩砖（五色 + `#ffd6a5` / `#a29bfe`），随机横向起点、漂移、旋转、延迟与 2.3–3.9s 下落时长（`achFall`），`forwards` 结束后留在屏外且透明；关闭浮层时立即清空 DOM，不留残片。
- **游戏得分式轻音效**（`playAchievementSfx(complete)`，Web Audio 合成、无音频文件）：里程碑达成传 `false` = 2 音轻快上行（`E5 659.25Hz` → `A5 880Hz`），目标达成传 `true` = 4 音上行（`C5 → E5 → G5 → C6`）+ 尾和弦 `[C5, E5, G5]`，约 0.65s。triangle 主音 + 18% sine 泛音，经 `master.gain=0.075` 与 `lowpass 2400Hz / Q=.5` 柔化，音量低、不突兀；分别在 `celebrateMilestone()` 与 `celebrateGoal()` 中固定调用，开关存 `localStorage['mosaic.achievementSound']`（默认开），与闹钟 8-bit 轻响彼此独立。
- **仪式感要有节制**：整体仍遵守「亮画布 + 深色托底 + 彩砖点睛」——大面积仍是白卡与浅灰底，金橙只集中在奖杯、光芒、胶囊和点亮的小砖上；不引入金属渐变或写实插画。全局 `prefers-reduced-motion: reduce` 规则已把所有动画缩到 0.01ms。
- **键盘与关闭路径**：`role="dialog" aria-modal="true" aria-labelledby="ach-title" aria-describedby="ach-sub"`。打开时聚焦 `#ach-ok`；`Tab` / `Shift+Tab` 只在 `#ach-close` 与 `#ach-ok` 之间循环；`Esc`、× 按钮、点击卡片外遮罩、点主按钮、或 6.5s 自动关闭，任一方式都会清纸屑、清定时器并**把焦点还给触发来源**（里程碑态回到该里程碑行内 `.chk` 或 `.ms-open`；目标达成态因「达成目标」按钮已替换为「已达成」胶囊，焦点回到该卡 `[data-edit-goal]` 编辑按钮），避免键盘用户丢失位置。窄屏 `@media (max-width: 480px)` 卡片 padding 收窄、圆角 20px、徽章缩到 80×80 / 图标 50px、标题 20px。

### 6.8 像素闹钟提醒：事件提醒卡片 + 像素闹钟弹窗（2026-12-29 新增，文案按 1.1 准则精简）

为「可选日程提醒」设计的一套专属像素语言：新建/编辑事件里的提醒选项是干净的暖金小卡，到点弹出的闹钟浮层则是一台**深紫像素街机小闹钟**——强调马赛克像素颗粒与点亮进度带来的正向激励，**界面不写解释性旁白**（严格遵循 1.1「文案克制准则」）。预览见 `docs/previews/modal-event.png`（单日提醒卡展开态）、`docs/previews/modal-event-multi.png`（跨天双轨折叠态）、`docs/previews/modal-event-remind.png`（开始前轨道展开态）、`docs/previews/modal-event-custom.png`（自定义行展开态）、`docs/previews/modal-alarm.png`（像素闹钟卡片裁切）。

#### A. 事件编辑弹窗内的提醒卡 `.ev-remind`（`#ev-remind`）

- 独立成卡，**不塞进 `.checks` 勾选行**：放在勾选 chip 下方，圆角 12px、padding `10px 13px`、暖奶油渐变底 `#fffaf3 → #fff7ef` + `rgba(255,159,67,.28)` 描边（取今日橙语义色，保持「亮画布 + 彩色点睛」）。`.is-on` 时底色更暖、描边 58%、加 10% 橙软影。
- 头部 `.ev-remind-head`：左侧 `22px` 像素小铃 `#ico-bell`（非导航功能 sprite symbol）+ 标题「闹钟提醒」+ 副行 `.ev-remind-sub`（短状态汇总：全关 `未开启`；单轨 `提前10分` / `提前1小时` / `提前2小时15分`（`formatTrackSub()` 紧凑写法）或 `准时提醒`；跨天双轨合并显示如 `开始 提前1小时 · 截止 提前24小时`，只开一条则只显示对应那半句）；右侧 `.pixel-switch#ev-remind-enabled`（`role="switch"`、`aria-checked`、`aria-label`），轨道 `44×24`、圆角 8px，滑块 `18×18` 圆角 6px 带两条像素高光条，开启时轨道变 `#ff9f43 → #ff6b6b` 渐变、滑块右移 20px。**默认关闭**；跨天时主开关任一开则全关、全关则开启「开始前提醒」。
- **单轨展开体 `#ev-remind-single`**（非跨天，或跨天面板内未用部分，`hidden` 控制）：放在 `#ev-remind-body` 内（单日展开 `#ev-remind-body` 随开关开合），含 `.remind-presets`（8 枚单行预设）、按需展开的 `.remind-custom` 与 `.remind-foot`（摘要 + 「自定义…」切换 + 预览），控件 id 前缀 `ev-remind`（`#ev-remind-hours` / `#ev-remind-mins` / `#ev-remind-summary` / `#ev-remind-preview`）；`.remind-custom` 默认 `hidden`。
  - `.remind-presets`：**8 列单行**网格 8 枚 `.remind-chip[data-lead]`：`data-lead` 依次为 `0 / 5 / 10 / 30 / 60 / 120 / 1440 / 4320`，纯文字短标签「准时 / 5分 / 10分 / 30分 / 1小时 / 2小时 / 24小时 / 72小时」（不再带「提前」前缀与「0分」），首枚 **0min（准时）**、末枚最高 **72h**（4320 分钟），开启默认选中 `10` 分钟；选中项 `.active`（`aria-pressed`）为 `#fff0db → #ffe3c5` 底 + `#ffa94d` 边 + `#a85b00` 字；自定义值不在 8 个预设内时无高亮。
  - `.remind-custom`：自定义「N 小时（0–72）+ N 分钟（0–59）」（58px 宽居中数字框，tabular-nums），**默认 `hidden`**，由 `.remind-custom-toggle[data-custom-track]`（「自定义…」↔「收起自定义」，`aria-expanded`）按需展开；已删 `.remind-range` 常驻说明（上限靠输入框 `min/max` 与非法时摘要短提示）；输入即夹取/归一（超 4320 分钟封顶 72h、负数归 0）；打开带非预设提前量的事件时自动展开并回填该值；选回任一预设后自动收起；自定义展开状态按轨（single/start/due）独立记忆。
  - `.remind-foot`：左 summary 只显示响铃时间（如 `今天 14:20 响铃`）或极简状态词（`上限 72 小时` / `待设开始时间` / `待设截止时间` / `保存后立即响铃` / `事件已开始 · 不提醒` / `截止时间已过 · 不提醒`，特殊状态加 `.warn` 橙字），**不重复复述提前量**；右 `.remind-preview-btn`「预览闹钟」。
- **跨天双轨展开体 `#ev-remind-multi`**（`isMultiDayForm()` 为真时 `hidden` 与单轨面板互斥切换）：内嵌两张独立白底小卡 `.remind-track#ev-remind-track-start` 与 `.remind-track#ev-remind-track-due`（`#ev-remind-body` 在跨天模式保持展开作容器，两张 `.remind-track` 各自控 `.rt-body` 折叠与 `.is-on` 高亮）。每张子卡 `.rt-head` = 11px 方形色砖 `.rt-dot`（开始轨道紫 `#6c5ce7` `.rt-dot-start`，截止轨道珊瑚红 `#ff6b6b` `.rt-dot-due`）+ `.rt-heading`（`<button class="rt-toggle">`：标题「开始前提醒」/「截止前提醒」+ `.rt-sub` 副行短状态 `未开启` / `提前1小时` / `提前2小时30分` / `准时` + 旋转箭头，`aria-expanded` / `aria-controls`）+ 子卡专属 `.pixel-switch`（`#ev-start-remind-enabled` / `#ev-due-remind-enabled`）。**两轨默认折叠，只显示摘要行**（打开事件时 `remindOpenTrack=null`）；点标题行：该轨未开启 → 开启并展开；已开启 → 折叠/展开，手风琴同一时间只展开一条（`setRemindTrackOpen()` / `remindOpenTrack`）；打开某轨开关也会展开该轨并收起另一轨，关闭开关则收起该轨；跨天主开关关闭 → 两轨全关收起，开启 → 只开开始轨并展开；单日切跨天时原单轨偏好带入「开始前」并展开。展开 `.rt-body` 复用同一套 8 列单行 `.remind-presets`（默认提前量分别为 10 分与 60 分）/ 按需展开的 `.remind-custom`（id 前缀 `ev-start-remind` / `ev-due-remind`，自定义展开状态按轨独立记忆）/ `.remind-foot`（摘要按各自基准算：开始轨以 `ev-start` 减提前量，截止轨以 `ev-end` 减提前量；预览按钮 `[data-preview-track="start"|"due"]` 各自预览对应轨道的闹钟效果）。
- 预览按钮 `[data-preview-track]`（含单轨 `#ev-remind-preview`）：打开预览态闹钟浮层（眉题 `闹钟预览 · PREVIEW`），**不写服务端、不改表单**，Esc / × /「停止」只关预览返回编辑弹窗。
- 四象限条目与今日时间线条目仅对「已开启且排程中/响铃中」的事件显示轻提醒小标（`isReminderArmed(e)` 守卫，停止/完成/过期不显示；跨天任一轨道有效即算开启，时间线 `.tl-remind` 在两轨道同时开启时显示 `2 个闹钟`）。

#### B. 像素闹钟浮层 `#alarm-modal`（`.alarm-layer`）

- 骨架：`#alarm-modal.alarm-layer[role="dialog" aria-modal="true" aria-labelledby="alarm-title" aria-describedby="alarm-meta"] > .alarm-card`（配 `#ico-clock-pixel` 非导航功能 sprite，64×64 viewBox、16×16 格像素块、`shape-rendering="crispEdges"`，显示 64×64 CSS px 保证整数像素缩放）。**绝不自动关闭**：不设自动关闭计时器，只响应用户明确动作（「停止」/「N 分钟后提醒我」/「点亮这块拼图」/ Esc / ×）。**不设底部说明行 `.alarm-tip`**（已按 1.1 准则删除）。
- 层次与遮罩：`position: fixed; inset: 0; z-index: 400`（高于成就浮层 `130`、情绪详情 `120` 与弹窗，低于 toast `500`），遮罩 `rgba(16,20,36,.60)` + 24px 间距像素圆点底纹 + `blur(12px)` 毛玻璃，`body.alarm-open` 锁页面滚动。`.alarm-card` 宽 `428px`、`max-height: calc(100vh - 36px)`（内部可纵向滚动，窄屏/矮屏绝不超屏）、圆角 24px、白底顶部暖金径向微光、顶部左上角 5 段马赛克砖顶条 `.alarm-topline`（`position:absolute; left:24px; top:0; width:72px; height:4px; border-radius:0 0 4px 4px`，与 `.modal::before` / 彩砖面板完全同源的五色 12px 砖 + 3px 缝渐变，`opacity:.92`，不随卡片内滚动悬盖、不占布局高度）、入场复用 `achPop` 0.36s。**禁止改回全宽通栏连续渐变或 `position:sticky` 顶条**：托盘常驻时的独立置顶悬浮窗 `public/alarm.html`（416px 内容宽、圆角 22px，且 `.alarm-card` 设 `overflow:visible !important` 以露出柔和阴影）会让全宽直角彩条溢出卡片 22px 圆角弧外；独立窗预览见 `docs/previews/tray-alarm-popup.png`（`alarm-topline` 距卡外框 `dx=25 / dy=1` 即相对内盒 `24/0`，两端完全落在圆角弧内）。
- 头部 `.alarm-head`：左侧金色棋盘格圆点 + kicker「时光补给 · TIME CHECKPOINT」（预览态仅这里切为「闹钟预览 · PREVIEW」，其余正文与正式一致），右侧 `.alarm-sound-btn`「轻响开/关」（三根像素音柱 `steps(2)` 跳动，`aria-pressed` 记忆到 `localStorage['mosaic.alarmSound']`）+ `.alarm-close` ×（30×30，行为同「停止」，快捷键说明只写 `title`）。
- **像素舞台 `.alarm-stage`**（整体 `aria-hidden="true"`，纯视觉表达情绪，不配音）：深紫蓝游戏面板 `#1e2233`（10px 像素网格点底纹 + `#373f65` 顶部径向光），圆角 20px，外裹 4px 白环 + 1px 金环，呼应成就浮层的「深底奖牌」质感：
  - 顶行 `.alarm-quest-top`：`PIXEL TIME` 金框小胶囊 + 右侧**纯图形**的三颗 `2px` 像素心 `.px-heart`（14×12，`box-shadow` 画像素点阵，间距 8px，**旁边不带任何文字**）。
  - 中央 64×64 像素闹钟 `.alarm-clock-svg`（暖金铃耳、深紫外框 `#4834d4`、奶白表盘、橙色指针），两侧橙/珊瑚声波条 `.alarm-wave`（`.72s steps(2,end)` 与闹钟 `pixelClockRing` 同步摆动），两侧点缀 CSS 像素音符 `.px-note` 与十字星 `.px-spark`（`steps(2)` 呼吸，全程无平滑插值的像素感）。
- 文案与点亮激励（全部短词/数值）：`.alarm-pill`（单轨为「提前 N 分钟」/「准时提醒」；开始轨道为「开始前 N 分钟」/「开始准时提醒」；截止轨道为「截止前 N 分钟」/「截止时间到」；非预览稍后提醒时为「稍后提醒」）+ 多提醒排队胶囊 `.alarm-queue-pill`（淡紫底，仅显示 `还有 N 个`）→ `.alarm-title` 22px/700（最多 2 行）→ `.alarm-meta` 时间砖 chip（开始轨显示 `开始 [MM-DD ]HH:mm`、截止轨显示 `截止 [MM-DD ]HH:mm`）+ 类型色 chip + 地点（**无 `.alarm-sub` 心灵鸡汤副文案行**，已删除）。下方 `.alarm-quest` 浅灰面板：左侧 `今日点亮` 标签 + 等宽数字 `done / total`（如 `3 / 5`），右侧暖金进度小砖 `.alarm-quest-bricks`（已完成实心橙渐变、下一块 `.next` 橙框呼吸）——纯数值与小砖点亮承载激励。队列项以 `reminderKey`（跨天为 `id:start` / `id:due`，单轨为 `id`）区分，「停止」与「稍后提醒」携带 `track` 只作用于触发的那一轨道。
- 稍后提醒盒 `.alarm-snooze-box`：奶油底 `#fffbf5` + `#ffe3c2` 边，标题只有「多少分钟后提醒我」（**右侧不再放「默认 10 分钟 · 上限 24 小时」说明**）；6 枚预设 `.snooze-chip`（`5 / 10 / 15 / 30 / 60 / 120` 分钟，宽屏一行 6 列）+ `.snooze-stepper`（`−` / 数字输入 `#alarm-snooze-min`（`min=1 max=1440`）/ `+`，步进 5 分钟，范围 **1–1440** 分钟，默认 10）。`#alarm-snooze-hint` **平时保持 `hidden`**（合法或留空都不显示换算/默认说明），仅在输入非法（0、负数、>1440、小数、非数字）时显示短句 `范围 1–1440 分钟` 并红框提示，提交时按夹取值（空值按默认 10 分钟）执行。
- **主操作区 `.alarm-actions`（严格两个并排按钮）**：左 `#alarm-stop-btn`「**停止**」（`flex: 1`，冷静白底灰边）+ 右 `#alarm-snooze-btn`「**N 分钟后提醒我**」（`flex: 1.65`，全应用统一主紫渐变 `.btn.primary`，实时随输入更新文案，1440 分钟长文案不截断不换行）。下方次级文字按钮 `.alarm-done-link`「**点亮这块拼图**」（绿色小砖点 + 绿字，预览态隐藏），点后标记事件完成并结束提醒。
- **音效、队列与防打断**：
  - 音效为 Web Audio 合成的柔和 8-bit 琶音，**只奏 3 轮即停**，不循环轰炸；切到「轻响关」立即静音且记忆偏好。
  - 多个提醒同时到点进入前端队列 `alarmQueue` 逐个弹出（当前浮层不被后来者顶掉）；服务端 `/api/reminders` 持久化 `ringing` 状态，刷新页面也不丢提醒。前端每 **5s** 轮询一次 `checkReminders()`（Electron `backgroundThrottling: false` 保证后台定时器不被冻结）；`main.js` 的 `startReminderBridge()` 每 10s 检查一次，仅在主窗口最小化/隐藏/未聚焦时发一条 `silent: true` 的原生系统通知，点击通知唤起主窗口并回到像素闹钟。
  - 轮询更新 `currentAlarm.data` 时**绝不重置用户正在输入的分钟框**，也不重播音效。
- **键盘与焦点**：打开时**默认聚焦 `#alarm-snooze-btn`**（温和默认：不小心按回车也只是 10 分钟后再提醒，不会一键关掉提醒）；`Tab` / `Shift+Tab` 在所有可见可点控件内循环；**Esc 等价于「停止」**（预览态等价于「关闭预览返回编辑」）；非预览态不提供点击遮罩关闭（防止手滑误关闹钟），预览态也不允许误操作写入服务端；关闭后焦点交还打开前的元素（若来自事件编辑预览则回到预览按钮）。
- **窄屏与矮屏**：`@media (max-width: 560px)` 提醒预设 4→2 列、隐藏右侧范围小字；闹钟层 padding 12px、卡片圆角 20px `max-height: calc(100vh - 24px)`、标题 20px、6 枚预设缩小字号仍保持单行、主按钮 13.5px。`@media (max-height: 760px) and (min-width: 561px)` 矮屏压缩舞台边距与像素钟尺寸（64→56px）。全局 `prefers-reduced-motion: reduce` 自动关闭像素动画。

### 6.9 陈列馆：目标收录与全馆 / 成就详情二级页（2026-12-29 新增）

- **收录语义**：后端 `goals.json` 增加 `archived`（布尔）与 `archivedAt`（ISO UTC 时间串，只在首次收录时写入）。`POST /api/goals/:id/archive` 默认收录，传 `{"archived": false}` 移回；**只对 `done: true` 的目标允许收录**（否则 400）。收录与移回都不改变 `done` / `achievedAt` 与里程碑 `doneAt`。
- **目标页入口与收录按钮**：
  - `#view-goals` 页头 `.view-tools` 在「＋ 新建目标」左侧放 `.btn.hall-entry-btn#btn-open-hall-goals[data-open-hall="list"]`（浅紫金调浅底胶囊 + 20px `#ico-trophy-pixel` 双耳金杯 +「陈列馆」+ 收录数胶囊 `#goals-hall-count`，为 0 时 `hidden`）。`#goal-list` 只渲染 `!g.archived` 的目标。
  - 已达成目标卡（`.goal-card.complete`）右下角 `.goal-foot-end` 内并排放 `.goal-final-done`（本地完成日期 +「已达成」，UTC 时间串必须用 `fmtStamp()` 转本地，不能直接 slice 字符串）与 `.goal-archive-btn[data-archive-goal]`（浅金底 `#fffaf0`、暖金描边、深金文字 `#9c5a08`、19px `#ico-trophy-pixel` +「收录陈列馆」，hover 上浮变深金渐变）。点击后走 `POST .../archive` → 刷新视图 → toast「已收录进陈列馆」→ 焦点回目标页 `#btn-open-hall-goals`。
- **统计区陈列馆预览（只露 4 座，可自选）**：`#hall-panel.hall-panel` 为全宽 `.panel`（保留 `.panel::before` 五段砖顶条，不另加第二条彩条），`.hall-preview-grid` 固定 **4 列**等宽网格（不足 4 座时按实际数量排，仍保持每格 1/4 宽），展示内容统一由 `featuredHallGoals()` 决定：默认（`settings.hallFeatured` 为空数组 `[]`）取按收录时间（`archivedAt || achievedAt`）倒序的前 **4 座**；用户自选后（`settings.hallFeatured` 存 1–4 个已收录目标 ID）按**用户挑选顺序**展示这 1–4 座（被移回目标区或删除的 ID 由后端自动从 `hallFeatured` 剔除，若前端发现全部失效则兜底回退最近 4 座）。无收录时用 `emptyState()` 且 `.panel::before` 仍完整显示。`hall-preview` 只负责预览，**预览卡本身永远不带挑选角标，点它仍打开成就详情**；点「挑选展示」或「进入陈列馆 →」进入全馆/挑选（不要用 native `<dialog>`）。
- **自选展示的 4 座奖杯（挑选模式 `hallState.picking`）**：持久化在 `settings.json` 的 `hallFeatured: string[]`（`DEFAULT_SETTINGS` 默认 `[]`；`PUT /api/settings` 对 `hallFeatured` 单独清洗：只保留字符串、去重、必须是 `store.goals` 里 `archived===true` 的 ID、截断到最多 **4 个**；空数组语义固定为「自动最近 4 座」，所以自选态**最少保留 1 座**）。
  - **两个入口**：统计页预览头部 `#hall-pick-quick`「挑选展示」（点击直接 `openHallModal('list', null, btn, { picking: true })` 进入挑选态）与全馆列表态头部 `#hall-pick-btn`（文案随状态切换「挑选展示」/「完成」，激活时加 `.is-active` 暖金渐变；标题 `#hall-title` 同步切为「挑选奖杯」或代码内「挑选展示奖杯」）。进入挑选态时 `pickedIds` 初始化为当前预览的奖杯 ID。
  - **挑选交互与视觉**：挑选态在 `#hall-grid` 上方显示 `#hall-pick-bar`（浅奶油渐变盒：左侧 4 枚点亮小砖 `.hall-pick-slots i.on` + 短词计数 `#hall-pick-count`「已选 N / 4」，右侧「恢复最近 4 座」`#hall-pick-reset`——点击将 `hallFeatured` 重置为 `[]` 并 toast「已恢复最近 4 座」）。网格中的卡片改用 `data-hall-pick`（不再带 `data-hall-detail`），右上角浮 `.hall-pick-badge`（未选中为虚线灰框 `+`，选中 `.is-picked` 为暖金渐变底白字序号 `1`–`4`）+ 暖金描边卡片高亮。点击卡片立即切换选中并**乐观更新**后台统计页预览 + 异步 `PUT /api/settings { hallFeatured }` 落盘（用递增序号 `hallPickSeq` 丢弃过期响应；失败回滚重新 `loadAll` 并 toast）。满 4 座再选第 5 座 toast「最多展示 4 座，先取消一座」；只剩 1 座再取消 toast「至少保留 1 座展示奖杯」。
  - **键盘与模式退出**：点「完成」退出挑选态回到普通列表（`data-hall-detail` 恢复正常查看详情）；挑选态按 **Esc 只退出挑选态而不关闭全馆**，再按一次 Esc 才关闭全馆；打开挑选模式默认聚焦 `#hall-pick-btn`。全馆角标序号顺序即统计页从左到右的展示顺序。
- **奖杯展台单元 `.hall-trophy`（预览与全馆共用）**：可点 `<button>`（透明底、整卡 `:focus-visible` 深金外环），上方 **84×84 深紫圆角展台 `.hall-niche`**（`#252940 → #171a28` 渐变 + 2px 暖金内环 `rgba(255,196,69,.32)` + 底部金色砖底座线 `::after`，内放 **52px** `#ico-trophy`；hover 转暖金渐变底、奖杯放大到 1.06 倍），下方 `.hall-trophy-name`（13.5px/700 主色单行省略，`title` 放全名）+ `.hall-trophy-date`（11.5px 暖灰等宽数字 `YYYY-MM-DD`）。**不堆「100%」「已达成」重复胶囊**，金色展台与日期本身表达成就（遵循 1.1 文案克制）。
- **全馆与成就详情二级页浮层 `#hall-modal.hall-overlay`**（`position: fixed` 全屏遮罩、`z-index: 160`（高于普通弹窗 100 与删除确认 150，低于像素闹钟提醒 400）、`background: rgba(16,20,36,.56)` + `blur(12px)`）：中央 `.hall-page`（宽 **920px**、暖金径向光白底、圆角 **24px**、`overflow: hidden`、最大高度 `calc(100vh - 48px)`，内容区内部滚动），顶部 `.hall-topline` 用 `position:absolute; left:24px; top:0` 的 **72×4 五段 12px+3px 缝砖**（与 `.modal` / `.alarm-topline` 同规格，禁止通栏平滑渐变）。页头 `.hall-page-head`：左 `.hall-page-heading` 含 44×44 深紫底徽标 `.hall-head-emblem`（内 28px `#ico-trophy`）+ 金棕字距眉题 `HALL OF FAME` + 20px 标题 `#hall-title`（全馆为「陈列馆」、详情为「成就详情」），右侧全馆模式显示金框胶囊 `#hall-total-pill`「N 座」、挑选按钮 `#hall-pick-btn`「挑选展示」，以及深紫描边方形关闭钮 `#hall-close`（24×24 线性叉）。
  - **全馆列表视图 `#hall-view-list`**：`#hall-grid` 为 **4 列**网格（间距 16px），展示**全部**已收录奖杯（不截断），点任意奖杯在同一弹层内切到成就详情（不叠第二层浮层）。
  - **成就详情视图 `#hall-view-detail`**（参照游戏成就卡排版，`.hall-ach-card` 宽 560px、圆角 20px、暖灰细边 + 柔和投影）：
    - 顶部 `.hall-detail-bar`：左暖金描边按钮 `#hall-back`「← 全部奖杯」，中间等宽小字 `#hall-pos`「`序号 / 总数`」（按全馆顺序），右侧紫边白底胶囊 `#hall-restore`「移回目标区」（点击取消 `archived`、关浮层、切到目标视图并聚焦该目标卡，toast「已移回目标区」）。
    - 中央成就舞台 `.hall-hero`：浅紫金径向光背景（复用 `.ach-rays` 细线与 3 颗像素十字星 `.ach-spark` 装饰，不另配音效/旁白）上放 **112×112** 深紫圆角奖章框 `.hall-hero-medal`（内 **70px** `#ico-trophy`），下方金色描边胶囊 `.hall-ach-pill`「目标达成 · 100%」+ 居中 21px/700 目标标题 `.hall-detail-title`。
    - 底部完成记录列表 `.hall-record-list`（最大高 256px 内部滚动）：表头左「完成记录」右等宽「里程碑 done / total」；首行 `.is-goal` 浅金底配 `#ico-medal-ceremony` 勋章显示目标标题与 `achievedAt`（精确到分钟 `YYYY-MM-DD HH:mm`），其后逐行列出全部里程碑（完成的配 `#ico-trophy-pixel` 小金杯，未完成的用灰砖点），右侧等宽时间 `doneAt`（缺失的历史数据写「已达成」）或未完写「未完成」，整体只列数据、不写说明句。
- **键盘、焦点与层级**：打开 `#hall-modal` 同步聚焦 `#hall-close`（全馆）或 `#hall-back`（详情），Tab / Shift+Tab 在当前可见视图控件内循环；Esc 只关陈列馆浮层并把焦点交回打开前的触发元素（目标页入口、统计页「进入陈列馆」或对应 `.hall-trophy`）；点背板空白处等同关闭；详情内点「← 全部奖杯」回到全馆并把焦点交还刚才那座 `.hall-trophy`；从入口按钮打开默认落全馆列表。若详情期间该目标已在别处被取消收录，`renderHallModalBody` 自动退回全馆列表。

### 6.10 设置浮层：声音设置（2026-12-29 新增）

- **入口与浮层**：左下角设置入口 `#btn-open-settings`（见 5.1）打开 `#settings-modal.modal-backdrop` 内的 `.modal.modal-settings`（宽 **500px**，继承 `.modal` 的 `max-width:100%`；预览 `docs/previews/settings.png`，CSS 宽 500 + 外扩 24px、dsf 1.25 → **685×705**）。`.modal-settings` 局部把 modal 强调色定为紫 `#6c5ce7` + 绿 `#2ecc71`，沿用五色砖顶条、`#ico-settings` emblem、kicker `06 · SETTINGS` 与标题「设置」。打开时默认聚焦 `#alarm-volume`；`完成` / `×` / Esc / 点背板关闭并回焦打开前元素（`settingsReturnFocus`，兜底 `#btn-open-settings`）；Tab 顺序为 `#settings-close` → `#alarm-volume` → `#alarm-volume-try` → `#achievement-volume` → `#achievement-volume-try` → `#settings-done` → 循环（DOM 中「试听」按钮位于滑块之前）。**不写任何解释性文字**（遵循 1.1）。
- **两路独立音量**：`声音` 小节（`.settings-section-title` + 三枚小砖 `.settings-bricks`）下两张 `.vol-card` —— 暖金「闹钟提醒」（默认 `--vol-a:#ff9f43; --vol-b:#ff6b6b; --vol-soft:#fff8ee; --vol-line:#ffe2bf; --vol-ink:#a85b00`）与紫绿「成就系统」（`.vol-card-ach` 覆写 `--vol-a:#6c5ce7; --vol-b:#2ecc71; --vol-soft:#f5f3ff; --vol-line:#dcd6ff; --vol-ink:#5a49d6`），圆角 14px、浅色渐变底 + 同色系描边。每张卡头 `.vol-head` = 34px 白色 `.vol-badge`（`#ico-bell` / `#ico-trophy`）+ `.vol-name` + 右侧 `.vol-value` 数值（`100%`，等宽数字）+ `.vol-try`「试听」按钮；下方 `input.vol-slider[type=range]`（`min=0 max=100 step=1` 无级 1% 步进，`aria-labelledby` 指向卡名，`aria-valuetext` 同步 `N%`；轨道 8px 圆角，已选部分按 `--vol-pct` 用 `calc()` 对齐滑块中心做渐变填充，16px 白心 3px 彩环滑块）。**两张卡只表达各自的音量，不互相影响。**
- **持久化与默认**：`localStorage['mosaic.alarmVolume']` / `localStorage['mosaic.achievementVolume']` 存 0–100 整数（`VOLUME_DEFAULT = 100`；`clampVolumePct()` 收敛到 0–100，空值/非法值回退 100）。`syncSettingsUI()` 以 localStorage 实时值回填滑块、`--vol-pct`、`aria-valuetext`、数值文本；0% 时「试听」按钮 `disabled`（不建音频节点）。滑块 `input` 即写入缓存并同步 UI，松手 `change` 才提交到 `settings.ui`，无「保存」按钮；启动 / 导入恢复时 `applyPersistedUi()` 把数据层偏好写回缓存，刷新/重开应用后保留。
- **增益如何生效**：闹钟 `ALARM_BASE_GAIN × (alarmVolume/100)` —— 正式响铃 `startAlarmChime()`（唯一实现在 `public/js/shared/audio.js`，`public/js/app/alarm-layer.js` 的 `#alarm-modal` 页内浮层与 `public/js/alarm-page.js` 的托盘悬浮窗共用）与设置页试听 `previewAlarmChime()` 共用；`applyAlarmVolumeLive()` 在滑块拖动时对正在响铃/试听的 `GainNode` 实时 `setValueAtTime`。成就 `ACH_BASE_GAIN × (achievementVolume/100)` 在 `playAchievementSfx(complete, preview)` 的主增益上生效（`preview=true` 时忽略 `mosaic.achievementSound` 开关，只用于试听）；成就音效为短音，不做拖拽实时更新。**既有静音开关 `mosaic.alarmSound` / `mosaic.achievementSound` 仍独立生效**（`0` 为关，静音优先）。
- **托盘悬浮窗同步**：`public/js/shared/audio.js` 的 `ALARM_VOLUME_KEY = 'mosaic.alarmVolume'` + `readVolumePct()`；`startAlarmChime()` 用 `ALARM_BASE_GAIN × vol/100`，`public/js/alarm-page.js` 监听 `window` 的 `storage` 事件——主窗口拖音量后正在响的悬浮窗经 `applyAlarmVolumeLive()` 实时改增益。`main.js` 无需改动（`alarmWindow` 与主窗口同源共享 localStorage）。
- **响应式**：`@media (max-width: 560px)` 收窄 `.modal-settings .modal-body` 内边距、`.vol-card` padding、`.vol-head` gap 与 `.vol-name` 字号；390px 宽视口实测弹窗 366px 宽、内部无溢出（整页既有横向溢出与设置无关）。
- **数据备份（2026-12-29 新增）**：`数据` 小节（与「声音」同款 `.settings-section-title` + `.settings-bricks`）下 `.data-card`（浅绿渐变底 `#f1fbf5 → #fff`、圆角 14px、描边 `#d6f0df`）内两个并排按钮 `#btn-export-data`「导出全部数据」/ `#btn-import-data`「导入恢复」（`.btn.ghost.data-btn`，等宽 `flex:1 1 0`、最小 120px）与隐藏的 `#import-data-file`（`accept=application/json,.json`）。选中备份文件后在卡内展开 `#data-import-confirm`（`hidden` 控制，顶部虚线分隔）：左侧 `#data-import-summary` 一行短摘要「日程 N · 目标 N · 情绪 N」，右侧 `#import-cancel`「取消」与 `#import-confirm`「确认恢复」（`.btn.danger`）；出现时焦点落「确认恢复」，取消后回焦「导入恢复」并清空文件选择；非法文件只弹 toast 不展开确认条。导入成功 toast「已恢复：日程 N · 目标 N · 情绪 N」→ `refresh()` → 关闭设置浮层并回焦设置入口。Tab 焦点环按 `#settings-modal` 内当前可见控件动态计算（确认条出现/收起都能正常循环）。**不写解释性文字**。

### 6.11 MOSAIC 时间砖带彩蛋视图与日历金色成就条（2026-12-30 v1.6.0 重构，v2.0.0 日期对齐墙 / 海报 / 可点击砖）

- **位置与入口**：MOSAIC 从统计页移出，成为独立彩蛋视图 `section#view-mosaic.view`（不新增第六个侧栏导航、不注册 hash 路由、不改数据格式）。统计页回归两段：陈列馆 `.hall-panel#hall-panel` → 数据统计 `.stats-data-section`（`[data-stats-days]` 的 7 / 30 / 90 / 全部仍在统计区头，与 MOSAIC 的周 / 月 / 年互不影响）。入口有两处：每个视图页头右上角的五色砖 `.view-swatches.view-swatches-btn` 与侧栏左上角字标按钮 `.brand`，均带 `aria-label="进入 MOSAIC"` / `aria-label="MOSAIC"`。点击后由 `initMosaicEntry(navigate)` 记录 `state.mosaicReturnView`（当前视图），播放入场特效并 `switchView('mosaic')`；`#mosaic-back` 或 Esc（没有打开弹窗时）回到来处，已在 MOSAIC 再点入口只重播落砖。入口是彩蛋，不占常驻版面。
- **入场特效**：`.mosaic-burst` 挂 `body`、`position: fixed; z-index: 1500; pointer-events: none`，从被点入口附近迸出 28 枚随机 5–13px 的五色方砖（`#6c5ce7 / #ff6b6b / #ffa94d / #2ecc71 / #4d96ff`）并带一圈细环 `.mosaic-burst-ring`，单枚 520–780ms 飞散旋转，980ms 后整体移除。视图加 `.mosaic-enter` 后，砖墙内每块 `[data-mosaic-block]` 以 `mosaic-brick-in .46s` 逐枚落下（延迟 `--i * 9ms`，`--i` 为砖的全局序号）。两者都只做位移 / 淡入，不发光、不描边、不加文字；`prefers-reduced-motion: reduce` 时关闭落砖、入口色砖跳动与日历金条扫光，JS 也跳过 burst。
- **页头与控制**：`.mosaic-top` 左侧为返回按钮 `#mosaic-back`「← 返回」、五色小砖标记 + `h1#mosaic-title`「MOSAIC」、副行 `#mosaic-period`（`aria-live="polite"`，周 / 月显示 `M月D日 – M月D日`，跨年补年份；年显示 `YYYY年（1月1日 – M月D日）`）+「时间留下的颜色」。右侧 `.mosaic-controls` 为 `.mosaic-ranges` 三选一（`.range-btn[data-mosaic-range="week|month|year"]` 周 / 月 / 年，选中 `.is-active` 与 `aria-pressed="true"`，默认周，不持久化）、`.mosaic-modes` 两选一（`[data-mosaic-mode="art|aligned"]` 纯色墙 / 日期墙，默认 `art`，持久化到 `settings.ui.mosaicMode`）、`.mosaic-posters` 两选一（`[data-mosaic-poster="classic|annual"]` 经典海报 / 年度海报，默认 `classic`，持久化到 `settings.ui.mosaicPoster`）与 `#mosaic-export.btn.ghost.mosaic-export-btn`「导出 PNG」。**不做翻页**（无上一页 / 下一页）；周期切换只改 `state.mosaicRange` 并重绘砖墙，视图 / 海报切换只重绘当前画布。
- **三种视角**：周 = 最近 7 天（含今天），月 = 最近 28 天（含今天），年 = 当年 1 月 1 日至今；只收落在这些自然日里的砖，没有未来浅底 lane，也不按月份或日期分格。
- **一块砖是什么（纯函数 `public/js/app/puzzle.js`）**：`collectMosaicBricks()` 收两类来源——① `completed === true` 的日程事件（含后端生成的成就事件），时刻取 `completedAt || updatedAt || createdAt`；未完成事件不画。② 情绪板块的**每一条心情记录**都单独成为一块砖（不是「一天最后一次情绪」），时刻统一取 `createdAt`（缺失时回退 `date` + `time` / 正午）。两块砖的排序主键都是发生/记录时刻升序；同刻时按 `layer`（普通 0 / 里程碑 1 / 目标 2），再事件先于心情，再按 id 稳定排序。反复完成、取消再勾选只跟随事件最新的 `completedAt`，旧砖不保留；成就事件由后端对账，前端只读。每块砖带 `ds`（发生日期 `YYYY-MM-DD`）、`source` / `sourceId`（跳回来源的依据）与 `occurrences`（同一天多块砖），供日期对齐墙与点击跳转使用。
- **统一时间锚点（v2.0.0）**：日程以「完成时刻」、心情以「记录时刻」入墙，情绪的 `date` / `time` 由 `createdAt` 派生（schema v6 迁移把旧记录回写一致）；MOSAIC、情绪列表与统计按同一口径展示，补记旧日期的心情仍落在真正打卡的那一天，不再出现「砖墙按记录日、列表按日期」的分裂。
- **砖色语义**：普通日程按**事件类型**取色：工作 `#6c5ce7`、学习 `#4d96ff`、生活 `#2ecc71`、健康 `#ff6b6b`、其他 `#a8b0bf`；未知类型回退「其他」。心情砖按**情绪板块每个心情各自的颜色**取色（与情绪按钮、`public/css/mood-detail.css` 一致）：开心 / 兴奋 `#ffa94d`、平静 / 治愈 `#2ecc71`、一般 / 疲惫 `#a8b0bf`、难过 / 委屈 `#4d96ff`、生气 / 心动 `#ff6b6b`、焦虑 / 得意 `#6c5ce7`；`other` 若 `extra` 命中 12 个可选表情则取对应色，否则「一般」灰。里程碑 `#e8c77a`（暖金）、目标达成 `#f2b83c`（亮金），金色不受事件类型或心情影响。常量：`EVENT_TYPES`、`MOOD_TILES`、`MILESTONE_COLOR`、`GOAL_COLOR`；SVG `fill` 直接写色值，屏幕与导出 PNG 同色。旧的七色情绪色温映射（`TEMP_MOODS` / `MOOD_TO_TEMP`）与时间轴三层叠放已删除。
- **纯色艺术墙（默认，`art`）**：`buildMosaicModel()` → `buildWall()`，`#mosaic-canvas` 内只放一张 `svg.mosaic-svg`（`role="img"`，`shape-rendering="crispEdges"`）。没有时间轴、日期标签、月份分组、底色 lane 或格内文字：只有一整面**等大方砖**。列数 `VIEW_COLS`：周 12、月 24、年 24；画布宽 `< 640` 时切窄屏 8 / 12 / 12。边长 `brickSize = max(1, floor(W / cols))`（整数），墙宽 `brickSize * cols` 居中（`offsetX`），砖按排序后的顺序 **row-major** 逐行从左到右、排满换行；`x/y/w/h` 全为整数、相邻砖共用边、`rx: 0`，所以零缝密铺。行数 `ceil(砖数 / cols)`，墙高随砖数自然增长（无固定 6:5、无上限截断）。**年视图是一面连续的墙**，不按月分墙、不写 `1月`–`12月`、不按天合并，砖数越多墙越长。砖块是纯色：无文字、无角标、无虚线 / 点阵、无描边 / 发光 / 扫光。
- **日期对齐墙（`aligned`，v2.0.0）**：`buildAlignedWall()` 让每天在墙上都有固定位置，砖块落到对应日期格里，让「周 / 月 / 年」名副其实，遵循 `settings.weekStart`（周一 / 周日）。周视图 7 列（每天一列，顶部星期刻度），月视图 7 列 × 周行（星期刻度 + 日期刻度，首日落在对应星期列），年视图 GitHub 贡献图式 7 行星期 × 约 53 列周（左侧星期刻度 + 顶部月份刻度）。每个日期格内按 `dayCols`（桌面 5 / 窄屏 3，年视图 3 / 2）排当日砖块，同日多块砖按发生时刻顺序逐行填入，格高随该行最大砖数增长；空格只留极淡占位底，不虚构色块。砖与砖之间有 1–2px 细隙以区分日期格（纯色艺术墙仍是零缝密铺），砖块纯色无文字无描边；刻度文字用弱化小字（`data-mosaic-axis`），不喧宾夺主。两种模式通过 `[data-mosaic-mode]` 随时切换，共用同一套砖色与提示 / 跳转。
- **提示与点击查看只读详情（v2.0.0 补齐键盘 / 触屏，v2.0.1 改为只读）**：砖块不带 `<title>`；`puzzleSvgMarkup()` 给每块砖 `role="button"`、`tabindex="0"`、`aria-label`（`brickTooltipLines(b)` 全文）、`data-mosaic-block` / `data-mosaic-source*`；`bindTooltip()` 统一处理鼠标 `pointerover` / `pointermove`、键盘 `focusin`（方向键 / Home / End 在砖间移动）与触屏 `pointerdown`（首次轻触先看 tooltip，再轻触同一块查看详情），显示挂 `body` 下的 `#mosaic-tip.mosaic-tip[role="tooltip"]`。内容由 `brickTooltipLines(b)` 生成：普通日程 = 标题、`<类型> · 完成 M月D日 HH:mm`、有目标时 `所属目标 <标题>`；心情 = `<emoji> <心情名>`、`心情记录 · M月D日 HH:mm`、有随笔时第三行原文；里程碑 = 标题、`里程碑达成 · M月D日 HH:mm`、所属目标；目标达成 = 标题、`目标达成 · M月D日 HH:mm`、所属目标。点击或 Enter / Space 由 `openSource()` 打开**只读详情、不切视图也不编辑**：日程 / 里程碑 / 目标 → `#mosaic-detail`（`public/js/app/mosaic-detail.js`，纯静态字段与 chips，无输入控件、无写接口，按钮「返回砖墙」）；心情 → `#mood-detail` 只读态（`.is-readonly` 隐藏「删除这条」）。关闭详情（按钮 / 遮罩 / Esc）后仍停在 MOSAIC，Esc 不会误触发视图导航；来源已删除时 toast「来源已不存在」。`pointerleave` / `focusout` / 滚动时隐藏，按指针位置定位并在视口边缘自动翻转防溢出。画布底部 `.mosaic-foot .mosaic-hint` 用一行弱化小字提示「点击色块查看详情 · 轻触 / 键盘聚焦查看」。情绪详情卡 `.mood-detail-card::before` 彩色顶条以 `top:-1px;left:-1px;right:-1px` 贴齐卡片外沿，与圆角、边框一致。
- **彩砖落点特效（v2.0.5）**：所有能进入 MOSAIC 的入口——左上角 MOSAIC 字标与各视图右上角五色砖入口按钮——都从鼠标实际落点迸出 28 枚五色小砖与细环（`playMosaicBurst(trigger, point)`，最多 6 层并发，减少动态偏好下不播放；键盘触发坐标 0,0 回退按钮中心）。MOSAIC 版面内部（画布、色块、工具栏、图例、返回按钮）不产生特效，版面保持安静适合盘点欣赏。
- **底部图例与一行计数**：`.mosaic-foot` 在画布下方，纵向排两组弱化小字。`#mosaic-legend` 由 `buildLegendGroups()` 生成三组（`.mosaic-legend-group`，组名 `.mosaic-legend-key`）：**日程** 5 项、**心情** 12 项、**成就** 2 项（里程碑 / 目标达成），共 19 枚色 chip `.mosaic-legend-chip` + 短词，`flex-wrap` 自动换行；`#mosaic-summary` 右对齐一行 `色块 N · 日程 N · 心情 N · 里程碑 N · 目标达成 N`（`countBricks()`：`total` 含所有砖，`events` 含成就事件，`moods` 为心情记录数，`milestone` / `goal` 单列）。文案只留短词与数字，不加说明句。
- **空态**：区间内没有已完成事件也没有心情记录时，不画空网格；`#mosaic-canvas` 内显示 `.mosaic-empty`（三枚小砖图形 +「这一段时间还没有色块」），图例与摘要仍可见（计数全 0）。
- **导出 PNG 与海报模板（v2.0.0）**：只导出 MOSAIC 画布内容，不截侧栏或整页，也不含 tooltip。两套模板由 `[data-mosaic-poster]` 选择、跟随当前视图模式：`classic` 经典海报（白纸底、MOSAIC 标题、周期、右上五色品牌砖、砖墙、分组图例、摘要计数）与 `annual` **年度海报**（暖纸底 `#fbf8f2`、年度大标题、月份刻度与年度统计块、12 栏分月砖墙与精简图例，年视图表现最佳）。`exportMosaicPng()` 用 `buildMosaicModel({ forExport: true, width: 1104, poster, mode })` → `puzzleSvgMarkup(model, { forExport: true })` → `Image` → `Canvas`；`computeExportCanvas(width, height)` 以 `EXPORT_LIMITS` 保护 Canvas 上限：单边 ≤ **12000px**、总像素 ≤ **6400 万**，基准倍率 `max(3, 3200 / model.width)`，超限时逐级降倍率，极端砖数时再缩小逻辑宽重排，保证永不因超限导出失败；触发保护时 toast「已按尺寸上限导出 PNG」。文件名 `model.fileBase`：周 / 月 `mosaic-week|month-YYYY-MM-DD.png`（周期末日），年按海报 `mosaic-YYYY.png` / `mosaic-annual-YYYY.png`。点击后按钮禁用显示「导出中…」，成功 toast 并恢复按钮，失败 toast「导出失败，请重试」。不引第三方库。
- **响应式与重绘**：桌面 Electron 窗口默认 1320×880、最小 980×640（`main.js`）；内容区可窄至约 590px。`initMosaic()` 用 `ResizeObserver`（100ms 防抖）与 `window.resize`（120ms 防抖）在 MOSAIC 激活时重绘；周 / 月 / 年在 980px 窗口下分别为 8 / 12 / 12 列，砖墙与底部图例不横向溢出。`@media (max-width: 720px)` 仅收拢页头、图例间距与字号，应用本身为桌面窗口形态。
- **日历 / 日期详情里的金色只读条（保持）**：成就事件（`achievementKind` + `achievementRef`，时段 `[completedAt−1h, completedAt)`）在日历显示为 `.cal-bar.ach`（`cursor: default`、无删除线、不可直接编辑）：`.cal-bar.ach-milestone` 暖金色系；`.cal-bar.ach-goal` 亮金色系并带 `::after` 慢扫光（仅日历条保留该装饰，砖墙内金色砖无任何装饰）。日期详情浮层对应 `.cdp-item.ach.ach-milestone/.ach-goal` 只读行。点击成就条不进入事件编辑；今日列表 / 四象限 / 时间线、搜索、提醒 / 冲突检测、下方数据统计与陈列馆计数均排除成就事件，只有日历、MOSAIC 与回收站 / 备份保留它们。
- **预览**：`docs/previews/mosaic-week.png`（周，12 列方砖墙）、`mosaic-month.png`（月，24 列）、`mosaic-year.png`（年，24 列连续墙，不分月）、`mosaic-week-narrow.png`（980px 窗口周视图，8 列），以及刷新后的 `docs/previews/stats.png`（统计页：陈列馆 → 数据统计）与 `docs/ui-gallery.png` 统计格；v2.0 的日期对齐墙与年度海报预览尚未刷新。遵循 1.1 文案克制：界面里只有标题、区间、周 / 月 / 年、纯色墙 / 日期墙、经典 / 年度海报、导出按钮、分组图例短词与一行计数 + 一行提示，不加说明段。
---

## 7. 布局与响应式

- 侧栏最窄 216px 时：44px 图标 + 12px 间距 + 112px 字标 + 左右各 4px 品牌内边距 = 176px，正好等于侧栏内容宽（216 − 16×2 = 184px，含品牌 4px×2）；导航的中文与英文仍完整显示。**不要把字标最大宽度改回 120px 或 160px。**
- 侧栏最宽 360px 时，品牌与导航保持左对齐，不把字标拉大；多出来的空间留白。
- 主区使用 `min-width: 0` 且是容器查询容器（`container-name: content`），**按主区自身宽度收拢，而不是只看窗口宽度**——把侧栏从 240px 拖到 360px 时，内容仍能自己排好。断点：`≤840px` 页头换行并隐藏色板、今日双栏/统计双栏改单栏、统计卡改 2 列、目标卡列表改单列（≤900px 生效）且卡片限宽 680px、进度环移至卡头右上（84px）；主区容器 `≤700px` 时统计陈列馆预览 `.hall-preview-grid` 4→2 列；`≤700px` 日历 `.cal-head`/`.cal-week-cells` 与 `.cal-weeks` gap 4px、日期格 `min-height: max(84px, calc(40px + var(--cal-rows, 2) * 22px))`、`.cal-week-bars` `top:30px; column-gap:4px`、`.cal-bar` 10px 字且 `.has-next` 右内边距缩至 13px、折角缩为 3.5px、情绪输入行换行且记录按钮占满整行、条形图名称列 84px；`≤520px` 统计卡与四象限改单列、条形图名称列 82px、隐藏 `.panel-en`。`@media (max-width: 900px)` 只保留最基础的兜底（页头换行、隐藏色板、今日/统计单栏、统计卡 2 列）。不要通过压缩侧栏字号来硬塞。
- 全屏浮层 `.mood-detail`、`#achievement`、`#alarm-modal` 与 `#hall-modal` 不属于主区容器（`position: fixed` 盖全屏），用视口级媒体查询单独收窄（详情卡改纵向、emoji 砖缩到 96px；成就卡圆角 20px、奖牌缩到 80px、标题 20px；闹钟卡圆角 20px、预设缩字号保持单行，并另配 `max-height: 760px` 矮屏规则；`#hall-modal` 全馆网格 `@media (max-width: 900px)` 4→3 列、`@media (max-width: 640px)` 3→2 列并收拢 `.hall-overlay` padding 到 12px），不套用 840 / 700 / 520 容器断点（`#hall-modal` 见 6.9）。`#mood-extras` 在主区内是普通流式便签板，小胶囊可换行，侧栏拖到 360px 也不会溢出。
- 调整宽度时内容不能跳动或换行；交互结束后不自动收起侧栏。
- 设置浮层 `#settings-modal`（`.modal.modal-settings` 宽 500px）走 `.modal` / `.modal-backdrop` 的通用视口约束，不套容器查询；`@media (max-width: 560px)` 只做内边距与间距收拢（见 6.10），390px 宽下弹窗 366px、两张音量卡仍单行标题 + 单行滑块、无内部溢出。

---

## 8. 新增界面时的检查清单

1. **先选语义，再选颜色**：这个元素是导航、状态、数据还是装饰？优先用现有 CSS 变量（`--accent`、`--q1`…`--q4`、`--green`、`--panel`，以及内容区的 `--view-accent` / `--view-accent-soft` / `--view-accent-2`、`--mark-a` / `--mark-b`、`--mood`、`--goal-tone`、`--tone`、`--bar-tone` 等），不要写新的品牌色。
2. **马赛克只出现在“单位”上**：图标、字标、拖拽条、数据方块可以；大面积背景、按钮、正文不要铺满彩砖。
3. **导航按模板加**：`<button class="nav-item" data-view="xxx">` 内保留 `.nav-icon`（内联 `<use>` 引用新 sprite symbol）+ `.nav-text`（`.nav-label` 中文 + `.nav-en` 全大写英文）。同步在 `public/app.js` 的视图切换逻辑里注册。
4. **面板按基线做**：14px 圆角、`#fff` 底、`#e7e9f0` 描边、既定阴影；内部小块 10–12px 圆角。标题一律 `.panel-head > h2 + .panel-count`（或 `.panel-en`），不要只放一个裸 `h2`；新增同层面板把选择器补进 `::before` 五色顶条规则，不要复制另一条彩条。
5. **两种宽度都看一遍**：把侧栏拉到 216px 和 360px，确认品牌区、导航、主区都不溢出、不重叠、不出现横向滚动；同时检查主区容器断点 840 / 700 / 520px 下的目标进度、日历事件、情绪按钮和统计卡。日历事件、情绪按钮等有数据的视图，也要切到无数据状态确认 `emptyState()` 空态与彩色顶条、面板高度不塌。
6. **键盘可达**：所有可点击元素有 `:focus-visible`；拖拽手柄可 Tab 聚焦并用方向键操作；动态数值用 `aria-valuenow` / `aria-valuetext` 同步。
7. **更新本文与预览图**：若新增了图标 symbol、组件类型或色彩语义，在对应章节补一行；改完界面后同步刷新 `docs/ui-preview.png`（今日）、`docs/ui-gallery.png` 与 `docs/previews/` 五张原图；改了事件弹窗就同时刷新 `docs/previews/modal-event.png`（新建单日折叠态，760×753）、`docs/previews/modal-event-multi.png`（编辑跨天双轨折叠，760×1105）、`docs/previews/modal-event-remind.png`（开始前轨道展开，760×1213）、`docs/previews/modal-event-custom.png`（自定义行展开，760×1263；四张均按卡片 CSS 宽 560 + 外扩 24px、dsf 1.25 → 760px 宽）、`docs/previews/modal-goal.png`，里程碑弹窗改动刷新 `docs/previews/modal-milestone.png`；改了达成目标按钮或确认弹窗刷新 `docs/previews/modal-goal-achieve.png`；改了彩砖下拉再刷新 `docs/previews/select-menu.png`；改了提醒选项卡或像素闹钟浮层再刷新 `docs/previews/modal-alarm.png` 与独立托盘悬浮窗 `docs/previews/tray-alarm-popup.png`；改了删除按钮、像素垃圾桶图标或删除二次确认卡再刷新 `docs/previews/modal-delete-{event,goal,milestone}.png`（460px 卡宽、dsf 1.25、外扩 24px → 635px 宽）；改了陈列馆、目标收录按钮、挑选模式或统计陈列面板再刷新 `docs/previews/hall-modal.png`、`docs/previews/hall-detail.png`、`docs/previews/hall-pick.png`（`.hall-page` 外扩 24px、dsf 1 → 968px 宽）及 `goals.png`、`stats.png`；改了左下角设置入口或声音设置浮层再刷新 `docs/previews/settings.png`（`.modal-settings` 宽 500 + 外扩 24px、dsf 1.25 → 685×705，预览里可把两条滑块停在 80% / 60% 便于辨认填充色），保持文档、截图与实现一致。
8. **过一遍 1.1「文案克制准则」（扩展硬性标准）**：逐项删掉替图形配音的旁白（如「不掉血 · 慢慢来」）、按钮操作说明脚注（如「点停止或按 Esc…」）、常驻规则/换算解释（如「默认 10 分钟 · 上限 24 小时」「留空按默认…」）和劝导长句；确认默认值靠选中态、上限靠 `min/max` 与出错时短暂提示（`hidden` 切换），状态/进度只用短词和数值表达，预览态仅在眉题标一处 `预览 · PREVIEW`。

---

## 9. 快速索引（实现位置）

> 2026-12-29 前后端已模块化拆分：下表里的 `public/app.js` 现为 `public/js/app/*.js` 下的同名函数（`today.js` / `calendar.js` / `goals.js` / `mood.js` / `stats.js` / `event-modal.js` / `goal-modal.js` / `reminder-form.js` / `select.js` / `hall.js` / `achievements.js` / `alarm-layer.js` / `settings.js` / `sidebar.js` / `bind.js` / `core.js` / `main.js`），`public/alarm.js` 现为 `public/js/alarm-page.js`，`public/style.css` 的分区样式现为 `public/css/*.css`（入口 `public/style.css` 只做 `@import`）；`public/js/shared/{audio,util,sprite}.js` 为共享模块，`server/` 为后端分层。函数名不变，下文行号不再对应。

| 内容 | 位置 |
|---|---|
| 颜色变量、侧栏、按钮、面板、响应式 | `public/style.css` |
| 主区视图色、彩砖面板、四象限 / 时间线 / 日历 / 目标 / 情绪 / 统计组件 | `public/style.css`（“主内容”至“统计”段，以及文末 `@container`） |
| 弹窗（事件 / 目标 / 里程碑）：彩砖子页、表单砖点、勾选 chip、删除选项、窄屏单列 | `public/style.css`（“弹窗（彩砖画布 · 事件 / 目标）”段） |
| 彩砖下拉：触发器 / 菜单 / 选项 / 色块 | `public/style.css`（“彩砖下拉：自绘 select”段） |
| 彩砖下拉的键盘 / 定位 / 回填同步 | `public/app.js` 的 `initMosaicSelects()` / `syncMosaicSelect()` |
| 品牌区、导航 sprite、视图骨架、`.view-head` / `.panel-head` / 五视图 DOM | `public/index.html` |
| `.modal-backdrop` 骨架（事件 / 目标 / 里程碑 / 达成目标确认）、`#event-modal-kicker` / `#goal-modal-kicker` | `public/index.html`（各弹窗段） |
| 侧栏宽度 / 键盘 / 本地存储 | `public/app.js` 顶部 `SIDEBAR_*` 与 `initSidebarResize()` |
| 弹窗开关、新建 / 编辑文案切换、事件与里程碑的编辑 / 删除 | `public/app.js` 的 `openEventModal()` / `saveEvent()` / `deleteEvent()`、`openMilestoneModal()` / `saveMilestone()` / `deleteMilestone()`、`closeModal()` |
| 空状态、四象限计数、时间线、目标进度环、情绪趋势、统计条 | `public/app.js` 的 `mosaicTiles()` / `emptyState()` 与 `renderToday()` / `renderCalendar()` / `renderGoals()` / `renderMood()` / `renderStats()`；情绪详情浮层开关 `openMoodDetail()` / `closeMoodDetail()`、趋势小砖 `ftile()` |
| 「其他」可选表情托盘与配色 | `EXTRA_MOODS` / `extraMood()` / `moodLabel()` / `moodEmoji()`（`public/app.js` 顶部）+ `renderMoodButtons()` / 事件委托里的 `mood-other` 与 `data-extra-pick` 分支；`style.css` 的 `.mood-extras*` 与 `[data-extra]` 配色段 |
| 里程碑小徽标、奖杯架、最后一步达成目标与成就浮层 | `index.html` 的 `ico-trophy-pixel`（`.ms-trophy` / `.goal-trophies` 专用 12×12 双耳金杯）/ `ico-medal-ceremony`（`.goal-complete-pill` 专属红金绶带勋章）/ `ico-trophy`（成就奖牌 26 块，用于 `.ach-medal` 与陈列馆展台/详情大奖杯）symbol + `.goal-final` / `#goal-achieve-modal` / `#achievement` 骨架；`public/app.js` 的 `goalProgress()` / `openGoalAchieveModal()` / `confirmGoalAchieve()` / `closeGoalAchieveModal()` / `celebrateMilestone()` / `celebrateGoal()` / `closeAchievement()` 与 `server.js` 的 `POST /api/goals/:id/achieve`；`public/style.css` 的 `.ms-trophy` / `.goal-trophies` / `.goal-foot` / `.goal-achieve-btn` / `.goal-final-done` / `.modal-achieve` / `.goal-card.complete` / `.goal-complete-pill` / `.achievement` 段 |
| 跨天事件展示与今日延期 | `public/app.js` 的 `eventStartDay()` / `eventEndDay()` / `isMultiDayEvent()` / `eventOnDate()` / `isDeferredOn()` / `quadTm()` / `renderToday()`（`.tm-multi` / `.tl-time-live` / `.tl-dday` / `.tl-defer` / `.tl-deferred-bar`）与 `renderCalendar()`（`CAL_MAX_LANES`、泳道分配、按天分段 `.cal-bar.span` 与 `.has-next` 折角）/ `openCalDayPop()` / `closeCalDayPop()`（`#cal-day-pop`）；`public/style.css` 的 `.tl-dday` / `.tl-defer` / `.tl-def-chip` / `.cal-week*` / `.cal-bar*` / `.cal-day-pop` 段；`server.js` 的 `POST /api/events/:id/defer` 与 `ev.deferredDates` |
| 像素闹钟提醒（功能 sprite、单双轨提醒卡、像素闹钟浮层）与事件弹窗渐进披露 | `index.html` 的 `ico-bell` / `ico-clock-pixel` symbol、`#ev-remind`（`#ev-remind-single` 与 `#ev-remind-multi` 双 `.remind-track`）、`.ev-more-toggle` / `#ev-more-panel` 与 `#alarm-modal` 骨架；`public/app.js` 常量 `REMINDER_LEAD_MAX` / `SNOOZE_DEFAULT` / `SNOOZE_MAX`、`TRACK_UI_CFG`、`remindCustomOpen` / `remindOpenTrack` 与 `isTrackEnabled()` / `getTrackLeadMinutes()` / `setTrackLeadUI()` / `setTrackEnabledUI()` / `setRemindTrackOpen()` / `syncTrackUI()` / `syncReminderModeUI()` / `initEventReminderFields()` / `formatTrackSub()`、`lastEventType()` / `eventMoreSummary()` / `refreshEventMoreSummary()` / `setEventMoreOpen()`、`alarmLeadPillText()` / `alarmTimeChipText()`、`openAlarmLayer()` / `closeAlarmLayer()` / `pumpAlarmQueue()` / `checkReminders()` / `stopAlarmFromPopup()` / `snoozeAlarmFromPopup()` / `completeAlarmEventFromPopup()` / `openAlarmPreviewFromModal()` / `bindReminderControls()`；`public/alarm.js`（桌面悬浮窗轨道文案与 track 请求）；`public/style.css` 的 `.ev-remind*` / `.remind-track` / `.rt-*` / `.remind-custom-toggle` / `.ev-more*` / `.alarm-*` 段 |
| 删除二次确认（事件 / 目标 / 里程碑）与像素垃圾桶图标 | `index.html` 的 `#ico-trash-pixel` symbol 与 `#delete-confirm-modal` 骨架；`public/style.css` 的 `.modal-del` / `.del-target-box` / `.del-chip` / `.del-bricks` / `.del-confirm-btn` 与 `.modal-delete.btn.danger` 段；`public/app.js` 的 `openDeleteConfirmModal()` / `closeDeleteConfirmModal()` / `confirmPendingDelete()` / `deleteEvent()` / `deleteMilestone()` 与 `data-del-goal` 委托 |
| 目标陈列馆（收录按钮、统计预览、全馆与成就详情二级页） | `public/index.html` 的 `#btn-open-hall-goals` / `#hall-panel`（`#hall-preview` / `#hall-count-pill` / `#hall-pick-quick`）/ `#hall-modal`（`#hall-pick-btn` / `#hall-pick-bar` / `#hall-grid` 与 `#hall-ach-card`）；`public/app.js` 的 `fmtStamp()`（UTC ISO 转本地时间）与 `hallGoals()` / `featuredHallGoals()` / `renderHallPreview()` / `openHallModal()` / `setHallPicking()` / `toggleHallPick()` / `resetHallPickDefault()` / `closeHallModal()` / `archiveGoal()` / `restoreGoalFromHall()` 与 `server.js` 的 `POST /api/goals/:id/archive` 及 `PUT /api/settings` 的 `hallFeatured` 清洗；`public/style.css` 的「陈列馆」段（`.goal-archive-btn` / `.hall-entry-btn` / `.hall-trophy` / `.hall-overlay` / `.hall-page` / `.hall-record-list`） |
| 左下角设置入口与声音设置（闹钟提醒 / 成就系统独立音量） | `public/index.html` 的 `.sidebar-settings#btn-open-settings`（`#ico-settings`）与 `#settings-modal`（`#alarm-volume` / `#alarm-volume-value` / `#alarm-volume-try`、`#achievement-volume` / `#achievement-volume-value` / `#achievement-volume-try`、`#settings-close` / `#settings-done`）；`public/app.js` 顶部常量 `ALARM_VOLUME_KEY` / `ACH_VOLUME_KEY` / `VOLUME_DEFAULT` 与 `clampVolumePct()` / `readVolumePct()` / `saveVolumePct()` / `applyAlarmVolumeLive()` / `previewAlarmChime()` / `playAchievementSfx(complete, preview)`、`SETTINGS_VOLUMES` / `syncSettingsUI()` / `onVolumeInput()` / `openSettingsModal()` / `closeSettingsModal()`；`public/alarm.js` 的 `ALARM_VOLUME_KEY` / `readAlarmVolume()` / `storage` 监听；`public/style.css` 的 `.sidebar-settings*` 与「设置浮层」段（`.modal-settings` / `.settings-*` / `.vol-*`） |
| 提醒后端状态机与桌面系统通知兜底 | `server.js`「闹钟提醒」段（`REMINDER_LEAD_MAX_MIN` / `clampReminderLead()` / `initialReminderFields()` / `isMultiDaySpan()` / `initialTrackFields()` / `buildReminderTracks()` / `trackPayload()` / `reminderPayload()` / `collectReminders()`，事件 POST/PUT/PATCH complete 钩子与 `GET /api/reminders`、`POST /api/events/:id/reminder`（支持可选 `track:'start'|'due'`）、`POST /api/events/:id/defer` 路由）；`main.js` 的 `startReminderBridge()` 与 `webPreferences.backgroundThrottling: false` |
| MOSAIC 时间砖带彩蛋视图与日历金色成就条 | `public/index.html` 的 `section#view-mosaic`（`#mosaic-back` / `#mosaic-title` / `#mosaic-period` / `[data-mosaic-range]` / `#mosaic-export` / `#mosaic-canvas` / `#mosaic-legend` / `#mosaic-summary`）、入口 `.view-swatches-btn` 与 `.brand`、统计页 `.hall-panel` + `.stats-data-section`；`public/js/app/puzzle.js` 的 `EVENT_TYPES` / `MOOD_TILES` / `MILESTONE_COLOR` / `GOAL_COLOR` / `VIEW_COLS` / `makeMosaicRange` / `collectMosaicBricks` / `brickTooltipLines` / `buildLegendGroups` / `countBricks` / `buildWall` / `buildMosaicModel` / `buildExportModel` / `puzzleSvgMarkup`；`public/js/app/mosaic.js` 的 `renderMosaic` / `renderMosaicPage` / `setMosaicRange` / `exportMosaicPng` / `playMosaicBurst` / `initMosaicEntry` / `initMosaic`；`public/css/mosaic.css` 的 `.mosaic-*` / `.mosaic-burst*` / `.view-swatches-btn` / `.stats-data-section` / `.cal-bar.ach-*`；`public/js/app/today.js` 的 `renderView` / `switchView`、`public/js/app/core.js` 的 `state.mosaicRange` / `state.mosaicReturnView`；`server/achievements.js`（成就事件对账）；预览 `docs/previews/mosaic-{week,month,year,week-narrow}.png`、`stats.png` 与 `docs/ui-gallery.png` |
| 字标 | `public/brand/mosaic-wordmark.svg` |
| 界面图标副本 | `public/brand/mosaic-icon.png`（源：`build/icon.png`） |
| 窗口标题 / 图标 | `main.js`（标题固定 `MOSAIC`，图标指向 `public/brand/mosaic-icon.png`） |
| 五视图总览 / 单视图预览原图 / 弹窗、下拉与闹钟预览 | `docs/ui-gallery.png`、`docs/ui-preview.png`、`docs/previews/{today,calendar,goals,mood,stats}.png`、`docs/previews/modal-{event,goal,milestone,goal-achieve,alarm,delete-event,delete-goal,delete-milestone}.png`、`docs/previews/hall-{modal,detail,pick}.png`、`docs/previews/select-menu.png`、`docs/previews/settings.png` |

> 维护原则：**深色侧栏负责“气质”，亮色彩砖画布负责“好用”，彩砖负责“记忆点”。** 三者比例失衡时，先减装饰，不加装饰。

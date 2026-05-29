# 设计提案 — 全站前端视觉对标 HuggingFace 升级

> 状态：方案探索阶段（等用户确认 mockup 工具与首批页面范围后再细化落地任务）

## 一、对标基准（HuggingFace 真实样式，实测非猜测）

用无头 Chromium 抓取 huggingface.co / /storage / /models 的计算样式与截图，结论：

- **字体**：`Source Sans Pro`（我们已在用，✅ 无需换）；正文 16px / 行高 24px / weight 400。
- **标题极度克制**：/models 列表页 h1 仅 18px、h2 16px/weight 600 —— HF 用**字重 + 灰度**拉层次，几乎不靠大字号。
- **配色**：纯白底；文字近黑（slate）；边框 `oklch(0.928 0.006 264)` ≈ 冷调 gray-200（我们 `220 13% 91%` 几乎一致）；**整体高度中性灰**，品牌黄 `#FFD21E` 仅极少量点缀。
- **分隔靠 1px 细边框 / divider，而非阴影**；app 界面几乎无 drop shadow。
- **小圆角**（按钮/卡 ~6–8px）。
- **信息密集但克制**：列表行紧凑（icon + 名称 + 一行 muted 元信息 + 小 pill 标签），大量小号 muted 文本与 mono。
- **左侧筛选栏**：小号 toggle pill 密集排布，分组小标题。

## 二、差距诊断（为什么我们"显得不高级"）

我们的 token **本身已是 HF 雏形**（白底、HF 黄主色、gray-200 边框、Source Sans Pro、已定义 `shadow-hf*` / `.hf-card` / `.hf-gradient-bar`）。差距不在 token，在**执行**：

1. **字阶层次靠"大 + 粗"而非"小 + 字重/灰度"** —— 多处 `text-2xl font-bold`，HF 风格应是 `text-sm/base font-semibold` + muted 副信息。
2. **状态色滥用** —— 大量 emerald/amber/red/violet 色块，HF 是中性为主、颜色仅做语义点缀。
3. **阴影偏重 + 圆角偏大** —— 倾向 `rounded-xl + shadow-md hover`；HF 是 1px 边框 + 极轻/无阴影。
4. **间距节奏松散** —— 缺统一 8pt 栅格与区块节律。
5. **密度偏低** —— 卡片大、留白随意；HF 列表紧凑可扫读。
6. **组件不统一** —— 各页自造 badge/status/empty/table 样式（见上一任务发现的 profile-cards 硬编码等）。

## 三、改造方案（设计系统优先，自上而下传导）

### A. 设计系统层（改一次，全站受益）
1. **Tokens 微调**：统一冷中性灰阶（gray-50/100/200/...），收敛圆角默认到 `md≈8px`（卡/输入），弱化默认 shadow（surface 用 1px border 分隔，仅浮层/hover 用轻 shadow）。
2. **字阶规范（Type scale）**：定义 `display / h1 / h2 / h3 / body / small / mono / label` 八级，明确 size+weight+color+用途，全站替换"随手 text-2xl bold"。
3. **间距规范**：8pt 栅格；页面/区块/卡内统一 padding 与 gap token。
4. **语义色规范**：中性为底，success/warning/danger/info 仅用于状态点缀，统一一套（替换各页自造）。

### B. 全局骨架（Shell）
- **TopNavbar**：更薄、1px 下边框、紧凑导航 + 搜索 + 账户，去重阴影。
- **侧栏/二级导航**：HF 风格紧凑分组 + pill。
- **PageFrame**：统一页头（标题 sm/semibold + 副标题 muted + 右侧操作区）、统一内容最大宽与留白节律。

### C. 复用组件升级（primitives）
`Card / Button / Badge / StatusBadge / Table / EmptyState / Toolbar / Filter pill / Stat / Tabs / Input/Select` —— 一套统一、border-driven、克制配色的实现，全站替换自造样式。

### D. 页面归型（archetype）——「各页面方案」按归型落地
| 归型 | 对应真实页面 | 改造要点 |
| --- | --- | --- |
| 认证 Auth | login / register | 居中卡、克制、品牌点缀，去花哨 |
| 列表/索引 List | codesets / diagram-sets / doc-collections / skills / templates | HF 列表密度：紧凑行 + muted 元信息 + pill 标签 + 统一筛选栏 |
| 总览/仪表 Dashboard | tasks 总览 / observability | 小号 KPI + 1px 卡 + 中性色，去大字重色块（上一任务已部分落地，作基准对齐） |
| 详情 Detail | codesets/[id] 及其子页 | 统一页头 + tab + 内容区节律；状态/进度走统一组件 |
| 编辑/工作台 Editor | workbench / space / draw | 工具栏与面板克制化，保留功能密度 |
| 数据表 Table | agent 工具统计 / 各 recent 列表 | 统一表格样式（紧凑行高、muted 表头、mono 数字列） |

> 落地顺序建议：A→B→C 先立地基与骨架，再按归型逐批改 D（每批一个 PR，可独立验收）。

## 四、设计原稿（真图）的产出工具

详见对话中工具评估。结论：**首选「编码版高保真 mockup → 无头 Chromium 截图」**——用与生产一致的 Tailwind token + Source Sans Pro 写独立静态 HTML，渲染成真实 PNG 原稿；原稿即实现参考，零额外依赖（Chromium 已装、流水线上一任务已验证可用）。可选用 `ui-ux-pro-max` skill 做设计智能增强；Figma 仅作自由探索备选（产物与本仓 shadcn/Tailwind 栈脱节，转译成本高）。

## 五、待用户确认
1. mockup 产出方式（编码版高保真 / Figma / 其它）。
2. 首批出原稿的代表页面（建议 login + 一个 List 页 + 一个 Detail/Dashboard 页，覆盖主要归型）。

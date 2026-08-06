# 03 方案设计：范式视觉身份与六界面像素级规范

- **task-id**：202607160213-paradigm-ui-premium
- 基调：Stripe/Vercel 亮模式；黑只上组件；dark: variants 保留不退化。

## 一、范式视觉身份（design tokens，globals.css）

```css
--cs-paradigm-from: #2563eb;   /* 与 --cs-accent 同源 */
--cs-paradigm-to:   #7c3aed;   /* violet-600，范式专属紫 */
--cs-paradigm-gradient: linear-gradient(120deg, var(--cs-paradigm-from), var(--cs-paradigm-to));
--cs-paradigm-soft: #f4f4ff;   /* 渐变的极淡底色 */
```

工具类：
- `.cs-paradigm-mark`：渐变文字（background-clip:text），用于 ✦ 与「范式」高亮词。
- `.cs-paradigm-hairline`：卡顶 2px 渐变发丝线（伪元素，静息 opacity .55 → hover 1）。
- `.paradigm-markdown a[href^="/"]`：站内证据链接 → 上标迷你徽章（10.5px、圆角 999、`--cs-paradigm-soft` 底、渐变字色、hover 提升），后缀 `↗`（::after）；外链不受影响。

出身彩点（替代蓝底方块）：system=渐变点、user=#10b981、fusion=#f59e0b；类型徽章改 ghost 灰（`bg-gray-100/80 text-gray-600` + 类型图标）。**两类徽章从此视觉可分。**

## 二、组件规范

### 2.1 `ParadigmGlyph`（新，components/paradigms）
✦ 的唯一实现：`<span class="cs-paradigm-mark">✦</span>`，尺寸随字号。所有界面不再手写蓝色 ✦。

### 2.2 `ParadigmOriginBadge`（重做）
`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium`，白底 `ring-1 ring-gray-200`，内含 6px 彩点（system 用渐变点）+ 文案。原 PARADIGM_ORIGIN_CLASSES 蓝/绿/黄底样式退役（保留导出防外部引用编译错，标记 deprecated）。

### 2.3 `ParadigmKindBadge`（新）
类型徽章：ghost 灰底 + 图标（codeset=FolderGit2 / document=FileText / diagram=Shapes / table=Table2）+ 文案，`rounded-md px-1.5 py-0.5 text-[10px] text-gray-600 bg-gray-100/80`。

### 2.4 卡面 `ParadigmShelfCardContent`（重做，货架卡+空间卡自动同升）
- 容器（两个宿主卡统一）：`rounded-2xl border-gray-200/80 bg-white p-4` + 静息影 `shadow-[0_1px_2px_rgb(16,24,40,0.04)]` + `.cs-paradigm-hairline` + hover：`-translate-y-0.5 border-transparent ring-1 ring-[var(--cs-paradigm-from)]/25 shadow-[0_12px_32px_-12px_rgb(37,99,235,0.25)]`。
- 首行：KindBadge + OriginBadge（左）+ 更新时间（右，10.5px gray-400）。
- 标题：`text-[15px] font-semibold tracking-[-0.01em]`，✦ 用 ParadigmGlyph；摘要 12.5px/20 line-clamp-2 gray-500。
- footer（上边框 gray-100）：`⇄ N` tabular-nums + `vX` 小药丸（`bg-gray-100 rounded px-1`）；时间移到首行后 footer 只留数据。

### 2.5 `ParadigmSpaceFlip`（升档）
容器 `rounded-full bg-gray-100/90 p-0.5 ring-1 ring-gray-200/70 shadow-inner`；段 `h-7.5 px-3.5 text-[12px] font-semibold transition-all duration-200`；active 段白底 `shadow-sm ring-1 ring-gray-200`，范式段文案 `✦`(Glyph)+「范式」，active 时文字走渐变。

### 2.6 空间页 `space-page.tsx`（重构布局）
```
面包屑 ······································· [实例 | ✦范式]
✦(28px Glyph)  {Kind}范式空间(text-[26px] tracking-tight)
副文案(13px gray-500)
统计条: N 个范式 · ⇄ M 次绑定 · [●系统 x] [●手创 y] [●融合 z]   ← 由已水合数据求和
──────────────────────────────────────────────
[全部|系统|手创|融合] segmented           (右) 圈选融合 按钮
卡片网格（AssetGrid，无外框容器）
```
- hero 底：`radial-gradient(ellipse at top left, rgb(37,99,235,0.05), transparent 60%)` 极淡，白底之上。
- origin 原生 select → segmented 药丸组（同 Flip 语言）；总数徽章并入统计条。
- 空态：ParadigmGlyph 大号 + 标题/副文案 + 主按钮「去逛{kind}」（accent 实底）。
- `ParadigmSpaceCard` 展开钮：`⇄ 绑定实例 (N)` + Chevron，hover 渐变字色；展开区 `animate-in fade-in slide-in-from-top-1 duration-200`；实例行：kind 图标 + 标题 + 右缘箭头 hover 右移 0.5（`translate-x`），行 hover `bg-[var(--cs-paradigm-soft)]/60`。

### 2.7 货架页 `list-page.tsx`
- 同款 hero（标题「✦ 范式」+ 副文案 + 统计条：总数 + target_kind 分布 chips 可点=过滤）。
- 类目 tabs 保留但数字改右侧小灰徽章；工具行：target_kind 下拉保留（4+all 值多，保 select 但重皮：`rounded-full ring-1 ring-gray-200 bg-white h-8`）、origin → segmented、「圈选融合」右对齐。
- 去大框容器，网格直铺（与空间页一致）。

### 2.8 详情页 `detail-page.tsx`
- hero 区卡化：面包屑下方 `rounded-2xl ring-1 ring-gray-200/80 bg-white/70 p-6` + 极淡渐变顶光；标题 `text-[24px] tracking-tight` + Glyph；徽章排（Origin/Kind/vN）；摘要 14px。
- 正文：`paradigmMarkdownForDisplay` 增加**去首 H1**（与标题 trim 相等才剥，防误伤）；证据链接徽章走 CSS（§一）。
- BacklinksPanel：行首 kind 图标、hover 同实例行语言；分组标题加计数。
- 侧栏两卡统一 `rounded-2xl ring-1 ring-gray-200/80`，MetaRow 值区字重 500。

### 2.9 灵魂条 `ParadigmSoulStrip.tsx`
- full 容器：胶囊改「左缘渐变条卡」：`rounded-xl ring-1 ring-gray-200/80 bg-gradient-to-r from-[var(--cs-paradigm-soft)]/70 via-white to-white px-3 py-2` + 左缘 `::before` 3px 渐变条（用带 before 的 wrapper 类 `.cs-paradigm-strip`）。
- label：Glyph + 「范式」`text-[11px] font-semibold text-gray-700`。
- chip：白底 `ring-1 ring-gray-200 shadow-[0_1px_2px_rgb(16,24,40,0.05)]`，内部＝彩点(origin) + 标题(12px semibold) + `vN` 灰药丸；hover/active `-translate-y-px ring-[var(--cs-paradigm-from)]/40 shadow`。
- 抽屉头：白底，标题行 Glyph+标题+OriginBadge+vN，右 Close ghost；分节 nav active 项左缘 2px 渐变条。compact 变体同语言。

### 2.10 draft/fuse 画布（提档不重构）
- 三裸 textarea 分节卡化：每节 `rounded-xl ring-1 ring-gray-200/80 bg-white p-4` + 节标题（11px 大写字距 gray-400）+ 说明副文案；输入框本体去边框化（focus ring accent）。
- AI 行改「✦ AI 草稿」pill + spinner；保存主按钮 accent 实底（disabled 保持但加 tooltip 文案已有逻辑不动）；SOURCE ASSETS 侧栏卡片换新卡面语言。

## 三、实施切片
S1 tokens+工具类+Glyph/双徽章；S2 卡面+Flip；S3 空间页+货架页；S4 详情页+markdown 助手；S5 灵魂条+抽屉；S6 draft/fuse 提档；S7 单测回归+gate；S8 部署+前后对比截图验证。

## 四、兼容与回滚
- 纯呈现层；`PARADIGM_ORIGIN_CLASSES` 保留导出；`stripLeadingH1` 仅在与标题全等时剥离（幂等，可单测钉住）。
- 回滚 = git revert 单 commit。

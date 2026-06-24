# 04 验证 + 05 交付与闭环（合并）

## 变更说明

首页 hero 左栏由「标题 + 描述」改为品牌主视觉：大金标 + 花体 slogan + 一句话价值主张。

### 改动

- `package.json` + `package-lock.json`：新增 `@fontsource/cormorant`（`npm install` 同步，
  Docker `npm ci` 自动取到）。
- `layout.tsx`：引入 `@fontsource/cormorant/500-italic.css` + `600-italic.css`。
- `globals.css`：新增 `.font-slogan`（Cormorant italic 600，serif 回退）。
- `page.tsx`：hero 左栏移除 kicker 徽章 + 原 h1（`home.heroTitle`），改为
  大金标 `<img src="/brand-wordmark.png" h-20 sm:h-24>` + 金色渐变 bg-clip-text 花体
  `Code Scalpel`（`text-6xl sm:text-7xl leading-[1.15] pb-1` 防降部裁切）+ 价值主张段落；
  CTA 按钮、stats、右栏预览卡保留。
- `i18n.tsx`：重写 `home.description`（复用键）：
  - zh：`AI 时代，秒级解剖任意代码库——让人类的理解速度，最大限度 cover 住 Agent 生成代码的速度。`
  - en：`In the age of AI, dissect any codebase in seconds — so human understanding can keep pace with the speed of agent-generated code.`

## 验证

- `ops/rebuild.sh frontend`：`npm ci` 拉取 cormorant → `next build` **成功** → 容器热替换，未碰 DB。
- `curl http://192.168.67.3:3000/` → **HTTP 200**。
- 无头 Chromium 截图 + 放大左栏：大金标显示正常；「Code Scalpel」以金色 **Cormorant Italic** 花体
  渲染（确认非回退普通衬线，斜体 serif 笔形清晰、无降部裁切）；英文价值主张完整换行；
  CTA、stats、右栏产品预览卡均在；原标题 / kicker 已消失。

## 闭环验收

- ✅ 全部需求项落地（大金标 + 花体 slogan + 一句话价值主张；保留两栏与右栏预览）。
- ✅ 构建通过、线上落地 200、症状级截图确认。
- 无未完成项。

## 追加迭代（用户反馈：花体更华丽 + 配色取自参考站 + 标语去夸张并润色）

- 花体换字体：Cormorant Italic → **Great Vibes** 连笔书法体（更华丽、大写带飘逸拖尾）。
  依赖 `@fontsource/cormorant` 卸载、装 `@fontsource/great-vibes`（400），layout 改引入，
  `.font-slogan` 改 `'Great Vibes', cursive` weight 400 normal。
- slogan 配色：抓取参考站 `https://ohttd.netlify.app/` 「finally thinking」文字样式，得渐变
  `linear-gradient(135deg, #08112a 0%, #2855f5 120%)`（藏青→亮蓝 bg-clip-text）。
  page.tsx slogan 由金色 Tailwind 渐变改为该 inline 渐变；字号提到 `text-7xl sm:text-8xl`、
  `leading-[1.25] pb-2` 给连笔书法体降部留量。
- 标语重写（去掉夸张不实的「秒级解剖」并润色）：
  - zh：`AI 时代，Agent 生成代码的速度早已超越人类阅读。Code Scalpel 把任意代码库解剖成一张可读的地图，让人的理解速度，重新 cover 住机器生成代码的速度。`
  - en：`In the AI era, agents write code faster than anyone can read it. Code Scalpel dissects any codebase into a map you can actually read — so human understanding keeps pace with machine-generated code.`
- 验证：重建 3000、curl 200、放大左栏截图确认 Great Vibes 华丽花体生效、藏青→亮蓝渐变、
  标语无「秒级」、降部无裁切。

## 再迭代（用户反馈：slogan 顶部被遮挡 + 介绍文字偏细）

- 顶部遮挡：Great Vibes 大写飘逸笔锋很高，原 `leading-[1.25]` + `mt-3` 使顶部被 `bg-clip-text`
  线框裁切、并贴近金标。改 `pt-3 pb-3 leading-[1.5] mt-2`，给高笔锋足够垂直空间，不再裁/撞。
- 介绍文字加粗：`text-neutral-600` 常规 → `font-medium text-neutral-700`（中文走 Noto 500 真中黑、
  并整体加深），略粗更清晰。
- 验证：重建 3000、curl 200、放大左栏截图确认 slogan 顶部笔锋完整无遮挡、介绍文字更醒目。

## 三迭代（用户：去花体 Code Scalpel + logo 同行加描述语 + 增协调元素）

- 去花体：移除 Great Vibes 花体「Code Scalpel」；卸载 `@fontsource/great-vibes`、删 layout 引入、
  删 `.font-slogan` 类（已无引用）。
- 品牌锁定行：大金标（h-14/16）+ 金色竖线分隔 + 描述语（新增 `home.brandDescriptor`）：
  - zh：`对代码仓库的精细专业解剖`
  - en：`Precise, professional dissection of your codebase`
  描述语用藏青→亮蓝渐变（沿用上一轮品牌色），`flex items-center` 同行，英文长则在 logo 旁换行。
- 协调元素：新增一排能力胶囊（蓝色），承接被删标题的核心产出，统一品牌蓝：
  `home.feature.graph/impact/docs` →（调用图谱/影响地图/架构文档 · Call graph/Impact map/Architecture docs），
  图标 Network/Workflow/FileCode2。
- 价值主张段落保持上一轮（font-medium neutral-700）。
- 验证：重建 3000、curl 200、截图（en）确认锁定行 + 蓝胶囊 + 渐变描述语协调、花体已消失；
  zh 描述语更短，单行排布更稳妥。

## 备注

- `home.heroTitle` / `home.kicker` 键保留但不再被首页引用（零风险，未删以免误伤潜在引用）。
- 中文价值主张保留用户原话「cover 住」（品牌口吻），未硬翻译。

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

## 备注

- `home.heroTitle` / `home.kicker` 键保留但不再被首页引用（零风险，未删以免误伤潜在引用）。
- 中文价值主张保留用户原话「cover 住」（品牌口吻），未硬翻译。

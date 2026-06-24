# 01 需求分析

## 背景

用户要求重新设计首页 hero，去掉原「上传 · 解读 · 演进 / 一次上传……」标题与描述，
改为品牌主视觉：大金标 + 花体（斜体）slogan「Code Scalpel」+ 一句话项目/品牌价值主张。

## 目标

- 移除原 `home.heroTitle`（h1）与 kicker 徽章。
- hero 左栏改为品牌锁定：大金标（brand-wordmark.png）+ Cormorant Italic 花体「Code Scalpel」。
- 新增一句话价值主张：AI 时代快速解剖任意项目，让人类理解速度最大限度 cover 住 Agent 生成代码的速度。
- 保留右栏产品预览卡（用户选定「两栏」）、CTA 按钮、stats。

## 非目标

- 不动右栏预览卡内容、导航、登录页。
- 不改全局背景色（上一任务已对齐 HF 白）。

## 输入输出

- 输入：现有 brand-wordmark.png 金标、i18n home.* 文案。
- 输出：品牌化 hero 左栏 + 新花体字体接入 + 新价值主张文案（中英）。

## 影响范围

- `web/app/package.json` + lockfile：新增 `@fontsource/cormorant`
- `web/app/src/app/layout.tsx`：引入 Cormorant italic
- `web/app/src/app/globals.css`：新增 `.font-slogan`
- `web/app/src/app/page.tsx`：hero 左栏改造
- `web/app/src/lib/i18n.tsx`：重写 `home.description`（中英）

## 约束 / 风险

- Dockerfile 用 `npm ci`，新依赖须进 lockfile（已 `npm install` 同步）。
- bg-clip-text 金色渐变 + 花体斜体 'p' 降部易裁切 → `leading-[1.15] pb-1` 留量。

## 验收

- hero 左栏显示大金标 + 金色花体「Code Scalpel」+ 中/英一句话价值主张；原标题/kicker 消失。
- `next build` 通过；3000 线上截图确认花体渲染正确、无裁切、右栏预览卡仍在。

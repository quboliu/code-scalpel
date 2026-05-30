# 01 需求分析

## 背景

首页 hero 区视觉偏静态。希望在 hero 背后加一层「滚动代码符号」装饰背景，营造「代码 / 图谱
平台」的氛围感，但不干扰主内容阅读。

## 目标

- 全屏装饰组件：多行横向滚动的代码符号 / 关键字，奇偶行反向滚动形成视差。
- 仅装饰，不可交互（`pointer-events: none` / `user-select: none`）。
- 中心通过 radial gradient 渐隐，让 hero 主内容区保持干净，符号只在四周边缘隐约浮现。
- 纯 CSS `transform: translateX()` 动画，零 JS 运行时开销，不引入 Canvas/WebGL/动画库。

## 非目标

- 不改 hero 文案 / 布局 / CTA。
- 不做随机化（项目 sandbox 禁用 `Math.random`，且无关需求）。

## 输入输出

- 输入：无（纯静态装饰）。
- 输出：hero `<section>` 背后多出一层滚动代码层 + 中心渐隐遮罩。

## 影响范围

- 新增 `web/app/src/components/decor/code-ticker-background.tsx`
- `web/app/src/app/globals.css`：新增 2 个 keyframes + 行样式 + 渐隐遮罩样式
- `web/app/src/app/page.tsx`：hero `<section>` 内挂载组件 + 遮罩

## 约束

- monospace 字体走项目既有 `font-mono`（Maple Mono）。
- 暗色模式按项目 `class` 策略提供 `.dark` 变体配色。
- 文本极低透明度（浅色 `rgba(40,60,140,0.075)` / 深色 `rgba(160,185,255,0.07)`）。

## 风险

- 多行无限动画的 GPU/重绘开销 → 用 `transform` + `will-change`，并尊重 `prefers-reduced-motion`。
- 无缝循环错位 → span 内放两份等宽内容，`translateX(-50%)` 精确对齐。

## 验收

- hero 背后可见极淡滚动代码、奇偶反向、各行速度略不同；中心干净、边缘隐约。
- 主内容（标题/按钮/统计）不被遮挡、可点击。
- `next build` 通过；3000 线上无头截图确认效果。

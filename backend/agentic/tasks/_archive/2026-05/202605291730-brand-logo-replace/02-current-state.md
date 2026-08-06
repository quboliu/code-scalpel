# 02 现状分析 — 旧 logo 与品牌名落点

## 旧 logo 落点（仅 2 处图形资产）

1. **navbar 品牌标**：`web/app/src/components/layout/logo.tsx`
   - 32×32 内联 SVG（`cs-logo-bg` 渐变圆角方块 + `cs-logo-slice` 渐变刀片 + 三彩点）
   - 被 `top-navbar.tsx:32` import，`:74` 以 `<Logo className="h-8 w-8 shrink-0" />`（32px）渲染
   - 右侧 `:75` 有品牌文字 `Code Scalpel`

2. **favicon**：`web/app/public/favicon.svg`（同款刀片图案的 SVG）
   - 由 `web/app/src/app/layout.tsx:19-21` 的 `metadata.icons = { icon: '/favicon.svg' }` 引用
   - 无 apple-touch-icon、无 manifest、无 og-image、无 app/icon.tsx 约定文件

## 中文名「码脉」落点

- 全仓 grep「码脉」**零结果** —— UI 当前本就只显示英文「Code Scalpel」。
- 故「放弃中文名」在代码层为零改动，只需保持现状、不引入。

## 英文名「Code Scalpel」落点（本任务保持不变）

- `layout.tsx:17` title、`top-navbar.tsx:75` 文字、i18n register.title、assistant 欢迎语、
  markmap/templates 模板、grafana dashboard 标题等 —— 均保留，不动。

## 结论

图形替换只需动 logo.tsx + layout.tsx + public 资产；品牌文字与「放弃中文名」均无需改文本。

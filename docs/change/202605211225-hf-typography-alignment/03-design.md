# 方案设计

## 文档信息

- Task ID: 202605211225-hf-typography-alignment
- 日期: 2026-05-21

## 候选方案对比

### 方案 A: 只调导航字号

优点:

- 改动小。

缺点:

- 全站仍是 Inter，不符合“全部先模仿”。
- 首页和业务页仍有明显割裂。

结论: 不采用。

### 方案 B: 使用系统字体栈模拟

优点:

- 不新增依赖。

缺点:

- Hugging Face 明确使用 Source Sans Pro，系统字体模拟不够接近。
- 不同系统上视觉差异大。

结论: 不采用。

### 方案 C: 引入 Source Sans Pro，并调整关键页面字号

优点:

- 与 Hugging Face computed style 最接近。
- 全局影响可控。
- 能明显改善顶栏、首页和 Codesets 页观感。

缺点:

- 新增字体依赖。
- 需要更新 lockfile。

结论: 采用。

## 最终方案

1. 引入 `@fontsource/source-sans-pro`。
2. 移除根布局中的 Inter next/font 配置。
3. 将 Tailwind `fontFamily.sans` 改为 Source Sans Pro 优先。
4. 在 `globals.css` 设置 body 默认 16px / 24px / 400 / normal letter-spacing。
5. 顶栏高度调到 64px，导航延续 Hugging Face 的 16px / 24px 节奏，但普通项提升到 `font-medium` 与更深文本色；当前项维持 `font-semibold`。
6. `Code Scalpel` 品牌名在顶栏提升到 18px / 28px / 600，Logo 略微放大，使产品名比菜单项更有层级。
7. 首页 hero 字号收敛到 HF 的 48px 节奏，导航文字调为 16px。
8. Codesets 页标题、统计、搜索、卡片标题和描述字号向 HF Models/Datasets 列表靠拢。
9. 承接上一条用户反馈，保留已重写的首页 hero 文案。

## 变更点清单

- `web/app/package.json` / `package-lock.json`: 新增 Source Sans Pro 字体依赖。
- `web/app/src/app/layout.tsx`: 移除 Inter，导入 Source Sans Pro 字体权重。
- `web/app/tailwind.config.js`: 更新 sans 字体栈。
- `web/app/src/app/globals.css`: 设置全局字体节奏。
- `web/app/src/components/layout/top-navbar.tsx`: 调整 header 高度、导航字号、菜单字重、品牌字号字重和图标尺寸。
- `web/app/src/app/page.tsx`: 调整首页顶部导航和 hero 字号。
- `web/app/src/app/(dashboard)/codesets/page.tsx`: 调整页面标题、按钮、统计、搜索和卡片文本。
- `web/app/src/lib/i18n.tsx`: 保留首页文案修正。

## 兼容性影响

- 不改变路由和数据请求。
- 中文字符会走系统 fallback，不会由 Source Sans Pro 渲染中文。
- 导航高度从 56px 到 64px，页面可用高度略有变化，但更接近 Hugging Face。

## 回滚方案

- 移除 `@fontsource/source-sans-pro`。
- 恢复 `Inter` next/font 和 Tailwind 字体栈。
- 恢复顶栏、首页和 Codesets 页字号类名。

## 验证方案

- `npm run build`
- 重启 `npm run dev -- -H 0.0.0.0 -p 3002`
- 浏览器截图验证首页和 `/codesets`。
- 使用 computed style 确认本项目 body / nav 使用 Source Sans Pro。

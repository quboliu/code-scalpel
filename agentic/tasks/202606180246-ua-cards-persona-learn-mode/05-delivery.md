# 05 交付总结

本任务已闭环。

## 需求分析摘要

Cards 视图需要补齐 UA 原生的 Persona / Learn 交互语义：顶部“概览 / 学习 / 深入”不应只是按钮动作，而应是稳定阅读模式；学习模式下右侧侧栏要像 UA 一样展示项目导览。

## 现状分析摘要

原实现已有三段按钮和基础 tour，但没有显式 persona 状态。点击“学习”会直接启动 tour；点击“深入”只是 fit view；侧栏只根据 selection 或 info/files/trail tab 展示内容，没有独立 LearnPanel。

## 设计方案摘要

新增 `CardsPersonaMode = overview | learn | deepDive`，由 `useCardsPersonaMode` 管理。Header 三段按钮驱动 persona；Sidebar 在 info tab 空闲时按 persona 展示 ProjectOverviewPanel、CardsLearnPanel 或 CardsDeepDivePanel。Tour 操作会自动进入 Learn 模式。

## 实施内容

- 新增 `useCardsPersonaMode.ts`。
- 新增 `CardsLearnPanel.tsx`，提供未开始、进行中、无 tour 三种状态。
- 新增 `CardsDeepDivePanel.tsx`，提供深度阅读入口、关系指标、路径和筛选动作。
- `CardsHeader.tsx` 使用显式 persona active 态，并拆分 Overview / Learn / Deep Dive 动作。
- `CardsSidebar.tsx` 接入 persona 内容选择，并修正为 Info + LearnPanel 叠放，保持 selection 优先但不丢 Learn。
- `CardsGraphView.tsx` 串联 persona 与 tour，Overview 结束 tour 并回到项目概览，Tour step 会切入 Learn。
- `locales.ts` 和 `cards.module.css` 补齐中英文和样式。

## 验证结果

- `git diff --check`：通过。
- `npm run test -- ua-cards-model geojson-api`：通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- Docker frontend 重建并部署到 3000：通过。
- 真实浏览器验证：通过。Learn panel、开始/下一步/结束导览、Deep Dive panel、Overview 回归、Map 回归均可用，console error 为 0。

## 闭环结论

Cards 已具备 UA 式 Persona / Learn 侧栏语义，并部署到 `http://192.168.67.3:3000`。本任务无后端和数据库变更；回滚本任务提交即可撤销。

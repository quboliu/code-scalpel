# 01 需求分析

## 文档信息

- Task ID: 202606172345-ua-cards-shell-state
- 需求标题: Cards 视图 UA Shell 与画布外壳继续拆分
- 日期: 2026-06-17
- 负责人: Codex

## 1. 需求背景

上一切片 `202606172304-ua-cards-architecture-refactor` 已将 Search、Filter、Path Finder、Code Viewer、Info Panels 与可见图派生逻辑从 `CardsGraphView.tsx` 拆出，并部署到 3000。用户确认外部访问恢复后要求继续推进。

UA 源码中 `App.tsx` / `DashboardContent` 将 header、search、graph view、sidebar、modal、onboarding 等区域作为清晰工作台结构组织。当前本项目 Cards 仍把 header、breadcrumb、React Flow 画布、tour overlay、onboarding 写在同一个主文件内，后续接 Theme、Keyboard、Export、Diff、Mobile 时仍会再次变大。

## 2. 目标与非目标

### 2.1 目标

- 将 Cards header / breadcrumb / onboarding / graph canvas wrapper 从 `CardsGraphView.tsx` 中拆为独立模块。
- 保持现有行为不回退：Cards 页面、Map 切换、搜索、筛选、路径弹窗、侧栏继续可用。
- 为后续 `CardsDashboardShell`、统一状态真源、Keyboard registry、Theme engine 铺接口。
- 部署到 3000 并做真实浏览器冒烟。

### 2.2 非目标

- 本切片不实现完整 Zustand store。
- 本切片不实现 UA 全量 ThemePicker、ExportMenu、Diff、LearnPanel、MobileLayout。
- 本切片不改变后端接口和图谱数据 contract。

## 3. 用户故事

1. 作为开发者，我希望 Cards 顶层外壳拆成独立模块，以便后续继续接 UA 功能时不改动主画布编排。
2. 作为用户，我希望 Cards 页面现有交互不退化，以便持续在 3000 上验收。
3. 作为后续功能实现者，我希望 Header、Breadcrumb、Canvas、Onboarding 有稳定 interface，以便接 Theme、Keyboard、Diff、Mobile 时不继续堆进主文件。

## 4. 输入与输出

### 4.1 输入

- 已有 Cards model 与 locale。
- 已有 React Flow nodes/edges 派生结果。
- 已有 UA parity matrix。

### 4.2 输出

- 新的 Cards shell/canvas 相关模块。
- 更新后的任务文档和验证记录。
- 3000 最新部署。

## 5. 影响范围

- 前端 Cards 视图模块。
- 不影响默认 MapLibre `view=map`。
- 不影响后端服务、数据库、部署配置。

## 6. 约束与风险

- 仅做行为保持式重构，不能在外壳拆分时改变导航语义。
- Header props 可能过多，需控制在“UI intent”层，不把 model 全部泄漏给 header。
- React Flow provider 内部 hook 仍需留在 provider 下。

## 7. 验收标准

- `CardsGraphView.tsx` 继续瘦身，Header/Breadcrumb/Canvas/Onboarding 独立。
- `npm run test -- ua-cards-model geojson-api` 通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- 3000 Cards 真实浏览器冒烟无 console error。
- Map/Cards 切换不回退。

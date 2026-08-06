# 03 方案设计

## 候选方案

### 方案 A：只把 ProjectOverviewPanel 拆成两个子块

改动小，但仍没有明确 persona 状态，“学习 / 深入”继续是按钮动作，不是阅读模式。

### 方案 B：新增 persona hook 和 Learn panel

新增 `CardsPersonaMode = overview | learn | deepDive`。Header 三段按钮切换 persona；Sidebar 根据 persona 和 selection 选择内容。新增 `CardsLearnPanel` 对标 UA LearnPanel。

### 方案 C：直接引入 Zustand 全局 store

更接近 UA，但当前 Cards 已拆成局部 hooks。为本切片引入全局 store 会扩大改动面，暂不必要。

## 最终方案

采用方案 B。

## 交互规则

- Header 三段按钮：
  - `overview`：进入概览模式，结束 tour，回到项目概览。
  - `learn`：进入学习模式。若 tour 未启动，侧栏展示 tour 列表和开始按钮；点击开始后启动第 1 步。
  - `deepDive`：进入深入模式，保留当前图层/选择并 fit view，侧栏空闲时显示深度概览。
- Tour 启动或 step 切换时，persona 自动变为 `learn`。
- Tour 结束时保留 `learn` 模式，侧栏回到未开始 tour 状态，方便重新开始。
- selection 优先级：
  - 有 selection：InfoPanel 优先。
  - 无 selection 且 side tab 为 `files` 或 `trail`：展示对应 tab。
  - 无 selection 且 side tab 为 `info`：根据 persona 展示 LearnPanel / ProjectOverviewPanel / DeepDivePanel。

## 组件设计

- `useCardsPersonaMode`
  - 管理 `personaMode`
  - 提供 `setOverviewMode`、`setLearnMode`、`setDeepDiveMode`
- `CardsLearnPanel`
  - 未开始：项目导览标题、步骤数、开始按钮、步骤列表。
  - 进行中：进度、当前 layer 简介、上一/下一步、结束按钮、相关 layer 列表。
- `CardsDeepDivePanel`
  - 本轮先给出稳定的深度阅读入口：top connected、关系总量、可用下一步动作。
  - 不做 LLM 解释，不做 Domain/Knowledge。

## 变更点

- `CardsGraphView.tsx`：接入 persona mode，包一层 tour 操作使其同步 learn mode。
- `CardsHeader.tsx`：用显式 persona 控制 active 态和按钮事件。
- `CardsSidebar.tsx`：新增 persona props，决定 info tab 空闲内容。
- 新增 `CardsLearnPanel.tsx`，必要时新增 `CardsDeepDivePanel.tsx`。
- `CardsProjectOverviewPanel.tsx`：去掉或弱化 tour 内容，只保留概览职责。
- `locales.ts` 和 CSS：补齐文案和样式。

## 回滚

回滚本任务 commit 即可。该任务不改后端数据。

## 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up 到 3000
- Puppeteer：
  - 点击“学习”，断言 Learn panel 出现。
  - 点击开始 tour，断言浮动 tour 和 active step 出现。
  - 点击下一步/结束，断言状态变化。
  - 点击“概览”，断言 ProjectOverviewPanel 出现。
  - 切回 `view=map` 正常，console error 为 0。

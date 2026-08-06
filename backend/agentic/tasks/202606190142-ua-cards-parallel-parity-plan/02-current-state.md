# 现状分析

## 当前主线状态

- 当前分支：`main`。
- 主线最新已推送到 `origin/main`，最近 Cards 相关提交为：
  - `23278392 feat(graph): 对齐 Cards 节点色彩语义`
  - `3df34353 docs(agentic): 记录 Cards 色彩语义推送`
  - `26207a40 fix(graph): 稳定 Cards 符号 reveal 详情`
  - `937b8504 docs(agentic): 记录 Cards 符号 reveal 推送`
- 工作区存在两个历史任务的无关脏文件，本轮不触碰：
  - `agentic/tasks/202606052249-skills-card-size-popover/commands.md`
  - `agentic/tasks/202606060048-homepage-redesign/mockups/v2/hero-frontend-replication.prompt.md`

## UA 参考源码位置

- 本仓库内 UA 参考路径：`agentic/references/understand-anything`。
- 关键参考文件包括：
  - `components/GraphView.tsx`
  - `components/NodeInfo.tsx`
  - `components/ProjectOverview.tsx`
  - `components/OnboardingOverlay.tsx`
  - `components/SearchBar.tsx`
  - `components/FileExplorer.tsx`
  - `components/Breadcrumb.tsx`
  - `components/ThemePicker.tsx`
  - `themes/ThemeContext.tsx`

## 本地 Cards 关键实现位置

- 入口：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- 主容器：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 画布：`CardsGraphCanvas.tsx`、`CardsNodes.tsx`、`CardsDomainGraphCanvas.tsx`
- 信息面板：`CardsSelectionInfoPanel.tsx`、`CardsRelationshipPanel.tsx`、`CardsProjectOverviewPanel.tsx`
- 搜索与导航：`CardsSearchBar.tsx`、`useCardsSearch.ts`、`useCardsNavigation.ts`
- 主题与国际化：`useCardsTheme.ts`、`cardsThemeEngine.ts`、`locales.ts`
- 命令与快捷键：`CardsCommandPalette.tsx`、`cardsCommandRegistry.tsx`、`cardsShortcutRegistry.ts`

## 已完成能力概览

- Cards 视图入口已经进入主线，并部署到 3000。
- UA 风格基础壳层、主题、语言切换、搜索、文件树、基础节点信息、关系面板、命令面板、导出、diff、pathfinder、code viewer、移动端抽屉等能力已有实现。
- 节点色彩语义已经迁移到 UA CSS 变量体系。
- 搜索、侧栏、domain、pathfinder reveal 到符号时，已能自动提升到 symbol detail level，避免符号命中后不可见。

## 当前主要缺口

- NodeInfo 的细节完整度仍不足。
- ProjectOverview 的项目元信息、统计呈现和 UA 细节仍不足。
- Onboarding 的关闭、已读、持久化状态仍需对齐。
- drill-in/back/history trail 需要继续贴近 UA 源码行为。
- domain/knowledge view 的完整 UI 仍不够。
- 视觉 1:1 仍有差距，包括间距、hover/focus 动效、线条、面板层级。
- 缺少完整 UA parity e2e 门禁。

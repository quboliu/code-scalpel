# 现状分析

## 当前测试结构

Cards 相关测试集中在 `web/app/src/__tests__/codesets/`，已有覆盖包括：

- `ua-cards-dashboard-shell.test.tsx`：验证 dashboard shell 槽位和 chrome state。
- `ua-cards-onboarding-dismiss-parity.test.tsx`：验证 onboarding dismiss localStorage 语义。
- `ua-cards-selection-info-panel.test.tsx`：验证 InfoPanel 空态、package / file / symbol 详情和一跳关系分组。
- `ua-cards-detail-level.test.tsx`：验证细节层级切换和 symbol reveal promotion。
- `ua-cards-search-keyboard-navigation.test.tsx`：验证 SearchBar 键盘导航。
- 其他测试覆盖 warning、legend、mobile controls、command registry、pathfinder feature 等单点能力。

这些测试多数是组件或纯函数层级，能定位局部回归，但没有一条从 `CardsGraphView` 公共入口出发的用户主流程 smoke。

## 当前实现入口

- Cards 主入口组件是 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`。
- `CardsGraphView` 组合 header、search、warning、canvas、sidebar、overlay、command palette、path finder 与 onboarding。
- 搜索由 `CardsSearchBar` 展示结果并通过 `onReveal` 调用 `revealSelectionWithDetail`。
- 详情由 `CardsSidebar` 下的 `InfoPanel` 展示；symbol 选择会展示一跳关系面板。
- 细节层级由 `CardsDetailLevelToggle` 进入 `useCardsFilters` 状态。
- onboarding 由 `useCardsOnboarding` 读取 `code-scalpel-cards-onboarding-dismissed`，dismissed 时不显示遮罩。

## 关键路径

1. 渲染 `CardsGraphView`，传入 Cards graph model、locale 和 `onLocaleChange`。
2. `CardsGraphView` 初始展示项目概览和右侧 overview panel。
3. 用户点击语言切换按钮，外层切换 `localeCode` 和 `locale` 后重渲染。
4. 用户在搜索框输入真实 symbol 名称，`buildSearchResults` 从 model 生成结果。
5. 用户点击搜索结果，`useCardsNavigation` reveal selection，并在 sidebar 显示 InfoPanel。
6. 用户切换 symbol detail，header filter 状态更新，后续 symbol 详情仍可读。
7. 用户打开 Path panel，`CardsPathFinderModal` 在 overlay 中显示。

## 已知问题与边界

- jsdom 不提供真实 ReactFlow 画布尺寸和 pan / zoom 能力，直接使用完整 canvas 可能导致非用户流程相关的不稳定。
- 本任务目标不是验证 ReactFlow 节点实际绘制，而是验证 Cards UA 主流程和跨组件状态串接。
- 因此 smoke 测试应 mock 画布层和 ReactFlow 的 viewport API，避免把门禁绑定到布局环境。

## 上下游影响

- 上游：Cards graph model fixture 的字段必须满足搜索、导航、InfoPanel、PathFinder 的最小契约。
- 下游：CI / 本地 `vitest` 可单独运行该测试文件，也可随 `npm test` 纳入 codesets 测试集合。

# 02 现状分析

## 代码现状

- `CardsGraphView.tsx` 约 601 行。
- 已有模块：
  - `CardsHeader`
  - `CardsSearchBar`
  - `CardsGraphCanvas`
  - `CardsSidebar`
  - `CardsCodeViewer`
  - `CardsPathFinderModal`
  - `CardsOnboardingOverlay`
  - `CardsHelpOverlay`
  - `CardsCommandPalette`
  - 多个局部 hooks，例如 navigation/search/filter/path/code/theme/tour/trail。

## 当前问题

- `CardsGraphView.tsx` 仍同时承担四类职责：
  - graph 数据派生：节点、边、搜索命中、选择态、路径命中。
  - 全局 chrome 状态：theme、help、command palette、export menu。
  - command action registry。
  - UA 工作台结构 JSX：header/search/warning/main/overlays 全部在同一 return 中编排。
- Header、Sidebar、Canvas 已经是模块，但页面壳本身仍没有 seam。后续移动端或不同 dashboard layout 会直接冲击 `CardsGraphView`。
- `useCardsKeyboardShortcuts` 依赖 help/command/search/filter/path/code 等状态，chrome 状态散在主文件，后续新增快捷键会继续增加主文件耦合。

## 深度判断

- `CardsGraphView` 不是一个深模块：caller 只是页面入口，但内部暴露给维护者的认知面过大。
- `CardsHeader` 等子模块已经提供局部 leverage，但缺少统一 Shell 来承载整体 UA layout。
- 一个只包一层 `div` 的 shell 会很浅；本切片必须让 shell 承担稳定结构顺序和 slot interface，未来 mobile shell 可成为第二个 adapter。

## ADR 约束

- ADR 0027：Cards 只是 Graph View Variant，shell 重构不能改数据事实源。
- ADR 0024：关系和路径高亮事实源不能因 UI shell 重构变成第二套。
- ADR 0026：Package Island 解释和关系邻域不在本切片变化范围内。

## 结论

下一步应抽出 `CardsDashboardShell` 和 `useCardsDashboardChrome`。前者集中页面壳结构，后者集中全局 chrome 状态和动作；`CardsGraphView` 保留数据派生和 feature 编排。

# 02 现状分析

## 文档信息

- Task ID: 202606192254-ua-cards-search-command-sources
- 需求标题: UA Cards Search / Command 跨 source 定位
- 日期: 2026-06-19
- 负责人: Codex Worker D

## 1. 当前实现位置

- `CardsSearchBar.tsx` 只处理输入、mode toggle、结果列表和 reveal callback。
- `cardsVisibleGraph.ts` 提供 structural search hits/results，result 带 `scope='structure'` 和 `selection`。
- `cardsKnowledgeSearch.ts` 提供 knowledge search hits/results，result 带 `scope='knowledge'`，没有结构 selection。
- `cardsDomainGraph.ts` 已有 domain graph 数据结构、native/projected domain slices、domain PathFinder source，但没有 search。
- `CardsGraphView.tsx` 目前只在 knowledge 模式切到 knowledge search；domain 模式仍走 structural search。
- `cardsCommandRegistry.tsx` 当前只有通用命令，不接收 active view。
- `useCardsKeyboardShortcuts.ts` 已负责全局快捷键 guard；本切片不新增新的全局 key handler。

## 2. 关键路径

1. Header 更新 `graphViewMode`。
2. GraphView 根据 `graphViewMode` 渲染 structural / domain / knowledge canvas。
3. Search query 更新后：
   - knowledge 模式调用 knowledge search；
   - structural 和 domain 模式都可能调用 structural search。
4. 点击 search result 后：
   - 有 `selection` 时走 structural reveal；
   - `scope=knowledge` 时聚焦 knowledge node；
   - 没有 domain 分支。
5. Command palette 从 registry 构建 action，当前 action 没有 source context。

## 3. 数据关系

- `CardsSearchResult` 当前字段包括 `nodeId`、`label`、`type`、`detail`、`relevance`、可选 `scope`、可选 `selection`。
- Domain node 有两个相关 ID：
  - graph node ID: `node.id`，用于 native domain graph selection 和 path。
  - `data.sourceNodeId`，用于映射结构图 package/file/layer。
- Projected domain 的现有 canvas click 行为仍以 `sourceNodeId` 驱动结构 selection；native domain 可直接选中 domain node ID。

## 4. 已知问题

- Domain search 是缺口。
- Result 类型没有 domain source 和 reveal target 语义。
- Command palette 缺少 view switch，PathFinder / Export / Tour 描述不说明当前 source。
- 如果为 command palette 增加键盘能力，容易和现有 shortcut hook 重叠；本切片不新增全局 handler。

## 5. 影响上下游

- 上游: `CardsGraphViewMode`、native/projected domain graph、knowledge graph。
- 下游: SearchBar reveal、domain canvas search highlight、PathFinder、Export、Tour。
- 并行切片: navigation/details/export 可能修改 GraphView 附近逻辑，需要保持最小 diff。

## 6. 结论

采用新增 domain search lib + 扩展 result contract + GraphView 最小 source 分发 + command registry view-aware context。键盘层保持现有 hook，不新增抢键点。

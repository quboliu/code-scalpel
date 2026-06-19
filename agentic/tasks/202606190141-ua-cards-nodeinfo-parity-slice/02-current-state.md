# 现状分析

## UA 参考源码

用户指定路径 `agentic/references/understand-anything` 在当前 worktree 中不存在，`agentic/references/` 只有 `.gitignore` 和 `README.md`。已根据 `docs/research/reference-understand-anything-research.md` 找到 UA 参考仓库实际路径：

`reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/NodeInfo.tsx`

原版 UA NodeInfo 的相关行为：

- `nodeHistory` 渲染顶部历史面包屑，展示最近 3 个历史节点，并可跳回历史 index。
- `connections` 先拆出 `contains` 子节点，再把其他连接作为 `otherConnections` 展示。
- 子节点区使用 `definedInThisFile` 标题和可点击子节点卡片。
- 其他连接区对每条边计算当前节点是否 source，显示 `→` / `←` 方向和 `getDirectionalLabel(edge.type, isSource, t)` 后的方向语义。
- 知识图谱节点额外拆分 wikilinks/backlinks，属于 related grouping 的专用形态。

本仓库 `_v2/components/NodeInfo.tsx` 也已有 UA 风格的 `EdgeList`，分别渲染 outgoing 和 incoming，说明方向分组是本项目已有对齐方向。

## Cards 现状

`CardsSelectionInfoPanel.tsx` 已按 selection kind 渲染：

- 空态 graph metrics。
- layer/package/file/symbol 的身份卡与指标。
- package/file 的 child 列表。
- file/symbol 的 source locator。
- symbol 仍保留单独 incoming/outgoing `RelationList`。
- 多个 selection kind 都会嵌入 `CardsRelationshipPanel`。

`CardsRelationshipPanel.tsx` 当前行为：

- 从 `overviewEdges`、`packageOverviewByLayer`、`detailByPackage` 收集非 hierarchy 边。
- 只筛选 source 或 target 等于当前 selection nodeId 的一跳边。
- 每条关系解析 related node、related kind、方向箭头、relType、scope、aggregated、路径说明、实体路径。
- 以一个扁平列表展示最多 12 条关系。
- 排序为非聚合优先，然后 `relType`，再 `relatedLabel`。

`CardsNavigationHistoryStrip.tsx` 已经有独立历史条：

- 展示最近 3 个历史 context。
- 支持 back 与点击历史项。
- 该功能已独立于 InfoPanel 存在，不适合作为本轮最小切片。

## 已知问题

- `CardsRelationshipPanel` 的一跳关系缺少 UA NodeInfo 的方向层级；入边和出边混在同一列表里。
- 关系类型只在行内展示，没有组级计数，用户无法先扫读调用类型分布。
- `MAX_RELATIONSHIP_ROWS` 当前对扁平列表生效；改成分组后需要定义整体截断策略，避免突然放大列表。

## 上下游影响

- 上游：`CardsGraphModel` 已提供足够数据，不需要改模型构建。
- 下游：InfoPanel 渲染和测试会感知 DOM 结构变化。
- UX：同样一批关系会变成分组块，信息密度略高，但点击行为应保持一致。

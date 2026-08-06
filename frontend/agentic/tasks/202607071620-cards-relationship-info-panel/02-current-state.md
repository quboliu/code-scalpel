# Cards Relationship Info Panel 现状

## 现有实现

- `CardsRelationshipPanel.tsx` 同时负责关系收集、端点解析、分组排序与渲染。
- 关系行来自 `overviewEdges`、`packageOverviewByLayer`、`detailByPackage` 的非 hierarchy 边。
- 行过滤条件是 `edge.source === selection.nodeId || edge.target === selection.nodeId`。
- `InfoPanel` 在 layer/package/file/symbol 四个分支里分别渲染指标，再挂 `CardsRelationshipPanel`。

## 问题

- 关系信息没有纯领域模块，prompt、chat、panel 各自整理上下文。
- package/file 的关系可见性受投影层级影响：如果边落在子 symbol 或文件节点上，当前面板不会稳定展示。
- 内聚性 / 耦合性没有成为一等关系摘要，只分散在 identity card 和 MetricGrid。
- 组件内 helper 难以单测，也不利于后续接入原生 `RelationshipPath` / `RoadSegment`。

## 约束

- ADR 0024 / 0027 / 0028 要求 Cards 继续作为同一图事实源的视图投影，不允许发明新路线语义。
- 现有前端模型没有原生 `RelationshipPath` 类型，当前切片只能把已有一跳关系整理成确定性路径说明。
- 不触碰正式前端 `:3000` 服务。


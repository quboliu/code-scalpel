# Cards Relationship Info Panel 重构需求

## 背景

UA Cards 架构评审把 `S-4 Relationship Info Panel` 列为当前前端重构顺序第一项。目标不是新增一条独立图语义，而是把结构视图侧栏从“节点属性列表 + 简单边列表”提升为可解释的一跳关系信息面板。

## 范围

- 只改正式前端 `code-scalpel` 的 Cards 结构视图。
- 信息来源限定为现有 `CardsGraphModel`、`CardsSelection`、`CardsRelation` 与投影后的 `CardsFlowEdge`。
- 不新增后端接口；当前没有原生 `RelationshipPath` / `RoadSegment` 前端 contract 时，v1 以现有 symbol/file/package/layer 关系事实构建一跳路径解释。
- 面板要展示：
  - 当前节点身份与统计摘要。
  - 一跳入边 / 出边分组。
  - 包、文件、符号、层级的内聚性 / 耦合性指标。
  - 每条关系的端点路径、scope、聚合状态与可点击目标。
- 关系信息构建必须抽成纯模块，React 组件只负责渲染。

## 验收

- 现有 symbol 一跳关系 UI 行为保持。
- package / file selection 能基于子 symbol 关系展示一跳关系，而不是只依赖当前 node id。
- 新增 builder 单测覆盖 package / file / symbol 关键路径。
- 跑过 Cards 相关测试、typecheck、lint、build。


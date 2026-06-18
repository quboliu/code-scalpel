# 现状分析

## UA 原生 NodeInfo

参考文件：`agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/NodeInfo.tsx`。

UA 原生能力：

- 无选中时展示选择提示。
- 有选中时展示历史 trail。
- 顶部显示 type badge 和 complexity badge。
- 展示节点标题、summary、focus 按钮。
- 对源码节点展示 file path 和 open code。
- 展示 tags、language notes、knowledge/domain 专用详情。
- 展示 child nodes 与其他 connections，连接带方向标签。

## 本地 Cards 现状

参考文件：

- `CardsSelectionInfoPanel.tsx`
- `CardsRelationshipPanel.tsx`
- `cardsVisibleGraph.ts`
- `cards.module.css`

当前能力：

- 无选中时展示空态和基础指标。
- layer/package/file/symbol 分支分别展示标题和 MetricGrid。
- package 保留内聚性指标。
- file/symbol 支持打开代码。
- 已有 `CardsRelationshipPanel` 展示一跳关系、路径解释、实体路径和跳转。
- symbol 额外展示 incoming/outgoing relation list。

缺口：

- 顶部没有 UA 风格类型 / 复杂度 badges。
- 没有统一的节点摘要卡。
- 连接方向信息分散在 MetricGrid 和关系列表里，不够像 UA NodeInfo。
- 复杂度判断目前已在上一任务中共享为 `cardsComplexityForSelection`，可直接复用。

## 约束

- Cards 数据没有 UA 的 `summary`、`tags`、`languageNotes`、`knowledgeMeta`、`domainMeta`。
- 可真实推导的信息包括：类型、复杂度、文件路径、包/文件/符号统计、内聚性、incoming/outgoing/related 数量。

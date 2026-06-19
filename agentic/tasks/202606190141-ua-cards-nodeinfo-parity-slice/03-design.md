# 方案设计

## 候选方案

### 方案 A：只增加标题文案

在扁平列表中把每行的 `directionLabel` 更明显地展示。实现最小，但仍然没有 UA NodeInfo 的方向层级，也没有 related grouping。

### 方案 B：按方向和关系类型分组

把现有 `relationshipRows` 的结果聚合为 group：`directionLabel + relType`。组头显示方向、类型和数量，组内复用现有关系行。整体仍按非聚合优先、方向、类型、label 排序，并保留最多 12 行的总量限制。

### 方案 C：新增完整历史 / child / related 三段结构

一次性把历史、child、related 都重排到 InfoPanel。覆盖面太大，容易碰到 `CardsGraphView` 状态流，不适合作为并行 worker 的薄切片。

## 最终方案

采用方案 B。它直接对齐 UA NodeInfo 中“其他连接显示方向语义”的核心细节，同时不改变 CardsGraphView，不改模型，不影响选中态生命周期。

## 实施切片

1. 在 `CardsRelationshipPanel.tsx` 中增加 `RelationshipGroup` 类型与 `groupRelationshipRows`。
2. 分组 key 使用 `directionLabel` 和 `relType`，保留行级 `relatedKind`、`scope`、`aggregated`、`entityPath`。
3. 渲染时先输出 group header，再输出组内 row。
4. 总截断仍使用 `MAX_RELATIONSHIP_ROWS`，先截断排序后的 rows，再分组，避免关系数量突然增加。
5. 在 locale 增加 group 头可读文案需要的 `relationGroup` / `relationCount`，如果可以直接用现有 `incoming`、`outgoing`、`relations` 则少加文案。
6. 在 CSS 中加入组容器和组头样式。
7. 更新 `ua-cards-selection-info-panel.test.tsx`，构造至少一条 outgoing 和一条 incoming 不同关系类型，断言分组标题、数量和点击行为。

## 变更点

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsRelationshipPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- `web/app/src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx`
- `agentic/tasks/202606190141-ua-cards-nodeinfo-parity-slice/*`

## 接口与数据结构

不修改公开接口，不修改 `CardsGraphModel`。新增类型仅限组件内部。

## 兼容性

- `data-testid="ua-cards-relationship-panel"` 保持不变。
- `data-testid="ua-cards-relationship-row"` 保持不变。
- `onPick(row.relatedNodeId)` 保持不变。
- 无关系空态保持不变。

## 回滚方案

回滚本次 commit 即可恢复扁平列表。由于不涉及持久化、接口或后端数据，回滚风险低。

## 验证方案

- 目标测试：`ua-cards-selection-info-panel.test.tsx`。
- 必要前端验证：运行相关测试包或单测过滤。
- 必要 lint/typecheck：根据仓库脚本选择 `web/app` 可执行的 lint/typecheck；若环境已有已知无关失败，需要记录。

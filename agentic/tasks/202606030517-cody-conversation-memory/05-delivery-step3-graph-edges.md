# 05 交付 · Step 3 · QA graph 面板 edges 补齐（零降级最后一项）

## 任务目标

修复 live 实测的降级：QA（`UNIFIED_QA_ENABLED=true`）执行
`MATCH (a)-[r:CALLS]->(b) RETURN a,r,b LIMIT 5` 时 SSE `graph` 事件 **edges=null**——cypher 显式返回
了关系对象却没成边。要求 edges 在两种情况都真填，功能只升级不降级。

## 根因（一手证据）

- **根因 A**：`serializeCypherValue`（`pkg/graph/neo4j/client.go`）对 `neo4j.Relationship` 只产
  `_type`+`_props`，**丢掉了 `StartElementId`/`EndElementId`**（驱动 `dbtype.Relationship` 实际带这两个
  字段）。下游永远无法从 cypher 行重建边的 source/target。
- **根因 B**：序列化的 `neo4j.Node` 不含 elementId，节点 id 用的是领域 `id`（如 hash）；而
  `GetSubgraphByEntityIDs` 全程以 `elementId(n)` 为键。两条路 ID 空间错配，纯 cypher-返回节点喂子图取不到边。

## 变更说明（已完成项）

### 1. `pkg/graph/neo4j/client.go` · `serializeCypherValue`

- `neo4j.Node`：在 `_labels` 外补 `_elementId`（领域 props 原样保留，cypher 表不回退）。
- `neo4j.Relationship`：补 `_startElementId / _endElementId / _elementId`，保留 `_type / _props`。

### 2. `pkg/api/graph/unified_qa_panels.go`

- `harvestGraphValue`：递归时既识别节点（`_labels`）也识别关系（`_startElementId`）。
- `addNodeFromMap`：node.id 优先取 `_elementId`（与子图边、cypher 关系起止 id 同空间）；领域 `id` 仍入
  props；用 `_elementId` 喂 `collectEntityID`，使 ≥2 个 cypher 节点也能触发子图补边。
- 新增 `addEdgeFromMap`：把关系 map 解析成 `{source,target,type}` 边（**path #1：cypher 行内关系直接成边**）。
- `addCypherResult`：harvest 后改走 `enrichEdgesAndEmitGraph`（**path #2：节点 elementId ≥2 触发
  `GetSubgraphByEntityIDs` 补边**）。

### 3. 单测（真实形状）

- `pkg/graph/neo4j/serialize_cypher_test.go`：用真实驱动 `neo4j.Node`/`neo4j.Relationship`，断言
  `_elementId` / `_startElementId` / `_endElementId` / `_type` 序列化形状（锁根因回归）。
- `pkg/api/graph/unified_qa_panels_test.go`（追加 2 例）：
  - `TestPanelExecuteCypherRelationshipRowFillsEdges`：构造含 relationship 行的真实
    `*neo4jclient.CypherQueryResult`，断言 edges 真填、source/target=起止 elementId、type=CALLS、连得上节点。
  - `TestPanelExecuteCypherNodesOnlyTriggersSubgraphEdges`：纯节点 cypher + fake subgraph，断言以
    elementId 调子图、补出 REFERENCES 边。

## 对齐前端契约

`graph.edges` = `{source,target,type}`（以前端消费为准，与旧 `enrichResponseWithGraph`→
`GetSubgraphByEntityIDs` 的 `Edge{Source,Target,Type}` 一致）。两条补边路均产出该形状，source/target 统一
在 elementId 空间，与节点 id 同空间可连线。

## 双执行路确认

native-loop（`loop.go:905`）与 planner（`engine.go:1425`）都在 `StepCompleteData.Result` 挂
`*neo4jclient.CypherQueryResult` typed result；panel 在 typed result 层消费，两路自动覆盖，typed result
挂载未回退。

## 验证结果

- `go build ./...`：EXIT=0。
- `go vet ./pkg/api/graph/... ./pkg/agent/...`：无输出。
- `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/graph/neo4j/...`：全 ok。
- 新边用例 verbose 全 PASS（关系行成边 / 纯节点子图补边 / 序列化形状）。
- 既有 `TestPanelExecuteCypherBackfillsCypherAndGraph`（nodes）仍 PASS——nodes 不回退；其它面板
  （sources / cypher 表 / pipeline / hybrid retrieve / fallback）全部 PASS。

## 闭环结论

零降级最后一项 graph edges 已补齐：path #1（cypher 关系对象直接成边）+ path #2（节点 elementId ≥2 触发
子图补边）双路真填，对齐前端契约，仍在 `UNIFIED_QA_ENABLED` flag 后，核心统一契约 / cypher 表 / nodes /
其它面板不动。代码侧闭环。**症状级 live 复验**（重跑同一 cypher 看 SSE `graph.edges` 非 null）受"绝不
docker/live"约束未在本次执行，建议解禁后由主持者在隔离栈或 live 复跑确认。

# 03 设计 · Step 3 · QA graph 面板 edges 补齐（零降级最后一项）

## 背景与硬证据（live repro）

QA（`UNIFIED_QA_ENABLED=true`）问"执行 cypher：`MATCH (a)-[r:CALLS]->(b) RETURN a,r,b LIMIT 5`"，
SSE 的 `graph` 事件实测 **`nodes=2, edges=null`**。cypher 显式返回了 `r:CALLS` 关系，但 edges 没被填。

## 根因（一手证据，来自代码 + 驱动类型，不靠推演）

### 根因 A：cypher 关系序列化丢起止节点

`pkg/graph/neo4j/client.go:2330` 的 `serializeCypherValue` 对 `neo4j.Relationship` 只产出：

```go
case neo4j.Relationship:
    return map[string]any{"_type": v.Type, "_props": v.Props}
```

但驱动 `neo4j-go-driver/v5/dbtype.Relationship`（`graph.go:50-62`）实际带：
`ElementId / StartElementId / EndElementId / Type / Props`。
序列化**丢掉了 StartElementId / EndElementId**，下游永远无法从 cypher 行重建一条边的 source/target。

### 根因 B：cypher 节点序列化丢 elementId，两条路 ID 空间错配

`serializeCypherValue` 对 `neo4j.Node` 只产出 `_labels` + 节点的**领域属性 props**（其中 `id` 是领域
id，例如 hash），**不含 neo4j elementId**。

而 `GetSubgraphByEntityIDs`（`client.go:2048`）的 node/edge 查询全部以 **`elementId(n)`** 为键
（`RETURN elementId(n) AS id` / `elementId(a) AS src`）。`SearchEntities` 返回的 `EntitySummary.ID`
也是 `elementId(n)`（`analysis.go:1000/1032`）——所以**实体工具路**的节点 id 与子图边的 source/target
天然对齐（都是 elementId）。

但 **cypher 路**的节点 id 是领域 id，喂进 `GetSubgraphByEntityIDs` 既匹配不到节点、也取不到边
（path #2 对纯 cypher-返回节点失效）。

## 方案

**统一到 elementId 空间**（neo4j 规范序列化形状），双管齐下：

### 变更点 1：`serializeCypherValue` 补全（client.go）

- `neo4j.Node`：在 `_labels` 之外补 `_elementId: v.ElementId`（不动既有领域 props，cypher 表不回退）。
- `neo4j.Relationship`：补 `_startElementId / _endElementId / _elementId`，保留 `_type / _props`。

这是**升级而非降级**：cypher 表渲染原始 rows，新增 key 是 additive，唯一消费这些标记的是 panels
的 `harvestGraphValue`。

### 变更点 2：panels `harvestGraphValue` 解析关系 + 节点用 elementId（unified_qa_panels.go）

- `addNodeFromMap`：优先用 `_elementId` 作 node.id（与子图边 source/target 同空间）；领域 `id` 仍写入
  props。同时把 `_elementId` 喂 `collectEntityID`，使 path #2 对 cypher 节点也生效（≥2 个即触发补边）。
- 新增 `addEdgeFromMap`：识别带 `_startElementId/_endElementId/_type` 的关系 map，直接 `addGraphEdge`
  （path #1：cypher 行内关系对象直接成边）。
- `harvestGraphValue` 在递归时既尝试 node 也尝试 relationship 形态。

### 对齐前端契约

前端 `graph.edges` 契约为 `{source,target,type}`（以前端消费为准，与旧
`enrichResponseWithGraph`→`GetSubgraphByEntityIDs` 的 `Edge{Source,Target,Type}` 一致）。
`addGraphEdge` 已产出该形状；relationship 解析填同样字段，source/target 用 startElementId/endElementId
（与子图边、与 cypher 节点的 `_elementId` 同空间，前端可连线）。

## 双执行路

native-loop（`loop.go:905`）与 planner（`engine.go:1425`）都在 `StepCompleteData.Result` 挂
`*neo4jclient.CypherQueryResult` typed result。panel 在 typed result 层消费，两路自动覆盖，不回退。

## 兼容性 / 回滚

- 仍在 `UNIFIED_QA_ENABLED` flag 后；核心统一契约、cypher 表、nodes、其它面板不动。
- 回滚：revert 两个文件即可，无 schema / 接口变更。

## 验证

- `go build ./...` + `go vet ./pkg/api/graph/... ./pkg/agent/...`
- `go test ./pkg/api/graph/... ./pkg/agent/...`
- 单测用**真实形状**：构造含 relationship 行的 `*neo4jclient.CypherQueryResult`（`_type/_startElementId/_endElementId`）
  + fake subgraph，断言 edges 真填且 source/target/type 正确；并覆盖"纯 cypher 节点经 _elementId 触发子图补边"。
- 绝不 docker/live。

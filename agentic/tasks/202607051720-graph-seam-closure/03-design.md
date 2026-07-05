# 03 方案设计

- **task-id**：202607051720-graph-seam-closure
- **分工**：接口 Claude 定稿（本文档），实施派 codex，Claude 重点 review MCP 形状映射，haiku subagent 做映射对账二审。

## 设计原则

沿用本仓既有范式：**消费者侧角色接口**（consumer-side interface），不做 75 方法大接口；composition root（cmd/、router.go、readmodel.NewNeo4j、neo4jstore）持具体类型是正确的，不动。

## 接口定稿

**1. 三个新 reader（`pkg/graph/query`，签名镜像 Client 现签名，域类型随包迁移或别名引用）**
```go
// FlowReader 提供关键执行流读取（artifact 结构画像用）。
type FlowReader interface {
    KeyFlows(ctx context.Context, projectID string, numFlows, maxDepth, maxEdges int) ([]neo4jgraph.KeyFlowData, error)
}
// TypeSurfaceReader 提供类型关系与接口表面读取（artifact 结构画像用）。
type TypeSurfaceReader interface {
    TypeRelations(ctx context.Context, projectID string, maxTypes, maxMethods int) (neo4jgraph.TypeRelations, error)
    InterfaceSurface(ctx context.Context, projectID string, maxIfaces, maxFuncs int) (neo4jgraph.InterfaceSurface, error)
}
```
（`neo4jgraph` = 现 `pkg/graph/neo4j` 包别名——返回类型暂留原包，避免大迁移；与既有 reader 引用 Client 域类型的现状一致。）
neo4jstore 补两个 adapter；`readmodel.Readers` 增 `Flow`、`TypeSurface` 两字段 + getter；`NewNeo4j` 注册。

**2. 写向量窄接口（消费者侧，`pkg/generation` 与 `pkg/artifact` 各自本地定义同形接口，Go duck typing 由 `*neo4j.Client` 直接满足）**
```go
// embeddingStore 是写向量路径对图存储的全部要求（分片路由层将来实现同形接口）。
type embeddingStore interface {
    EnsureVectorIndex(ctx context.Context, dimensions int) error   // 以 Client 现签名为准
    GetEntityTextsForEmbedding(ctx context.Context, projectID string, limit int) ([]neo4jgraph.EntityText, error) // 同上
    WriteEmbeddings(ctx context.Context, ...) error                // 同上（codex 按 Client 实签名镜像）
}
```
字段类型从 `*neo4j.Client` 改为本地接口；构造函数参数同步改接口类型（调用点传 Client 不变——隐式满足）。

**3. 事务逃生口（消费者侧本地定义）**
```go
// transactor 是裸 Cypher 事务逃生口——lexicon/graphtest/migrate 的最小依赖面。
type transactor interface {
    ExecuteRead(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error)
    ExecuteWrite(ctx context.Context, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error)
}
```
`pkg/lexicon`（只需 ExecuteRead 可单方法化）、`tests/graphtest`（函数参数改接口）、`scripts/migrate_v1.1_vocab.go`（同）各自本地声明所需子集。

**4. MCP 切 readmodel**
- `mcp.NewServer(model *readmodel.Model)`（或本地 getter 接口，取 `*readmodel.Model` 结构子集——**用本地接口**，与 graph.Service/agent tools 范式一致）；
- 21 个直调点改经 reader：`GetCallers→CallGraph().Callers`、`ListSnapshots→Snapshot().List`……**形状映射以 neo4jstore 既有 adapter 的转换为准**（adapter 已做过一次 Client→domain 映射，MCP 直接消费 reader 返回形状，MCP 层的 JSON 序列化如需字段调整须保持对外 JSON 不变——这是 review 重点）；
- RawAdapter 使用点改 `Raw()` reader；
- `cmd/mcp/main.go`：构造 `readmodel.NewNeo4j(client)` 传入。

**5. LayoutPrecomputer**：同包保留具体类型，加一行包注释声明「composition root 与同包实现允许持具体 Client；跨包消费者必须走接口」。

## 实施切片

1. 切片 1：三个新 reader + adapter + readmodel 注册（含最小单测：fake reader 经 readmodel 取回）；
2. 切片 2：embedder / artifact 两文件接口化（编译级重构）；
3. 切片 3：lexicon / graphtest / scripts 事务逃生口接口化；
4. 切片 4：MCP 全量切 readmodel（最大件，逐 handler 映射）；
5. 切片 5：grep 验收清单跑通（跨包 `*neo4j.Client` 仅剩白名单点）。

## 兼容性与回滚

- 全部为编译级重构，运行行为不变（reader 层复用既有 adapter 转换逻辑）；对外 API/MCP JSON 不变是硬约束；
- 回滚 revert 单 commit。

## 验证方案

1. `go build ./...` + `go vet` + 全仓单测（重点 `pkg/graph/...`、`pkg/artifact`、`pkg/lexicon`、`tests/graphtest` 编译与既有测试）；
2. grep 白名单核对（验收标准 1）；
3. 部署后冒烟：图谱查询 API 一组（callers/impact/insights）、MCP stdio 起服务列 tools、artifact/embedding 路径靠既有任务观测（不主动触发大任务，靠 server 日志无错）；
4. haiku subagent：对 MCP 21 处映射逐一对账（旧 Client 方法 ↔ 新 reader 方法 ↔ 参数/返回字段一致性）。

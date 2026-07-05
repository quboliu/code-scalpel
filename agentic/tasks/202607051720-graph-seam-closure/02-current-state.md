# 02 现状分析

- **task-id**：202607051720-graph-seam-closure
- 完整消费面盘点由 Explore agent 产出（2026-07-05），要点收录如下，方法级明细以盘点为准。

## 已建成的 seam

- **读**：`pkg/graph/query` 20 个角色 reader 接口 → `pkg/graph/query/neo4jstore` 24 个 adapter（唯一持 `*neo4j.Client` 的读实现层）→ `pkg/graph/readmodel.Model`（facade，`Readers` 聚合 20 reader；`NewNeo4j(client)` 是唯一生产 wiring 点，`NewWithReaders` 供测试 fake）；`graph.Service.ReadModel`（18 getter）与 `agent/tools.GraphReadModel`（9 getter）都是 `*readmodel.Model` 的结构子集；
- **写（worker）**：`pkg/worker/worker.go:85-93` 自定义窄接口 `graphClient`（WriteIRIncremental/CreateSnapshot/GetLatestSnapshotVersion）+ `scopedGraphClient`——写侧样板。

## 裂缝清单（跨包直持 `*neo4j.Client`）

| 消费点 | 用法 | 备注 |
| --- | --- | --- |
| `pkg/mcp/server.go:30` | 直调 21 个读方法 + `neo4jstore.NewRawAdapter` | 方法集 ≈ Navigation/Dependency/CallGraph/Relations/Quality/Snapshot 六类 reader 并集 |
| `pkg/generation/embedder.go:14` | EnsureVectorIndex / GetEntityTextsForEmbedding / WriteEmbeddings | 纯写向量 |
| `pkg/artifact/neo4j.go:15` `Neo4jEmbeddingGraph` | 同上 + 裸 ExecuteRead(:394) | 写向量 + 一处裸读 |
| `pkg/artifact/neo4j.go:26` `Neo4jProjectStructureLoader` | 8 个读方法，其中 GetKeyFlows(:521)/GetTypeRelations(:672)/GetInterfaceSurface(:828) **无对应 reader** | 需补 3 个 reader |
| `pkg/lexicon/neo4j.go:18` | 仅裸 ExecuteRead ×3 | 要事务逃生口 |
| `tests/graphtest/graph.go` | 函数参数 `*neo4j.Client`，裸 ExecuteRead | 契约断言库 |
| `scripts/migrate_v1.1_vocab.go` | 裸 ExecuteRead/ExecuteWrite | 一次性脚本 |
| `pkg/graph/neo4j/layout.go:32` LayoutPrecomputer | WriteLayout/ReadLayoutGeometry | **同包**，非跨包裂缝 |

## 管理方法归属

- `AutoMigrate` 仅 `cmd/server/main.go:421`；`EnsureIndexes` 仅 `cmd/worker/main.go:163`；`EnsureVectorIndex` 由 embedder/artifact 懒建——管理面散在两入口 + 写向量路径。

## 测试现状

- `pkg/graph/neo4j` 8 个纯单元测试文件不碰数据库（排序/序列化/IR 校验/投影/scope 谓词），仅 2 个 `//go:build integration` 需真实 Neo4j——接口化对既有单测冲击极小；
- MCP 无独立单测（以编译 + 冒烟为回归面）。

## 关键签名（接口定稿依据）

- `GetKeyFlows(ctx, projectID string, numFlows, maxDepth, maxEdges int) ([]KeyFlowData, error)`
- `GetTypeRelations(ctx, projectID string, maxTypes, maxMethods int) (TypeRelations, error)`
- `GetInterfaceSurface(ctx, projectID string, maxIfaces, maxFuncs int) (InterfaceSurface, error)`
- `ExecuteRead/ExecuteWrite(ctx, work func(tx neo4j.ManagedTransaction) (any, error)) (any, error)`

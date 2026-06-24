# 方案设计

## 候选方案

### 方案 A：只把 schema 改为 `GraphSchemaReader`，parent context 继续直接用 Neo4j

优点：

- 改动小。

缺点：

- `pkg/rag` 仍然 import Neo4j client，目标没有闭环。
- `ContextAssembler` 仍无法完全用 fake 测试 parent context。

### 方案 B：新增 `ParentEntityReader` seam，RAG 完全依赖 query readers

新增 `query.ParentEntityReader` 与 `query.ParentEntity`，由 `neo4jstore.ParentEntityAdapter` 映射现有 `Client.GetParentEntity`，并由 `memstore.ParentEntityFake` 支撑测试。`Pipeline` 接收 `SearchReader`、`GraphSchemaReader`、`ParentEntityReader`；`ContextAssembler` 接收 `ParentEntityReader`。

优点：

- `pkg/rag` 不再知道 Neo4j client。
- schema 与 parent context 均可无 Neo4j 测试。
- 与既有 `SearchReader`、`GraphSchemaReader` seam 风格一致。

缺点：

- 需要更新 readmodel facade 与两个 composition root。

### 方案 C：让 RAG 直接接收 `readmodel.Model`

优点：

- 调用点参数更少。

缺点：

- `pkg/rag` 会依赖更宽的 readmodel facade，而不是只依赖自己需要的 role Interface。
- 测试替换粒度变粗。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/graph/query/parent_entity.go`，定义 `ParentEntity` 与 `ParentEntityReader`。
2. 新增 `pkg/graph/query/neo4jstore/parent_entity_adapter.go`，映射 `Client.GetParentEntity`。
3. 新增 `pkg/graph/query/memstore/parent_entity_fake.go` 与测试。
4. 扩展 `pkg/graph/readmodel.Model`：
   - `Readers.ParentEntity query.ParentEntityReader`
   - `NewNeo4j` 装配 `neo4jstore.NewParentEntityAdapter`
   - 增加 `ParentEntityReader()` getter。
5. 修改 `pkg/rag`：
   - `Pipeline` 删除 `neo4jClient` 字段。
   - `NewPipeline` 接收 `schema query.GraphSchemaReader` 与 `parent query.ParentEntityReader`。
   - `ContextAssembler` 删除 Neo4j client 字段，改为 `parentReader query.ParentEntityReader`。
   - `ContextAssembler` 的文件读取依赖从 concrete `*files.Service` 降成 `SourceFileReader`。
6. 修改 API router 与 worker artifact profile RAG 装配。
7. 增加/调整测试，证明 RAG 可用 fake schema/parent/source reader。

## 接口与数据结构变更

- Go 内部 interface 新增：`query.ParentEntityReader`。
- Go 内部 interface 新增：`rag.SourceFileReader`。
- RAG constructor 签名变更。
- 无 HTTP route 变更。
- 无数据库结构变更。
- 无配置项变更。

## 兼容性

- 当前是开发期内部 Go interface 收口，不保留旧 constructor 兼容层。
- RAG 运行时行为保持等价：reader 缺失或返回错误时降级为空 schema/无 parent snippet。

## 回滚方案

如发现 RAG 行为异常，可恢复 `NewPipeline` 与 `NewContextAssembler` 的 Neo4j client 参数，并移除本次新增 parent seam。由于无数据库变更，回滚仅限代码。

## 验证方案

- `rg -n "pkg/graph/neo4j|neo4jClient|\\*neo4j\\.Client" pkg/rag`
- `go test -count=1 ./pkg/rag ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/worker`
- `go build ./cmd/server ./cmd/worker`
- `git diff --check`

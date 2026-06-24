# 需求分析

## 背景

Graph HTTP module 已经完成 readmodel seam 收口，不再持有 Neo4j client。继续向外推进时，`pkg/rag` 暴露出半收口状态：retriever 已依赖 `query.SearchReader`，但 `Pipeline` 与 `ContextAssembler` 仍直接持有 `*neo4j.Client`，分别用于读取 graph schema 与 method parent entity。

## 目标

- 让 `pkg/rag` 不再 import 或持有 `pkg/graph/neo4j.Client`。
- 复用已有 `query.GraphSchemaReader`，把 RAG schema 读取迁到 readmodel/query seam。
- 新增一个很窄的 parent entity reader seam，供 `ContextAssembler` 获取 Method 的父结构体上下文。
- 把 `ContextAssembler` 对 concrete `files.Service` 的依赖降成只读源码 Interface，支撑无 API files module 的单元测试。
- 在 API router 与 worker artifact profile 上通过 Graph readmodel 或 query adapter 显式装配这些 reader。

## 非目标

- 不重构 agent tools 的 Neo4j executor。
- 不重构 artifact/lexicon/observability 的 Neo4j 直连路径。
- 不移动 Neo4j DTO 的全部所有权。
- 不修改 RAG prompt 文案、检索排序、LLM provider 行为。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护者，我希望 RAG module 的 interface 只表达它需要的读模型能力，而不是要求一个完整 Neo4j client，这样 RAG 的检索、schema、上下文装配都能在无 Neo4j 的单元测试中验证。

## 输入输出

- 输入：`query.SearchReader`、`query.GraphSchemaReader`、Neo4j `GetParentEntity` 现有行为、RAG pipeline/context 调用点。
- 输出：RAG 通过 `SearchReader`、`GraphSchemaReader`、`ParentEntityReader` 三个窄 Interface 运行。

## 影响范围

- `pkg/rag/pipeline.go`
- `pkg/rag/context.go`
- `pkg/graph/query/*`
- `pkg/graph/query/neo4jstore/*`
- `pkg/graph/query/memstore/*`
- `pkg/graph/readmodel/model.go`
- `pkg/api/router.go`
- `cmd/worker/main.go`
- `pkg/rag/*_test.go`
- 相关测试与本任务文档目录。

## 约束

- RAG module 不应知道 Neo4j client 类型。
- 新 seam 必须有 production adapter 与 in-memory fake，避免只有一个 adapter 的假 seam。
- 变更应保持行为等价：schema 失败仍降级为空 schema；parent entity 缺失仍只省略父上下文。

## 风险

- 中等风险。RAG pipeline 调用面不大，但 worker profile 产物也使用 `ContextAssembler`，必须同步装配。
- 如果 parent reader 映射字段与原 `VectorSearchResult` 不一致，Method 父上下文可能缺失；需要测试覆盖。

## 验收

- `rg -n "pkg/graph/neo4j|neo4jClient|\\*neo4j\\.Client" pkg/rag` 无匹配。
- `pkg/rag` 单元测试能在无 Neo4j client 下覆盖 schema 与 parent context。
- API router 与 worker 中 RAG 装配改为传入 query/readmodel readers。
- `go test -count=1 ./pkg/rag ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/worker` 通过。
- `go build ./cmd/server ./cmd/worker` 通过。

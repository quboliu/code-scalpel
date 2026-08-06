# 04 验证记录

## 文档信息

- Task ID: 202606241458-knowledge-query-dto-ownership
- 需求标题: 收口 Knowledge readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本轮验证覆盖 `KnowledgeReader` interface、Neo4j Knowledge adapter mapping、memstore Knowledge fake、Cards UA KnowledgeGraph 转换路径，以及 API/agent 编译回归。

## 2. 静态检查

### 2.1 Knowledge seam DTO 搜索

命令：

```bash
rg -n "neo4jclient\\.GraphData|neo4j\\.GraphData|neo4jclient\\.Node|neo4j\\.Node|neo4jclient\\.Edge|neo4j\\.Edge" \
  pkg/graph/query/knowledge.go \
  pkg/graph/query/memstore/knowledge_fake.go \
  pkg/graph/query/memstore/knowledge_fake_test.go \
  pkg/api/graph/knowledge_graph.go \
  pkg/api/graph/knowledge_graph_test.go \
  pkg/graph/query/neo4jstore/knowledge_adapter.go \
  pkg/graph/query/neo4jstore/knowledge_adapter_test.go
```

结果：

- `neo4jclient.GraphData` / `neo4jclient.Node` / `neo4jclient.Edge` 仅在 `pkg/graph/query/neo4jstore/knowledge_adapter.go` 和 `knowledge_adapter_test.go` 命中。
- `pkg/graph/query/knowledge.go` 与 `pkg/graph/query/memstore/knowledge_fake.go` 不再导入 Neo4j DTO。
- `pkg/api/graph/knowledge_graph.go` 仍把 `query.GraphEdge` 转成 `neo4j.Edge`，这是本轮有意保留的 `GraphResponse` 公共响应结构，不属于 `KnowledgeReader` seam 泄漏。

### 2.2 Diff 检查

命令：

```bash
git diff --check
```

结果：通过，无 whitespace error。

## 3. 自动化测试

### 3.1 目标包测试

命令：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

覆盖点：

- `KnowledgeReader` 新签名可被 API graph 使用。
- `KnowledgeFake` 仍可按 project scope 返回 facts 与记录 `maxNodes`。
- Neo4j Knowledge adapter mapping 单测覆盖 node/edge properties。
- KnowledgeGraph stable ID 与 layout version 行为保持。

### 3.2 API 与 agent 回归

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

### 3.3 构建验证

命令：

```bash
go build ./cmd/server
```

结果：通过。

## 4. 冒烟验证

本轮未启动服务做人工 HTTP 冒烟。原因：变更为内部 Go DTO ownership 收口，且 API graph 测试覆盖 KnowledgeGraph handler/service 核心 contract。HTTP JSON response 未改动。

## 5. 风险复核

| 风险 | 验证结论 |
| --- | --- |
| Mapping 漏掉 properties | adapter 单测覆盖 node `layout_version` / `file` 与 edge `confidence` |
| KnowledgeGraph stable ID 变化 | `TestGraphResponseFromKnowledgeFactsPreservesStableIDs` 迁移后通过 |
| Fake adapter 仍依赖 Neo4j DTO | 静态搜索确认 fake 不再导入 Neo4j DTO |

## 6. 验证结论

本任务达到验收标准。Knowledge readmodel seam 已改为 query-owned DTO；Neo4j storage DTO 被限制在 Neo4j adapter mapping 层，Cards UA KnowledgeGraph 输出路径未发现回归。

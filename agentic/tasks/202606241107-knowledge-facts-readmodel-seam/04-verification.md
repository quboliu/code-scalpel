# 验证记录：Knowledge facts readmodel seam 收口

## 验证范围

本次验证覆盖 Cards UA KnowledgeGraph / DomainGraph 的底层 knowledge facts 读取迁移、生产 Neo4j Adapter、memstore fake、readmodel 装配，以及 Graph service 成功路径。

## 静态复核

- 已复核 `pkg/api/graph/knowledge_graph.go` 不再调用 `s.neo4jClient.GetProjectKnowledgeFacts`。
- 已复核 `GetCardsUaKnowledgeGraph` 与 `GetCardsUaDomainGraph` 的 producer-ready 判断改为 `knowledgeReader == nil`。
- 已复核新的调用路径集中在：
  - `query.KnowledgeReader`
  - `neo4jstore.KnowledgeAdapter`
  - `readmodel.Model.KnowledgeReader`
  - `Service.knowledgeReader`

## 自动化验证

### 目标包测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：通过。

### 扩展包测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

### 服务入口构建

命令：

```bash
go build -o /tmp/code-scalpel-server ./cmd/server
```

结果：通过。

### cmd 全量构建

命令：

```bash
go build ./cmd/...
```

结果：通过。

### 差异格式检查

命令：

```bash
git diff --check
```

结果：通过。

## 症状级验证说明

本切片没有启动 HTTP 服务和真实 Neo4j，因此未做 live HTTP 症状级验证。原因是改动目标是内部 readmodel seam 收口，handler route、HTTP status、JSON contract、cache key、singleflight 与 builder 逻辑未改变；本次用 service path 测试覆盖 `GetCardsUaKnowledgeGraph` 经 fake `KnowledgeReader` 产出 UA knowledge response 的核心路径，同时保留原有 204 和 authorization 测试。

## 风险与遗留

- `KnowledgeReader` 暂时仍返回 `neo4j.GraphData`，DTO 归属后续需要进一步从 `pkg/graph/neo4j` 迁出或稳定到 projection/readmodel 侧。
- `DomainGraph` 仍复用 KnowledgeGraph base graph cache，这是既有行为，本切片未改变。
- `service.go` 中仍存在多个 legacy Graph endpoint 直接调用 `s.neo4jClient`，需要后续继续按功能群收口。

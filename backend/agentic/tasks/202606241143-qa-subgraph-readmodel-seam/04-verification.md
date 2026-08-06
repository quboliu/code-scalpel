# 验证记录：QA subgraph readmodel seam 收口

## 验证范围

本切片验证范围集中在 QA subgraph 读取 seam：

- `query.GraphBrowseReader` 扩展后的生产 Adapter 与 fake 是否完整实现。
- unified QA side-panel edge enrichment 是否通过 injected browse reader 读取 subgraph。
- legacy RAG graph enrichment 是否通过 injected browse reader 读取 name-based subgraph。
- Graph API、query/readmodel 包和 server/cmd 构建是否保持通过。

## 实际验证

### 目标测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：通过。

### 扩展包级测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

### 构建验证

命令：

```bash
go build -o /tmp/code-scalpel-server ./cmd/server
go build ./cmd/...
```

结果：通过。

### 静态检查

命令：

```bash
git diff --check
rg -n "s\\.neo4jClient\\.GetSubgraphBy(EntityIDs|Names)|SubgraphByEntityIDs|SubgraphByNames|GraphBrowseReader\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"
rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"
```

结果：

- `git diff --check` 通过。
- 未再发现 `s.neo4jClient.GetSubgraphByEntityIDs` 或 `s.neo4jClient.GetSubgraphByNames`。
- Graph API 剩余直接 Neo4j 调用只剩 `GetGraphSchema`，不属于本切片。

## 症状级验证说明

本切片不改变 HTTP route、SSE event type 或 `QAGraphData` JSON shape。新增测试覆盖了两个用户可见路径：

- `TestUnifiedQARelayUsesInjectedBrowseReaderForSubgraphEdges`：模拟 unified loop typed tool result，验证 Service 用 injected browse reader 补 QA graph edges。
- `TestEnrichResponseWithGraphUsesInjectedBrowseReaderByName`：验证 legacy RAG enrichment 用 injected browse reader 通过 source names 构造 graph。

因此本切片不额外启动前端或真实浏览器验证。

## 结论

验证通过。本切片达成既定验收：QA subgraph 读取已从 Graph service 的 Neo4j 直连迁移到 `GraphBrowseReader` seam，且相关测试和构建保持通过。

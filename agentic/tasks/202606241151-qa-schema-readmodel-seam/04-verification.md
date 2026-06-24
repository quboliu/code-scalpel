# 验证记录：QA schema readmodel seam 收口

## 验证范围

本切片验证范围集中在 text-to-Cypher QA schema prompt 读取 seam：

- `query.GraphSchemaReader` 的生产 Adapter 与 fake 是否完整实现。
- `readmodel.Model` 是否能装配并返回 schema reader。
- `askQuestionCypherOnly` 是否通过 injected schema reader 构造 system prompt。
- schema reader 错误或缺失时是否继续 fallback 到 `"Schema unavailable"`。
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
rg -n "s\\.neo4jClient\\.GetGraphSchema|GraphSchemaReader|GraphSchema\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"
rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"
rg -n "neo4jClient" pkg/api/graph -g "*.go"
```

结果：

- `git diff --check` 通过。
- 未再发现 `s.neo4jClient.GetGraphSchema`。
- 未再发现 `pkg/api/graph` 中的 `s.neo4jClient.` query 直连。
- `neo4jClient` 标识符剩余在构造字段和 `analysis_handler.go` 的分析桥接路径，不属于本切片的 query readmodel seam。

## 症状级验证说明

本切片不改变 HTTP route、SSE event type、QA response shape 或前端交互。新增测试覆盖了用户可见 fallback 行为：

- `TestAskQuestionCypherOnlyUsesInjectedGraphSchemaReader`：验证 fake schema 注入到 QA system prompt。
- `TestAskQuestionCypherOnlyFallsBackWhenGraphSchemaReaderFails`：验证 reader 错误时 prompt 使用 `"Schema unavailable"`。
- `TestAskQuestionCypherOnlyFallsBackWhenGraphSchemaReaderMissing`：验证 reader 缺失时 prompt 使用 `"Schema unavailable"`，不触发 nil pointer。

因此本切片不额外启动前端或真实浏览器验证。

## 结论

验证通过。本切片达成既定验收：Graph service 不再直接调用 `GetGraphSchema`，text-to-Cypher QA schema prompt 已收口到 readmodel seam。

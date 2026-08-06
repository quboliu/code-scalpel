# 验证记录：Analysis API readmodel seam 收口

## 验证范围

本切片验证范围集中在 `/graph/analysis/*` 只读接口 seam：

- `query.AnalysisReader` 的生产 Adapter 与 fake 是否完整实现。
- `readmodel.Model` 是否能装配并返回 analysis reader。
- `analysis_handler.go` 是否通过 injected reader 调用 analysis 查询。
- 未注入 reader 时是否保持 503 `"Graph database unavailable"` 行为。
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
rg -n "h\\.service\\.neo4jClient|neo4jclient|\\*neo4j\\.Client|resolveProject\\(" pkg/api/graph/analysis_handler.go
rg -n "neo4jClient|s\\.neo4jClient\\.|h\\.service\\.neo4jClient" pkg/api/graph -g "*.go"
```

结果：

- `git diff --check` 通过。
- `analysis_handler.go` 不再 import `neo4jclient`，也不再读取 `h.service.neo4jClient`。
- `analysis_handler.go` 的 `resolveProject` 返回 `query.AnalysisReader`。
- `pkg/api/graph` 剩余 `neo4jClient` 标识符只在 `Service` 字段、构造函数参数和赋值中；handler/service query 直连已清空。

## 症状级验证说明

本切片不改变 HTTP route、query 参数或 response shape。新增 handler route 测试覆盖用户可见路径：

- `TestAnalysisListPackagesUsesInjectedReader`：验证 `/graph/analysis/packages` 通过 fake `AnalysisReader` 返回 JSON，并把 project id/filter 传入 reader。
- `TestAnalysisRouteReturnsUnavailableWhenReaderMissing`：验证 reader 缺失时保持 503。

因此本切片不额外启动前端或真实浏览器验证。

## 结论

验证通过。本切片达成既定验收：`/graph/analysis/*` handler 已从 `*neo4j.Client` 直连迁移到 `AnalysisReader` seam，测试和构建均通过。

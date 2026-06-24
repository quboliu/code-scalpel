# 验证记录：Insights readmodel seam 收口

## 验证范围

本切片验证范围集中在 Graph insights 读取 seam：

- `query.InsightReader` 扩展后的生产 Adapter 与 fake 是否完整实现。
- `GetProjectInsights` snapshot fallback 是否通过 fake InsightReader 构建响应。
- `GetInsightDrilldown` 是否通过 fake InsightReader 返回 drilldown 响应。
- `StartBackgroundTasks` 可用性判断是否从 Neo4j client 转为 insight reader。
- Graph API、query/readmodel 包和 server/cmd 构建是否保持通过。

## 实际验证

### 初次目标测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：失败。原因是 `memstore.InsightFake` 同时存在字段 `ProjectInsights` 和方法 `ProjectInsights(...)`，Go 不允许同名字段与方法并存。

处理：将 fake 的 seeded 数据字段改名为 `ProjectInsightSnapshots`，保留接口方法名不变。

### 修复后目标测试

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
rg -n "s\\.neo4jClient\\.Get(ProjectInsights|InsightDrilldown)|insightReader|ProjectInsights\\(|InsightDrilldown\\(|InsightReader\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel -g "*.go"
rg -n "s\\.neo4jClient\\." pkg/api/graph -g "*.go"
```

结果：

- `git diff --check` 通过。
- 未再发现 `s.neo4jClient.GetProjectInsights` 或 `s.neo4jClient.GetInsightDrilldown`。
- Graph API 剩余直接 Neo4j 调用仍为既有路径：`GetSubgraphByEntityIDs`、`GetGraphSchema`、`GetSubgraphByNames`，不属于本切片。

## 症状级验证说明

本切片是后端内部 seam 收口，不改变 HTTP route、JSON contract 或前端交互。新增的 `pkg/api/graph/insights_readmodel_test.go` 覆盖了两个用户可见 service path：

- project insights 在 snapshot cache miss 时通过 fake InsightReader 构建响应，并验证 summary、hot files、cross package calls 与 limit。
- insight drilldown 通过 fake InsightReader 返回响应，并验证 outgoing/incoming 数据与 limit。

因此本切片不额外启动前端或真实浏览器验证。

## 结论

验证通过。本切片达成既定验收：Graph service 不再直接调用 insights fallback/drilldown 的 Neo4j client 方法，且相关测试和构建保持通过。

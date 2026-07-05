# 04 验证

- **task-id**：202607051720-graph-seam-closure
- **验证时间**：2026-07-05
- **约束**：未碰 Docker，未 commit，未 push；所有 Go 命令使用 `GOCACHE=/tmp/codex-gocache`。

## 构建与静态检查

1. `GOCACHE=/tmp/codex-gocache go build ./...`
   - 结果：通过。
2. `GOCACHE=/tmp/codex-gocache go vet ./pkg/...`
   - 初次结果：失败，失败点为既有 `pkg/api/graph/graph_explorer_handler_test.go` 中 `middleware.NewRateLimiter` 调用未传入 `ratelimit.Store`。
   - 处理：补 `ratelimit.NewInProcessStore()`，只修正测试签名，不改生产行为。
   - 复验结果：通过。

## 单元测试

执行：

```bash
GOCACHE=/tmp/codex-gocache go test ./pkg/graph/... ./pkg/artifact/... ./pkg/lexicon/... ./pkg/mcp/... ./tests/graphtest/... -count=1
```

结果：通过。`tests/graphtest` 的 integration build tag 默认未启用，按默认测试层跳过。

## Grep 白名单

执行：

```bash
rg -n "\*neo4j(client)?\.Client|neo4jclient\.Client|neo4j\.Client" --glob '*.go'
```

最终命中只剩：

- `cmd/worker/main.go`：composition root / worker wiring，白名单内；
- `pkg/graph/readmodel/model.go: NewNeo4j(client *neo4jclient.Client)`：生产 readmodel wiring，白名单内；
- `pkg/graph/query/neo4jstore/*_adapter.go`：Neo4j adapter 实现层，白名单内。

`pkg/api/router.go` 当前无命中。`pkg/mcp`、`pkg/artifact`、`pkg/generation`、`pkg/lexicon`、`tests/graphtest`、`tests/e2e` 不再暴露具体 Client 类型签名。

## 行为保持说明

- MCP 21 个工具调用改经 reader 方法，但 handler 的 MCP 错误包装与 `json.MarshalIndent` 输出路径未改；query DTO 的 JSON tag 与原 Neo4j DTO 同形，未改变 MCP 对外 JSON 字段。
- `execute_cypher` 改走 `RawReader().RawCypher`，仍使用原生产 RawAdapter 内部的只读校验与 project_id 注入路径。
- 向量写、artifact 结构证据、lexicon、graphtest、迁移脚本仅收窄依赖接口，调用方法与参数保持原签名。

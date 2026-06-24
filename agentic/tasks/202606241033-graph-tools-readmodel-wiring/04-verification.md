# 验证记录：agent graph tools readmodel wiring 收口

## 构建与测试

已执行：

- `go test -count=1 ./pkg/graph/readmodel ./pkg/agent/tools ./pkg/api`
- `go test ./pkg/agent/... ./pkg/api/...`
- `go test ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`

## 实际结果

- `pkg/graph/readmodel` 测试通过，确认 Search/Insight/Traversal/Raw readers 可从 facade 返回。
- `pkg/agent/tools` 测试通过，工具数量、ToolInfo/ToolDefinition shape、分类与注册行为保持不变。
- `pkg/agent/...` 与 `pkg/api/...` 测试通过，确认 API runtime wiring 与 agent registry 编译及现有行为未回归。
- `pkg/graph/query/...` 与 `pkg/graph/readmodel` 测试通过，确认 query fake/readmodel 相关包无回归。
- server 单入口构建与全部 `cmd` 入口构建通过。
- `git diff --check` 无空白问题。

## 验证结论

本切片达到验收标准：`pkg/agent/tools/register.go` 不再 import `neo4jstore`，`GraphStatisticsTool`、`FindAllPathsTool`、`ExecuteCypherTool` 的生产 reader 装配改由 `pkg/graph/readmodel` 集中提供；工具公开 shape 与构建测试均通过。

## 未覆盖风险

- 未启动真实 Neo4j 执行 agent tool 端到端调用；本切片为 wiring 重构，已用编译、注册测试和 query fake 覆盖内部 contract。
- Graph HTTP service、MCP、worker 里的 Adapter 构造仍待后续切片迁移。

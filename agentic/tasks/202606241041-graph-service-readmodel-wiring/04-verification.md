# 验证记录：Graph HTTP service readmodel wiring 收口

## 构建与测试

已执行：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
- `rg -n 'github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore|NewRawAdapter|NewCFGAdapter' pkg/api/graph pkg/api/router.go pkg/graph/readmodel -g '*.go'`

## 实际结果

- `pkg/graph/query/memstore` 测试通过，新增 `CFGFake` 可按 project/function 返回 CFG 数据。
- `pkg/graph/readmodel` 测试通过，确认 `CFGReader()` 与既有 readers 一样可从 facade 返回。
- `pkg/api/graph` 测试通过，新增测试确认 Graph service 使用注入 readers，未配置 readmodel 时返回 `ErrGraphReadModelNotConfigured`。
- `pkg/api/...` 与 graph query/readmodel 宽测试通过。
- server 单入口构建与全部 `cmd` 入口构建通过。
- `git diff --check` 无空白问题。
- focused 搜索确认 `pkg/api/graph` 不再直接 import `neo4jstore` 或构造 `NewRawAdapter` / `NewCFGAdapter`；这些构造只留在 `pkg/graph/readmodel`。

## 验证结论

本切片达到验收标准：Graph HTTP service 的 Raw/CFG typed reader 生产装配已收口到 `pkg/graph/readmodel`，router 已注入生产 readmodel，Graph service 不再直接知道 `neo4jstore` Adapter 构造。

## 未覆盖风险

- 未启动真实 Neo4j 做 HTTP 端到端执行；本切片为 wiring 重构，已用单元测试、包测试和构建覆盖内部 contract。
- Graph service 中其他直接 `s.neo4jClient` 读路径仍存在，留给后续更大 read-model 迁移。

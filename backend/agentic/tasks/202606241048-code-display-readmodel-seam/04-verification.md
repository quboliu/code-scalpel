# 验证记录：Code Display Projection readmodel seam 收口

## 构建与测试

已执行：

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
- `rg -n 's\.neo4jClient\.ReadCodeDisplayProjection|ReadCodeDisplayProjection\(' pkg/api/graph pkg/graph/query pkg/graph/readmodel -g '*.go'`

## 实际结果

- `pkg/graph/query/memstore` 测试通过，新增 `CodeDisplayFake` 可按 project 返回 projection。
- `pkg/graph/readmodel` 测试通过，确认 `CodeDisplayReader()` 可从 facade 返回。
- `pkg/api/graph` 测试通过，新增测试确认 `GetCardsUaCodeGraph` 使用 injected `CodeDisplayReader` 生成 native CodeGraph JSON 与 ETag。
- API 与 graph query/readmodel 宽测试通过。
- server 单入口构建与全部 `cmd` 入口构建通过。
- `git diff --check` 无空白问题。
- focused 搜索确认 `pkg/api/graph` 中不再存在 `s.neo4jClient.ReadCodeDisplayProjection` 直连；`ReadCodeDisplayProjection` 只通过 query Interface / fake / injected reader 调用。

## 验证结论

本切片达到验收标准：Cards native CodeGraph 的 Code Display Projection 读取已从 Graph service 的 Neo4j client 直连迁到 `query.CodeDisplayReader` seam，并由 `pkg/graph/readmodel` 统一暴露生产 reader。

## 未覆盖风险

- 本切片没有搬迁 `neo4j.CodeDisplayProjection` / `CodeDisplayBudget` DTO，query seam 暂时仍引用该 DTO；后续可单独处理 DTO ownership。
- 未启动真实 Neo4j 做 `/graph/code` 端到端 smoke；本切片为 wiring 重构，已用 fake reader 的 service path 测试、包测试和构建覆盖内部 contract。

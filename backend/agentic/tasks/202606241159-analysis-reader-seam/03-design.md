# 方案设计：AnalysisReader seam

## 候选方案

### 方案 A：每个 analysis 子域单独建 reader

做法：NavigationReader、DependencyReader、CallChainReader、QualityReader、SnapshotReader 分别建 Interface。

优点：Interface 更窄，后续子域 locality 更好。

缺点：初始迁移要同时改 handler、readmodel wiring、adapter/fake 多套 Interface，切片过大；handler 仍要组合多个 reader，容易在第一刀中引入额外结构噪声。

### 方案 B：先建一个 AnalysisReader

做法：`query.AnalysisReader` 覆盖当前 `/graph/analysis/*` 所有只读方法；生产 Adapter 委托 Neo4j client；fake 用函数字段脚本化测试。

优点：一次性把 handler 和 `*neo4j.Client` 解耦，route 行为保持最小变化；后续可在 readmodel 内部按子域继续拆深。

缺点：Interface 初版较宽，depth 不够理想。

## 最终方案

采用方案 B。当前最重要的 friction 是 handler 直接依赖 Neo4j client；先把 seam 放到 `query.AnalysisReader`，后续再按子域深化。

## 变更点

- `pkg/graph/query/analysis.go`
  - 新增 `AnalysisReader`，包含 analysis handler 当前调用的只读方法。
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
  - 新增生产 Adapter，逐方法委托 Neo4j client。
- `pkg/graph/query/memstore/analysis_fake.go`
  - 新增函数型 fake，用于 route/service 测试。
- `pkg/graph/readmodel/model.go`
  - `Readers` 增加 `Analysis`，`NewNeo4j` 装配 Adapter，新增 `AnalysisReader()`。
- `pkg/api/graph/service.go`
  - Service 增加 `analysisReader` 字段。
  - ReadModel Interface 增加 `AnalysisReader()`。
  - `WithReadModel` 注入 analysis reader。
- `pkg/api/graph/analysis_handler.go`
  - `resolveProject` 改为返回 `query.AnalysisReader`。
  - 删除 `neo4jclient` import。
- 测试
  - 新增 memstore fake 编译/行为测试。
  - 扩展 readmodel model/service readmodel 测试。
  - 新增 analysis route fake reader 测试。

## Interface 与数据结构变更

- 新增内部 Go Interface `query.AnalysisReader`。
- 无 HTTP contract 变化。
- 无数据库 schema 变化。
- 无前端变更。

## 兼容性

生产 `readmodel.NewNeo4j` 会自动装配 `AnalysisAdapter`。如果测试或特殊 composition root 未注入 reader，analysis route 返回旧行为同等的 503 `"Graph database unavailable"`。

## 回滚方案

回滚本提交即可恢复 `analysis_handler.go` 直接通过 `h.service.neo4jClient` 调用 Neo4j client 的旧路径。

## 验证方案

- `go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api`
- `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `go build ./cmd/...`
- `git diff --check`
- `rg -n "h\\.service\\.neo4jClient|neo4jclient|resolveProject\\(" pkg/api/graph/analysis_handler.go`

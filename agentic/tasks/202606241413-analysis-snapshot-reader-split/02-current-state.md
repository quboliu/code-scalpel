# 现状分析：analysis snapshot 剩余兼容层

## 当前实现位置

- `pkg/graph/query/analysis.go` 定义 `query.AnalysisReader`，当前只包含：
  - `ListSnapshots`
  - `GetSnapshotDiff`
- `pkg/graph/query/neo4jstore/analysis_adapter.go` 将这两个方法委派给 `neo4j.Client`。
- `pkg/graph/query/memstore/analysis_fake.go` 提供测试 fake。
- `pkg/api/graph/service.go` 仍有 `analysisReader query.AnalysisReader` 字段，`ReadModel` interface 仍暴露 `AnalysisReader()`。
- `pkg/graph/readmodel/model.go` 仍在生产 wiring 中构造 `neo4jstore.NewAnalysisAdapter(client)`。
- `pkg/api/graph/analysis_handler.go` 的 `ListSnapshots` 与 `GetSnapshotDiff` 通过 `resolveProject` 取得旧 `analysisReader`。

## 关键路径

1. `readmodel.NewNeo4j(client)`
2. `neo4jstore.NewAnalysisAdapter(client)`
3. `Service.WithReadModel(readModel)`
4. `h.service.analysisReader`
5. `Handler.ListSnapshots` / `Handler.GetSnapshotDiff`
6. `neo4j.Client.ListSnapshots` / `neo4j.Client.GetSnapshotDiff`

## 已知问题

- `AnalysisReader` 名称过宽，与当前只剩 snapshot 历史查询的职责不匹配。
- 旧的 `resolveProject` helper 名称不表达 reader 类型，继续保留会让后续 readmodel 清理难以判断职责归属。
- `AnalysisFake` 只有一个基础 `ListSnapshots` 脚本测试，缺少对 diff 调用参数的覆盖。

## 影响上下游

- 上游：Graph service 的 readmodel 注入接口和生产 `readmodel.Model` facade。
- 下游：analysis snapshot 两条 HTTP endpoint。
- 外部 API：路由和 JSON 响应保持不变。

## 搜索证据

`rg "AnalysisReader|NewAnalysisAdapter|AnalysisAdapter|AnalysisFake|ListSnapshots|GetSnapshotDiff|resolveProject\\(" pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` 显示旧 interface 的剩余使用点仅集中在 snapshot endpoint、service wiring、readmodel facade 和 memstore/neo4jstore 兼容实现。

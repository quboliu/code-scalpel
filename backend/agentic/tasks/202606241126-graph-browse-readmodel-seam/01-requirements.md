# 需求分析：Graph browse readmodel seam 收口

## 背景

Graph read-model 主线已经收口 QA search、graph tools、Raw/CFG、Code Display、Map GeoJSON、Knowledge facts、Catalog、FileGraph 等路径。当前 legacy graph browse 入口仍在 `pkg/api/graph/service.go` 直接调用 Neo4j client：

- `GetProjectGraph`
- `GetLayoutCommunities`
- `GetPackageGraph`
- `GetPackageStructure`

这四个入口都是只读 UI projection：项目级图、布局社区、包级图、包内结构。它们共享“浏览现有图谱事实”的语义，适合收口到一个 `GraphBrowseReader` seam。

## 目标

- 新增 `query.GraphBrowseReader` seam，表达 legacy graph browse 四类读取能力。
- 新增生产 `neo4jstore.GraphBrowseAdapter`，封装现有 Neo4j reader。
- 新增 `memstore.GraphBrowseFake`，用于 service/readmodel 测试。
- 让 `pkg/graph/readmodel.Model` 暴露 `GraphBrowseReader()`。
- 让 `GetProjectGraph`、`GetLayoutCommunities`、`GetPackageGraph`、`GetPackageStructure` 不再直接调用 `s.neo4jClient`。
- 保持 HTTP contract、cache key、metrics、version 策略和 DTO mapping 不变。

## 非目标

- 不迁移 `GetProjectInsights` / insight drilldown。
- 不迁移 QA schema fallback / QA graph enrichment。
- 不迁移 Neo4j DTO 归属。
- 不改 `buildProjectVersion` / `latestGraphAnalysisVersion` 逻辑。
- 不改变 handler 参数规整。

## 用户故事

- 作为维护者，我希望 legacy graph browse 的读取实现集中到 readmodel Adapter，让 Graph service 只保留权限、缓存、metrics、version 和 API DTO 映射。
- 作为测试维护者，我希望可以用 fake GraphBrowseReader 验证 project graph、layout communities、package graph、package structure 的 service path，不需要真实 Neo4j。

## 输入输出

- 输入：现有 `neo4j.Client.GetProjectGraph`、`GetLayoutCommunities`、`GetPackageGraph`、`GetPackageStructure`。
- 输出：`query.GraphBrowseReader` Interface、Neo4j production Adapter、memstore fake、readmodel/service 注入调用。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`
- `pkg/api/graph/service.go`
- `pkg/api/graph/service_readmodel_test.go`
- 新增 Graph browse service path 测试

## 约束

- Project graph cache key 仍为 `graph:<projectID>:<maxNodes>:<version>`。
- Layout communities response 的 `GraphVersion` 仍来自 `buildProjectVersion`，`LayoutVersion` 仍来自 Neo4j layout reader。
- Package graph / structure 的 API DTO 映射保持不变。
- reader nil 时返回 `ErrGraphReadModelNotConfigured`。

## 风险

- `ReadModel` Interface 扩展会影响测试 fake。
- `GraphBrowseReader` 暂时仍返回多个 `neo4j` DTO，DTO 归属债务保留。
- 一次迁移四个方法，必须用 service path 测试覆盖每个方法，避免只靠编译。

## 验收标准

- `pkg/api/graph/service.go` 中四个 legacy browse 方法不再直接调用：
  - `s.neo4jClient.GetProjectGraph`
  - `s.neo4jClient.GetLayoutCommunities`
  - `s.neo4jClient.GetPackageGraph`
  - `s.neo4jClient.GetPackageStructure`
- `pkg/graph/readmodel.NewNeo4j` 暴露 `GraphBrowseReader`。
- 四个 service method 可通过 fake GraphBrowseReader 验证核心路径。
- 相关 Go 测试、server build、cmd build 通过。

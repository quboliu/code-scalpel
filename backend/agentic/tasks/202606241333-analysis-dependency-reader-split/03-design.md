# 03 方案设计

## 文档信息

- Task ID: 202606241333-analysis-dependency-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 依赖端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- Graph analysis 依赖 endpoints 改用 `query.DependencyReader`。
- `query.DependencyReader` 完整覆盖 imports / transitive deps / circular deps / coupling。
- `query.AnalysisReader` 删除重复依赖方法。
- 保持 HTTP 外部行为兼容。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只迁已有三个 DependencyReader 方法，imports 留在 AnalysisReader | 改动少 | 依赖语义继续分裂，AnalysisReader 收窄不完整 | 否 |
| B | 扩展 DependencyReader 后一次迁四个依赖 endpoints | 语义完整，Interface 更深，测试集中 | 需要新增 imports DTO 和映射 | 是 |
| C | 一次迁完整个 AnalysisReader | 清理彻底 | 触及调用关系、实体关系、质量、snapshot 多组端点，风险大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `query/dependency.go` 新增 `ImportRelations` 与 `ImportEntry` DTO，扩展 `DependencyReader.PackageImports()`。
- `neo4jstore.DependencyAdapter` 新增 `PackageImports`，委托 Neo4j client 并映射 DTO。
- `memstore.DependencyFake` 新增 `PackageImportsFunc` 与调用记录。
- Graph service 增加 `dependencyReader query.DependencyReader` 字段。
- Graph service `ReadModel` Interface 增加 `DependencyReader()`，`WithReadModel` 注入该 reader。
- `analysis_handler.go` 新增 dependency resolver，四个依赖 handler 改用 `DependencyReader`。
- `query.AnalysisReader` 删除 `GetPackageImports`、`GetTransitiveDeps`、`DetectCircularDeps`、`GetCouplingReport`。
- `neo4jstore.AnalysisAdapter` 与 `memstore.AnalysisFake` 删除对应方法和字段。

### 3.2 选择理由

方案 B 让所有包依赖语义集中在 `DependencyReader` seam。它提高 locality：依赖 DTO 映射、production Adapter、fake 测试和 HTTP handler 都通过同一个 role-shaped Interface 组织，legacy `AnalysisReader` 少承担一组职责。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 扩展 DependencyReader 的 package imports 能力 | AFK | — | US-1, US-2 | query/memstore 单测 |
| S-2 | Service 注入 DependencyReader | AFK | S-1 | US-1 | service readmodel 测试 |
| S-3 | 四个 HTTP handler 改用 DependencyReader | AFK | S-2 | US-1, US-3 | analysis route 测试 |
| S-4 | 删除 AnalysisReader 重复依赖方法 | AFK | S-3 | US-1, US-2 | query/readmodel/API 测试与静态搜索 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `query.DependencyReader` | 增加 package imports |
| 代码（模块/接口级） | `pkg/api/graph/service.go` | 注入 `DependencyReader` |
| 代码（模块/接口级） | `pkg/api/graph/analysis_handler.go` | 依赖 endpoints 改用 dependency reader |
| 代码（模块/接口级） | `query.AnalysisReader` | 删除重复依赖方法 |
| 代码（模块/接口级） | `AnalysisAdapter` / `AnalysisFake` | 删除重复实现 |
| 接口 | HTTP route | 保持不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | task 文档 | 按 AGENTS.md 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 内部 Go Interface `query.DependencyReader` 增加 `PackageImports()`。
- 内部 Go Interface `query.AnalysisReader` 删除四个依赖方法。
- Graph service `ReadModel` Interface 增加 `DependencyReader()`。
- HTTP 请求/响应接口不变。

### 6.2 数据结构变更

- 新增 query DTO `ImportRelations` / `ImportEntry`，字段与 Neo4j DTO 等价。
- 不改数据库 schema。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 路由、参数、状态码和 JSON 字段保持。
- 前端兼容: 无需改前端。
- 数据兼容: 不改 Neo4j 数据。
- 部署兼容: 不改环境变量和 compose。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| imports DTO 字段遗漏 | HTTP 响应退化 | 显式映射并补 fake 测试 | `pkg/api/graph` / `pkg/graph/query` 测试 |
| reader 缺失错误码变化 | 调用方错误处理变化 | 保持 503 ServiceUnavailable | route test |
| AnalysisReader 删除漏调用点 | 编译失败 | 静态搜索 + Go 测试 | `go test` / `go build` |

## 9. 回滚方案

### 9.1 回滚条件

- Graph analysis 依赖 route 测试失败。
- 相关测试或 server build 无法通过。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 恢复 handler 使用 `AnalysisReader`。
3. 如需继续，缩小到单个 endpoint 重新切片。

### 9.3 回滚影响

- 回滚只影响本次重构，不涉及数据迁移或部署配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`

### 10.3 冒烟验证

- 静态搜索 `AnalysisReader` 和 adapter/fake，确认四个依赖方法已删除。
- 静态搜索 handler，确认四个依赖 endpoints 走 dependency resolver。
- `git diff --check`

### 10.4 监控观察点

- 本切片无运行时监控新增；观察点是测试与 build gate。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只迁移四个依赖类 analysis endpoints。
- 需补充事项: 后续继续迁移调用关系、实体关系、质量和 snapshot endpoints。

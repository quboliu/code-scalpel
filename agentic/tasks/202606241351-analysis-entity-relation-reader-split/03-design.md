# 03 方案设计

## 文档信息

- Task ID: 202606241351-analysis-entity-relation-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 实体关系端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- Graph analysis 实体关系 endpoints 改用 `query.EntityRelationReader`。
- Graph HTTP service 的 readmodel Interface 与 production `readmodel.Model` 对齐。
- `query.AnalysisReader` 删除重复实体关系方法。
- 保持 HTTP 外部行为兼容。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只迁 handler，不删除 AnalysisReader 方法 | 改动小 | legacy Interface 仍宽，删除测试不足 | 否 |
| B | 迁四个实体关系 endpoints 并删除重复 AnalysisReader 方法 | 语义完整，Interface 更深，测试集中 | 需要 service 注入 `EntityRelationReader` | 是 |
| C | 同时迁 `/write-conflicts` 到 EntityRelationReader | 一次清理更多 HTTP 相邻端点 | 与现有 `QualityReader.WriteConflicts` 归属冲突 | 否 |

## 3. 最终方案

### 3.1 方案说明

- Graph service 增加 `entityRelationReader query.EntityRelationReader` 字段。
- Graph service `ReadModel` Interface 增加 `EntityRelationReader()`，`WithReadModel` 注入该 reader。
- `analysis_handler.go` 新增 entity relation resolver，四个实体关系 handler 改用 `EntityRelationReader`。
- `query.AnalysisReader` 删除 `AnalyzeImpact`、`GetImplementations`、`GetInterfacesOf`、`GetFieldAccess`。
- `neo4jstore.AnalysisAdapter` 与 `memstore.AnalysisFake` 删除对应方法和字段。
- API 测试新增 route 覆盖，证明实体关系 endpoint 使用 `memstore.EntityRelationFake`。

### 3.2 选择理由

方案 B 将实体关系能力集中到 `EntityRelationReader` seam，提高 locality：production adapter、fake、Agent tools 和 HTTP handler 都跨过同一个 Interface。删除 legacy pass-through 后，`AnalysisReader` 的剩余职责更清晰，后续可继续按质量和 snapshot 分组迁移。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Service 注入 EntityRelationReader | AFK | — | US-1 | service readmodel 测试 |
| S-2 | 四个 HTTP handler 改用 EntityRelationReader | AFK | S-1 | US-1, US-3 | analysis route 测试 |
| S-3 | 删除 AnalysisReader 重复实体关系方法 | AFK | S-2 | US-1, US-2 | query/readmodel/API 测试与静态搜索 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `pkg/api/graph/service.go` | 注入 `EntityRelationReader` |
| 代码（模块/接口级） | `pkg/api/graph/analysis_handler.go` | 实体关系 endpoints 改用 entity relation reader |
| 代码（模块/接口级） | `query.AnalysisReader` | 删除重复实体关系方法 |
| 代码（模块/接口级） | `AnalysisAdapter` / `AnalysisFake` | 删除重复实现 |
| 测试 | API route / service 注入测试 | 覆盖 entity relation reader 注入与 route 调用 |
| 接口 | HTTP route | 保持不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | task 文档 | 按 AGENTS.md 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 内部 Go Interface `pkg/api/graph.ReadModel` 增加 `EntityRelationReader()`。
- 内部 Go Interface `query.AnalysisReader` 删除四个实体关系方法。
- HTTP 请求/响应接口不变。

### 6.2 数据结构变更

- 无新增数据结构。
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
| service readmodel 注入遗漏 | HTTP 端点返回 503 | 补 service 注入测试 | `pkg/api/graph` 测试 |
| handler 参数默认值变化 | 调用方行为变化 | 保留原有 `max_depth` 默认值 | route test |
| AnalysisReader 删除漏调用点 | 编译失败 | 静态搜索 + Go 测试 | `go test` / `go build` |

## 9. 回滚方案

### 9.1 回滚条件

- Graph analysis 实体关系 route 测试失败。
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

- 静态搜索 `AnalysisReader` 和 adapter/fake，确认四个实体关系方法已删除。
- 静态搜索 handler，确认四个实体关系 endpoints 走 entity relation resolver。
- `git diff --check`

### 10.4 监控观察点

- 本切片无运行时监控新增；观察点是测试与 build gate。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只迁移四个实体关系类 analysis endpoints。
- 需补充事项: 后续继续迁移质量和 snapshot endpoints。

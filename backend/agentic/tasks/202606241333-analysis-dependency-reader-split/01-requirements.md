# 01 需求分析

## 文档信息

- Task ID: 202606241333-analysis-dependency-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 依赖端点
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

上一切片已把 Graph analysis 导航端点迁到 `NavigationReader`，`query.AnalysisReader` 仍承载依赖、调用关系、实体关系、质量和 snapshot 等多类语义。本切片继续按语义分组收窄 legacy Interface。

### 1.2 触发原因

`/graph/analysis/imports`、`/transitive-deps`、`/circular-deps`、`/coupling` 都是包依赖/耦合语义。`query.DependencyReader` 已承载 transitive deps、circular deps、coupling，但缺 package imports，因此仍有四个依赖端点绕在 `AnalysisReader` 上。

### 1.3 当前痛点

- `AnalysisReader` 仍暴露依赖相关方法，和已有 `DependencyReader` 语义重复。
- Graph analysis HTTP handler 依赖 legacy `analysisReader`，没有复用 role-shaped dependency seam。
- `DependencyReader` 缺 package imports，Interface 尚未覆盖完整依赖语义。

## 2. 目标与非目标

### 2.1 目标

- 扩展 `query.DependencyReader`，加入 package imports 读取能力。
- 让四个依赖类 Graph analysis endpoints 使用 `DependencyReader`。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 中删除依赖方法。
- 保持 HTTP 路由、参数和 JSON 字段兼容。

### 2.2 非目标

- 不迁移调用关系、实体关系、质量分析、snapshot endpoints。
- 不改 Neo4j Cypher 查询语义。
- 不删除 `AnalysisReader` 本身。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望 Graph analysis 依赖端点依赖 `DependencyReader`，以便 legacy `AnalysisReader` 继续变窄。
2. 作为测试编写者，我希望这些 HTTP endpoints 可用 `memstore.DependencyFake` 验证，以便不用 legacy `AnalysisFake` 承担依赖测试。
3. 作为 API 使用者，我希望原有 Graph analysis 依赖端点返回兼容 JSON，以便前端和调用方无感知。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进持续重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 query/readmodel 模式。
- 依赖输入: `query.DependencyReader`、`neo4jstore.DependencyAdapter`、`memstore.DependencyFake`。

### 4.2 输出

- 代码输出: 扩展 DependencyReader，Graph service 注入 `DependencyReader`，handler 使用 dependency reader，legacy AnalysisReader 删除依赖方法及 fake/adapter 实现。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/graph`
- `pkg/agent/tools`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`

### 5.2 涉及接口

- 内部 Go Interface `query.DependencyReader` 增加 `PackageImports()`。
- 内部 Go Interface `query.AnalysisReader` 删除四个依赖方法。
- Graph service `ReadModel` 增加 `DependencyReader()`。
- HTTP 外部接口不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 查询。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: HTTP JSON 字段必须保持兼容；`query` DTO 与 Neo4j DTO 字段等价。
- 时间约束: 只迁移四个依赖 endpoints，不扩大到其他 analysis endpoints。
- 兼容性约束: 路由、查询参数、错误码保持。
- 安全/权限约束: 只读 graph query，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| package imports DTO 映射遗漏 | HTTP 响应退化 | 中 | 新增 query DTO，显式映射，补 fake 测试 |
| reader 未配置错误路径变化 | 错误码退化 | 中 | 保持 503 与 `"Graph database unavailable"` |
| 删除 AnalysisReader 方法漏掉调用点 | 编译失败 | 中 | 静态搜索与 Go 测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 依赖类 analysis endpoints 使用 DependencyReader | handler 中四个方法通过 dependency reader 调用 | US-1 |
| AC-2 | AnalysisReader 删除依赖方法 | 静态搜索 `AnalysisReader` 相关文件无 `GetPackageImports` / `GetTransitiveDeps` / `DetectCircularDeps` / `GetCouplingReport` | US-1 |
| AC-3 | DependencyFake 覆盖 imports | `dependency_fake_test.go` 覆盖 `PackageImports` 参数和返回 | US-2 |
| AC-4 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认。
- 是否存在阻塞: 无。

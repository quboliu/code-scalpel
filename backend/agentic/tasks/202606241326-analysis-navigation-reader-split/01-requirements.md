# 01 需求分析

## 文档信息

- Task ID: 202606241326-analysis-navigation-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 导航端点
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

Agent graph tools 已完成 Neo4j 直连收口，`pkg/graph/query` 中仍存在 legacy `AnalysisReader` 粗 Interface。它继续承载大量 `/graph/analysis/*` HTTP endpoints，并直接返回 Neo4j DTO，Interface 过宽。

### 1.2 触发原因

证据显示 `AnalysisReader` 中所有方法仍被 `pkg/api/graph/analysis_handler.go` 使用，不能直接删除。最小安全推进方式是按语义分组迁移 HTTP handler，让已存在的 role-shaped reader 承接对应端点。本切片先迁移导航类端点。

### 1.3 当前痛点

- `AnalysisReader` 同时包含导航、依赖、调用、实体关系、质量、snapshot 等多类语义，Interface 太宽。
- 已有 `query.NavigationReader` seam，但 Graph analysis HTTP handler 仍绕过它。
- `AnalysisFake` 仍保存已迁移能力，测试面和实现面都被 legacy 粗 Interface 拖住。

## 2. 目标与非目标

### 2.1 目标

- 让 `/graph/analysis/packages`、`/contents`、`/entity`、`/file` 四个导航类 HTTP endpoints 使用 `query.NavigationReader`。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 中删除这四个导航方法。
- 保持 HTTP 路由、参数和 JSON 字段兼容。
- 补齐服务 readmodel 注入和相关测试。

### 2.2 非目标

- 不迁移依赖、调用关系、实体关系、质量分析、snapshot endpoints。
- 不改 Neo4j Cypher 查询语义。
- 不删除 `AnalysisReader` 本身。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望 Graph analysis 导航端点依赖 `NavigationReader`，以便 legacy `AnalysisReader` 逐步变窄。
2. 作为测试编写者，我希望这些 HTTP endpoints 可用 `memstore.NavigationFake` 验证，以便不用 legacy `AnalysisFake` 承担导航测试。
3. 作为 API 使用者，我希望原有 Graph analysis 导航端点返回兼容 JSON，以便前端和调用方无感知。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进持续重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 query/readmodel 模式。
- 依赖输入: `query.NavigationReader`、`neo4jstore.NavigationAdapter`、`memstore.NavigationFake`。

### 4.2 输出

- 代码输出: Graph service 注入 `NavigationReader`，handler 使用导航 reader，legacy AnalysisReader 删除四个导航方法及 fake/adapter 实现。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/graph`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`

### 5.2 涉及接口

- 内部 Go Interface `query.AnalysisReader` 删除四个导航方法。
- Graph service `ReadModel` 增加 `NavigationReader()`。
- HTTP 外部接口不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 查询。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: HTTP JSON 字段必须保持兼容；`query` DTO 与 Neo4j DTO 字段等价。
- 时间约束: 只迁移四个导航 endpoints，不扩大到其他 analysis endpoints。
- 兼容性约束: 路由、查询参数、错误码保持。
- 安全/权限约束: 只读 graph query，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| HTTP JSON 返回形状变化 | 前端或调用方兼容性风险 | 中 | 使用字段等价的 query DTO，并跑 API 测试 |
| reader 未配置错误路径变化 | 错误码退化 | 中 | 保持 503 与 `"Graph database unavailable"` |
| 删除 AnalysisReader 方法漏掉调用点 | 编译失败 | 中 | 静态搜索与 `go test ./pkg/api/graph ./pkg/graph/query/...` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 导航类 analysis endpoints 使用 NavigationReader | handler 中四个方法通过 navigation reader 调用 | US-1 |
| AC-2 | AnalysisReader 删除导航方法 | 静态搜索 `query.AnalysisReader` 无 `ListPackages` / `ListPackageContents` / `GetEntityDetail` / `GetFileDeclarations` | US-1 |
| AC-3 | 测试使用 NavigationFake | `analysis_readmodel_test.go` 使用 `memstore.NavigationFake` | US-2 |
| AC-4 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认。
- 是否存在阻塞: 无。

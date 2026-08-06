# 01 需求分析

## 文档信息

- Task ID: 202606241343-analysis-callgraph-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 调用图端点
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

前序切片已经把 Graph analysis 的导航端点和依赖端点迁到 role-shaped readmodel seam。`query.AnalysisReader` 仍承载调用图、实体关系、质量分析和 snapshot 等多组语义，Interface 仍偏宽。

### 1.2 触发原因

`/graph/analysis/callers`、`/callees`、`/call-path`、`/call-hotspots` 都是 CALLS 图谱语义。项目已有 `query.CallGraphReader`，Agent tools 已经通过它使用同一组能力，但 Graph HTTP analysis handler 仍绕在 legacy `AnalysisReader` 上。

### 1.3 当前痛点

- `AnalysisReader` 仍暴露调用图方法，与 `CallGraphReader` 语义重复。
- Graph HTTP handler 的调用图端点无法单独用 `CallGraphFake` 测试。
- `AnalysisAdapter` / `AnalysisFake` 保留调用图 pass-through，降低 legacy Interface 收窄速度。

## 2. 目标与非目标

### 2.1 目标

- Graph service 注入 `query.CallGraphReader`。
- 让四个调用图 Graph analysis endpoints 使用 `CallGraphReader`。
- 从 `query.AnalysisReader`、`neo4jstore.AnalysisAdapter`、`memstore.AnalysisFake` 中删除调用图方法。
- 保持 HTTP 路由、查询参数、状态码和 JSON 字段兼容。

### 2.2 非目标

- 不迁移 `AnalyzeImpact`；它更接近实体关系语义，后续单独迁到 `EntityRelationReader`。
- 不迁移实现关系、字段访问、质量分析或 snapshot endpoints。
- 不修改 Neo4j Cypher 查询语义。
- 不删除 `AnalysisReader` 本身。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望调用图 endpoints 依赖 `CallGraphReader`，以便 legacy `AnalysisReader` 继续变窄。
2. 作为测试编写者，我希望调用图 HTTP endpoints 可通过 `memstore.CallGraphFake` 验证，以便测试跨过真实 role-shaped seam。
3. 作为 API 使用者，我希望原有调用图 endpoints 的请求和响应不变，以便前端和外部调用方无感知。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进持续重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 query/readmodel 模式。
- 依赖输入: `query.CallGraphReader`、`neo4jstore.CallGraphAdapter`、`memstore.CallGraphFake`。

### 4.2 输出

- 代码输出: Graph service 注入 `CallGraphReader`，handler 使用 call graph reader，legacy AnalysisReader 删除调用图方法及 fake/adapter 实现。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/graph`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`

### 5.2 涉及接口

- 内部 Go Interface `pkg/api/graph.ReadModel` 增加 `CallGraphReader()`。
- 内部 Go Interface `query.AnalysisReader` 删除四个调用图方法。
- HTTP 外部接口不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 查询。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: HTTP JSON 字段必须保持兼容；`query` DTO 与 Neo4j DTO 字段等价。
- 时间约束: 只迁移 callers / callees / call path / hotspots 四个调用图 endpoints。
- 兼容性约束: 路由、查询参数、默认值和错误码保持。
- 安全/权限约束: 只读 graph query，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| DTO 映射字段遗漏 | HTTP 响应退化 | 低 | `CallGraphAdapter` 已有映射，本切片不新增映射 |
| reader 未配置错误路径变化 | 错误码退化 | 中 | 保持 503 与 `"Graph database unavailable"` |
| 删除 AnalysisReader 方法漏调用点 | 编译失败 | 中 | 静态搜索与 Go 测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 调用图 endpoints 使用 CallGraphReader | handler 中四个方法通过 call graph reader 调用 | US-1 |
| AC-2 | AnalysisReader 删除调用图方法 | 静态搜索目标文件无 `GetCallers` / `GetCallees` / `GetCallPath` / `GetCallHotspots` | US-1 |
| AC-3 | HTTP route 跨过 CallGraphFake | API 测试覆盖至少一个调用图 endpoint 的参数和响应 | US-2 |
| AC-4 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认。
- 是否存在阻塞: 无。

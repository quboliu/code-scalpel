# 01 需求分析

## 文档信息

- Task ID: 202606241318-agent-entity-search-query-seam
- 需求标题: 收口 Agent 实体搜索 Graph tool 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 正在把 Agent graph tools 从 Neo4j client 直连逐步收敛到 `pkg/graph/query` 与 `pkg/graph/readmodel`。导航、包依赖、调用关系、实体关系、质量分析工具已完成收口，`search_entities` 是 Agent graph tools 中最后一个直接依赖 Neo4j client 的工具。

### 1.2 触发原因

`pkg/agent/tools/search.go` 中 `SearchEntitiesTool` 仍直接持有 `*neo4j.Client`。注册器 `RegisterGraphTools` 也因此仍需要 Neo4j client 参数，导致 Agent tools composition root 无法完全通过 readmodel seam 组装。

### 1.3 当前痛点

- `SearchEntitiesTool` 的 Interface 暴露存储 client，而不是实体搜索读取能力。
- `RegisterGraphTools` 和 `RegisterAll` 仍有 Neo4j client 参数，即使其他 Agent graph tools 已改为 readmodel reader。
- QA panels 当前只识别 `[]neo4jclient.EntitySummary`，如果工具返回 query DTO，会丢失 retrieval/source 回填，需要同步兼容。

## 2. 目标与非目标

### 2.1 目标

- 新增实体搜索读取 Interface，让 `SearchEntitiesTool` 依赖 `query.EntitySearchReader`。
- 提供 Neo4j production Adapter 与 memstore fake Adapter。
- 清理 `RegisterGraphTools` / `RegisterAll` 的 Neo4j client 参数。
- 扩展 QA panels，使其同时识别 `[]query.EntitySummary`。
- 保持工具名称、参数、只读/并发安全声明和 JSON 返回字段兼容。

### 2.2 非目标

- 不改 RAG `SearchReader` 的 vector/fulltext/neighbor retrieval 语义。
- 不改 Neo4j Cypher 查询语义。
- 不迁移 legacy `AnalysisReader` 内的旧方法签名。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望 Agent graph tools 注册不再需要 Neo4j client，以便 Agent tool 层完全依赖 readmodel facade。
2. 作为测试编写者，我希望能用 memstore fake 验证 `search_entities` 参数透传与返回值，以便无需 Neo4j 也能覆盖工具行为。
3. 作为 QA 用户，我希望 `search_entities` 结果仍能回填 sources 和 graph panel，以便重构不造成前端侧面板退化。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进持续重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 query/readmodel 模式。
- 依赖输入: `pkg/graph/neo4j/analysis.go` 中 `SearchEntities` 方法与 `EntitySummary` DTO。

### 4.2 输出

- 代码输出: 新增 `query.EntitySearchReader`、Neo4j Adapter、memstore fake、工具迁移、注册器签名清理、QA panels query DTO 兼容与测试。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/agent/tools`
- `pkg/api`
- `pkg/api/graph`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`

### 5.2 涉及接口

- 新增内部 Go Interface `query.EntitySearchReader`。
- 扩展 Agent tools 的 `GraphReadModel` Interface，增加 `EntitySearchReader()`。
- 修改内部函数 `RegisterGraphTools` / `RegisterAll` 签名，移除 Neo4j client 参数。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 查询。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: query DTO 必须保留既有 JSON 字段；production Adapter 继续委托现有 Neo4j client 方法。
- 时间约束: 作为小步独立提交，不清理 legacy `AnalysisReader`。
- 兼容性约束: Agent tool schema 与 QA panels 可见行为不变。
- 安全/权限约束: 只读 graph query，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| QA panels 不识别 query DTO | sources / graph panel 回填丢失 | 中 | 扩展 type switch 和测试 |
| 注册器签名调用点漏改 | 编译失败 | 中 | `go test ./pkg/agent/... ./pkg/api/...` 与 server build |
| reader 未配置时 panic | 运行时失败不清晰 | 中 | Execute 前 nil check，返回明确错误 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Agent tools 不再导入 Neo4j client | 静态搜索 `pkg/agent/tools` 无 `neo4jclient` / `Client *neo4j` | US-1 |
| AC-2 | graph tools 注册器不再接收 Neo4j client | `RegisterGraphTools` / `RegisterAll` 签名无 `*neo4j.Client` | US-1 |
| AC-3 | `search_entities` 可用 fake 验证 | Agent tools 测试用 `memstore.EntitySearchFake` 覆盖工具 | US-2 |
| AC-4 | QA panels 兼容 query DTO | `pkg/api/graph` 测试覆盖 `[]query.EntitySummary` | US-3 |
| AC-5 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认。
- 是否存在阻塞: 无。

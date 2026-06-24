# 01 需求分析

## 文档信息

- Task ID: 202606241450-raw-query-dto-ownership
- 需求标题: 收口 Raw readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 持续 graph readmodel seam 重构

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 graph readmodel 正在从 `pkg/graph/neo4j` 存储 DTO 逐步迁移到 `pkg/graph/query` seam 自有 DTO。这样 API、agent tool、fake adapter 可以依赖稳定查询接口，而不是直接知道 Neo4j client 的返回类型。

### 1.2 触发原因

上一批切片已收口 Navigation、Dependency、CallGraph、EntityRelation、Quality、Snapshot、Catalog、FileGraph 等 readmodel DTO。剩余泄漏点里，`RawReader` 仍直接返回 `neo4jclient.CypherQueryResult`。

### 1.3 当前痛点

- `query.RawReader` 的接口被 `pkg/graph/neo4j` DTO 污染，降低 seam 的 locality。
- `execute_cypher` typed tool result 与 QA panels 类型断言绑定在 Neo4j DTO 上，后续 adapter 替换成本高。
- memstore fake 也必须导入 Neo4j DTO，即使它只返回 `ErrRawUnsupported`。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/graph/query` 中定义 Raw Cypher 查询结果 DTO。
- 将 `query.RawReader`、Neo4j adapter、memstore fake、API service 和 QA panels 迁移到 query DTO。
- 保持 HTTP `CypherQueryResponse` JSON 结构不变。
- 保持 `execute_cypher` 的 cypher table 和 graph panel 回填行为不变。

### 2.2 非目标

- 不修改 Cypher 只读校验、`projectId` 注入或 maxRows 限制。
- 不重构 GraphBrowse、Knowledge、Insight、CodeDisplay 等其他 DTO 泄漏点。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护 graph readmodel 的工程师，我希望 Raw Cypher seam 返回 query 自有 DTO，以便未来更换底层 adapter 时不用改 API 和 agent 层。
2. 作为 QA panel 用户，我希望 `execute_cypher` 的表格与 graph 回填保持现有行为，以便架构重构不造成前端体验退化。
3. 作为测试维护者，我希望 memstore fake 不再依赖 Neo4j Raw DTO，以便 fake adapter 继续作为 typed seam 的 tripwire。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进目录和代码之外处理之后的重构优化。
- 系统输入: AGENTS.md workflow 与 graph readmodel 既有迁移方向。
- 依赖输入: 现有 `neo4j.Client.ExecuteCypherQuery` 返回 `{Columns, Rows, TotalRows}`。

### 4.2 输出

- 页面/接口输出: `/graph/query` 等 Cypher 查询响应 JSON 不变。
- 数据输出: typed tool result 使用 `query.CypherQueryResult`。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`
- `pkg/agent`

### 5.2 涉及接口

- Go 内部接口 `query.RawReader`
- HTTP 响应结构不变

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无数据库 schema 或存储变更。

### 5.5 涉及部署/运维

- 无部署脚本或运行时配置变更。

## 6. 约束条件

- 技术约束: 不改变底层 Neo4j Cypher 执行行为；query seam 只做 DTO ownership 收口。
- 时间约束: 本轮做小切片，可独立验证和提交。
- 兼容性约束: JSON 字段名和行列结构必须保持兼容。
- 安全/权限约束: 继续依赖现有 read-only validation 和项目访问校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| QA panels 未识别新的 typed result | `execute_cypher` 结果不回填 table/graph | 中 | 同步更新类型断言和现有 panel 测试 |
| adapter 映射漏字段 | `total_rows` 或 rows 丢失 | 低 | 新增 Neo4j adapter mapping 单测 |
| HTTP 输出发生变化 | 前端查询结果显示异常 | 低 | 保持 `CypherQueryResponse` 原字段，并跑 API graph 测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | RawReader 不再返回 Neo4j DTO | `pkg/graph/query/raw.go` 不导入 `pkg/graph/neo4j` | US-1 |
| AC-2 | execute_cypher panel 行为不退化 | 现有 unified QA panel Cypher 测试迁移后通过 | US-2 |
| AC-3 | fake adapter 保持 tripwire | `RawFake.RawCypher` 仍返回 `query.ErrRawUnsupported` 且测试通过 | US-3 |
| AC-4 | HTTP 响应兼容 | `go test` 覆盖 API graph 相关包通过 | US-1, US-2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。

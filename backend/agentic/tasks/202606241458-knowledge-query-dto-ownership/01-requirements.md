# 01 需求分析

## 文档信息

- Task ID: 202606241458-knowledge-query-dto-ownership
- 需求标题: 收口 Knowledge readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 持续 graph readmodel seam 重构

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 graph readmodel 正在把对外 seam 从 `pkg/graph/neo4j` 存储 DTO 迁移到 `pkg/graph/query` 自有 DTO。上一轮已经完成 Raw Cypher seam，本轮继续处理 Cards UA KnowledgeGraph 的 facts seam。

### 1.2 触发原因

`query.KnowledgeReader` 仍直接返回 `*neo4jclient.GraphData`。这让 API graph 的 KnowledgeGraph 生产路径和 memstore fake 继续依赖 Neo4j DTO，不利于后续替换 adapter 或扩大 readmodel 测试。

### 1.3 当前痛点

- `pkg/graph/query/knowledge.go` 直接导入 `pkg/graph/neo4j`。
- `memstore.KnowledgeFake` 用 Neo4j DTO seed 测试资料。
- `graphResponseFromKnowledgeFacts` 接收 `*neo4j.GraphData`，让 KnowledgeGraph builder 的输入来源继续带有 storage 知识。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/graph/query` 中定义 Knowledge facts 所需的基础 graph DTO。
- 将 `query.KnowledgeReader`、Neo4j adapter、memstore fake、KnowledgeGraph API 转换函数迁移到 query DTO。
- 保持 Cards UA KnowledgeGraph 的 HTTP JSON 行为不变。
- 保留 stable ID、layout_version、edge properties 等现有 facts 语义。

### 2.2 非目标

- 不重构 `GraphBrowseReader` 的 `GraphData` / package graph / layout DTO。
- 不修改 `GraphResponse` 的全局 `Edges []neo4j.Edge` 公共响应结构。
- 不改 Neo4j `GetProjectKnowledgeFacts` 查询逻辑。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护 graph readmodel 的工程师，我希望 KnowledgeReader 返回 query 自有 DTO，以便 API graph 不直接依赖 Neo4j facts DTO。
2. 作为 Cards UA KnowledgeGraph 用户，我希望 KnowledgeGraph 输出保持稳定，以便架构收口不改变现有页面数据。
3. 作为测试维护者，我希望 KnowledgeFake 使用 query DTO seed 测试资料，以便 fake adapter 与 production adapter 共享同一 seam interface。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进项目重构。
- 系统输入: AGENTS.md workflow 与 readmodel seam 迁移方向。
- 依赖输入: Neo4j `GetProjectKnowledgeFacts` 当前返回 stable-ID `GraphData`。

### 4.2 输出

- 页面/接口输出: Cards UA KnowledgeGraph JSON 不变。
- 数据输出: `KnowledgeReader.ReadKnowledgeFacts` 返回 query-owned graph facts DTO。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`

### 5.2 涉及接口

- Go 内部接口 `query.KnowledgeReader`
- HTTP API contract 不变

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无数据库 schema 或存储迁移。

### 5.5 涉及部署/运维

- 无部署脚本变更。

## 6. 约束条件

- 技术约束: query DTO 必须能承载 `id/type/name/properties` 和 edge `source/target/type/properties`。
- 时间约束: 本轮保持小切片，不牵动 GraphBrowse 通用 DTO。
- 兼容性约束: KnowledgeGraph 输出和 graph cache 行为保持兼容。
- 安全/权限约束: 继续依赖现有 project access 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| DTO mapping 漏字段 | KnowledgeGraph 丢 layout 或 edge metadata | 中 | 新增 adapter mapping 单测并跑 API graph 测试 |
| 误改 GraphResponse 公共结构 | 牵动 GraphBrowse / DomainGraph / CodeGraph | 中 | 本轮不改 `GraphResponse` 类型，只改 Knowledge facts 转换入口 |
| fake seed 类型迁移不完整 | 现有 KnowledgeGraph 测试失败 | 低 | 同步迁移 memstore fake 测试和 API graph 测试 fixture |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | KnowledgeReader 不再返回 Neo4j DTO | `pkg/graph/query/knowledge.go` 不导入 `pkg/graph/neo4j` | US-1 |
| AC-2 | Neo4j DTO 只在 adapter mapping 层出现 | 静态搜索只在 `neo4jstore/knowledge_adapter*` 命中 `neo4jclient.GraphData` | US-1 |
| AC-3 | KnowledgeGraph 行为保持 | API graph KnowledgeGraph 测试通过 | US-2 |
| AC-4 | Fake adapter 使用 query DTO | `memstore.KnowledgeFake` 和测试不导入 Neo4j DTO | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。

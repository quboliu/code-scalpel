# 01 需求分析

## 文档信息

- Task ID: 202606241301-agent-entity-relation-query-seam
- 需求标题: 收口 Agent 实体关系 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 正在把 Agent graph tools 从 Neo4j client 直连逐步收敛到 `pkg/graph/query` 与 `pkg/graph/readmodel`。导航、包依赖、调用关系工具已完成收口，本切片继续处理实体关系类工具。

### 1.2 触发原因

`pkg/agent/tools/types.go` 中 `analyze_impact`、`get_implementations`、`get_interfaces_of`、`get_field_access` 仍直接持有 `*neo4j.Client`。这让 Agent tool 层知道存储实现，也让工具执行测试无法只通过 role-shaped Interface 验证。

### 1.3 当前痛点

- 实体关系工具 Module 的 Interface 暴露 Neo4j client，而不是实体关系读取能力。
- `RegisterGraphTools` 已有 readmodel facade，但实体关系工具仍绕过它。
- 实体关系工具缺少专用 fake Adapter，执行测试需要存储 client 或 nil client 绕行。

## 2. 目标与非目标

### 2.1 目标

- 新增实体关系读取 Interface，让四个实体关系 Agent tools 依赖 `query.EntityRelationReader`。
- 提供 Neo4j production Adapter 与 memstore fake Adapter。
- 保持工具名称、参数、只读/并发安全声明和 JSON 返回字段兼容。
- 补齐注册器、readmodel facade 与工具执行测试。

### 2.2 非目标

- 不迁移质量分析、搜索等其他直连工具。
- 不改 Neo4j Cypher 查询语义。
- 不改 HTTP analysis handler、MCP server、QA panels 等其他 Neo4j 直连调用。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望实体关系 Agent tools 依赖实体关系 Interface，而不是存储 client，以便后续替换查询实现时改动集中在 Adapter。
2. 作为测试编写者，我希望能用 memstore fake 验证实体关系工具参数透传与返回值，以便无需 Neo4j 也能覆盖工具行为。
3. 作为后续重构者，我希望 readmodel facade 逐步覆盖更多 graph tool 语义，以便最终清理 legacy `AnalysisReader` 和工具层直连。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进持续重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 query/readmodel 模式。
- 依赖输入: `pkg/graph/neo4j/analysis.go` 中实体关系查询方法与 DTO。

### 4.2 输出

- 代码输出: 新增 `query.EntityRelationReader`、Neo4j Adapter、memstore fake、工具迁移与测试。
- 数据输出: 无新增持久化数据。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/agent/tools`
- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/graph/readmodel`

### 5.2 涉及接口

- 新增内部 Go Interface `query.EntityRelationReader`。
- 扩展 Agent tools 的 `GraphReadModel` Interface，增加 `EntityRelationReader()`。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 查询。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: query DTO 必须保留既有 JSON 字段；production Adapter 继续委托现有 Neo4j client 方法。
- 时间约束: 作为小步独立提交，范围不能扩大到其他 tool 簇。
- 兼容性约束: Agent tool schema 与返回语义不变。
- 安全/权限约束: 只读 graph query，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| DTO 映射遗漏 | 工具返回缺字段 | 中 | 显式字段映射并用工具测试覆盖代表字段 |
| reader 未配置时 panic | 运行时失败不清晰 | 中 | Execute 前 nil check，返回明确错误 |
| 与 legacy `AnalysisReader` 重叠 | Interface 数量增多 | 中 | 本切片意图是从粗 Interface 拆出 role-shaped seam，后续再清理 legacy |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 四个实体关系工具不再导入 Neo4j client | 静态搜索 `types.go` 无 `neo4jclient` / `Client *neo4j` | US-1 |
| AC-2 | readmodel facade 暴露实体关系 reader | `pkg/graph/readmodel` 测试覆盖配置 reader 与 nil model | US-1, US-3 |
| AC-3 | 工具可用 fake 验证 | Agent tools 测试用 `memstore.EntityRelationFake` 覆盖四个工具 | US-2 |
| AC-4 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认。
- 是否存在阻塞: 无。

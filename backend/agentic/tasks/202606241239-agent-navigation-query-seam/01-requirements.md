# 01 需求分析

## 文档信息

- Task ID: 202606241239-agent-navigation-query-seam
- 需求标题: 收口 Agent 导航类 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 用户要求持续推进代码相关重构与架构优化

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 正在把 Graph 读取能力从散落的 Neo4j client 直连，逐步收敛到 `pkg/graph/query` 与 `pkg/graph/readmodel` 这组 role-shaped Interface。这样 Agent Harness、Graph HTTP、RAG 与 worker 组合根可以共享同一组图谱事实读取能力。

### 1.2 触发原因

上一批切片已把 registry tool executor、Graph service constructor、RAG readmodel context seam 等位置逐步收口。当前 `pkg/agent/tools` 中导航类工具仍直接依赖 `*neo4j.Client`，和 readmodel facade 的方向不一致。

### 1.3 当前痛点

- `list_packages`、`list_package_contents`、`get_entity_detail`、`get_file_declarations` 直接知道 Neo4j client，Agent tool 层测试必须靠 nil client 或真实 client 绕行。
- 导航查询没有独立 fake Adapter，调用者难以通过 Interface 进行行为验证。
- `RegisterGraphTools` 已经接收 `GraphReadModel`，但导航能力仍绕过 readmodel，使 seam 不完整。

## 2. 目标与非目标

### 2.1 目标

- 新增图谱导航读取 Interface，把四个导航类 Agent tools 从 `*neo4j.Client` 迁移到 query/readmodel seam。
- 保持工具名称、参数、返回 JSON 形状和错误传播兼容。
- 为导航 reader 提供 Neo4j Adapter 与内存 fake，补齐注册器与 readmodel facade 测试。

### 2.2 非目标

- 不迁移其余仍直连 Neo4j 的 Agent graph tools。
- 不改动 Neo4j Cypher 查询语义。
- 不调整前端、数据库 schema、部署配置或 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为项目维护者，我希望 Agent 导航工具依赖 role-shaped readmodel Interface，以便后续替换存储或调整查询实现时改动集中。
2. 作为测试编写者，我希望能用内存 fake 验证导航工具行为，以便无需 Neo4j 也能覆盖工具参数到 reader 调用的契约。
3. 作为后续重构者，我希望 `RegisterGraphTools` 的 readmodel seam 更完整，以便逐步迁移其他 graph tools 时有一致模式可跟。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进重构。
- 系统输入: 当前仓库代码、AGENTS.md 工程纪律、既有 readmodel/query seam。
- 依赖输入: 现有 `pkg/graph/neo4j` 导航查询方法与 DTO。

### 4.2 输出

- 代码输出: 新增/更新 query Interface、Neo4j Adapter、memstore fake、readmodel facade、Agent tools 与测试。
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

- 新增 `query.NavigationReader`。
- 扩展 Agent tools 的 `GraphReadModel` 需求，增加 `NavigationReader()`。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 Neo4j 数据模型，不改 Cypher 语义。

### 5.5 涉及部署/运维

- 无部署配置变化。

## 6. 约束条件

- 技术约束: 兼容现有工具 schema 与 DTO JSON 字段；生产 Adapter 继续委托既有 Neo4j client 方法。
- 时间约束: 当前切片应保持小步提交，可独立验证和推送。
- 兼容性约束: Agent tool 名称、参数、返回结构不变。
- 安全/权限约束: 不处理 Dependabot 告警，不新增写操作。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| DTO 映射遗漏字段 | Agent 返回内容缺字段 | 中 | query DTO 保留原 JSON tag，Adapter 做字段逐项映射，并用工具测试覆盖代表字段 |
| 注册器 readmodel 为 nil 时工具执行 panic | 运行时失败不清晰 | 中 | 工具执行前检查 nil NavigationReader，返回明确错误 |
| 迁移范围扩大 | 切片变厚、验证困难 | 中 | 本切片只迁移四个导航工具，其他直连工具留待后续 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 四个导航工具不再导入 `pkg/graph/neo4j` | 静态搜索目标文件无 Neo4j client 依赖 | US-1 |
| AC-2 | readmodel facade 暴露导航 reader | `pkg/graph/readmodel` 测试覆盖配置 reader 与 nil model | US-1, US-3 |
| AC-3 | 工具可用 fake 验证 | Agent tools 测试用 memstore fake 覆盖四个工具调用 | US-2 |
| AC-4 | 兼容性验证通过 | 相关 Go 测试、server build、`git diff --check` 通过 | US-1, US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认，按既有 readmodel 模式推进。
- 是否存在阻塞: 无。

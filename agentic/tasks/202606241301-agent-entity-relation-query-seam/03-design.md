# 03 方案设计

## 文档信息

- Task ID: 202606241301-agent-entity-relation-query-seam
- 需求标题: 收口 Agent 实体关系 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让实体关系 Agent tools 只依赖 `query.EntityRelationReader`。
- 生产 Adapter 继续委托既有 Neo4j client 方法，保持 Cypher 行为不变。
- 测试通过 memstore fake 跨同一 Interface 验证参数和返回值。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 让 `types.go` 直接依赖 legacy `AnalysisReader` | 改动少 | Interface 太宽，工具仍知道过多图谱分析能力 | 否 |
| B | 新增 `EntityRelationReader`，只暴露 impact/implementations/interfaces-of/field-access | Interface 小，语义集中，测试 fake 清楚 | 需要新增 Adapter 与 DTO 映射 | 是 |
| C | 一次迁移 `types.go`、`quality.go`、`search.go` | 直连清理更多 | 切片过厚，DTO 映射和验证面扩大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `query.EntityRelationReader` 与 query-owned DTO：`ImpactReport`、`ImplementorInfo`、`InterfaceInfo`、`FieldAccessInfo`。
- 新增 `neo4jstore.EntityRelationAdapter`，委托 Neo4j client 并映射 DTO。
- 新增 `memstore.EntityRelationFake`，记录调用参数并支持脚本化返回。
- 扩展 `readmodel.Readers` 与 `Model.EntityRelationReader()`。
- 扩展 `tools.GraphReadModel`，注册器注入 entity relation reader。
- `AnalyzeImpactTool`、`GetImplementationsTool`、`GetInterfacesOfTool`、`GetFieldAccessTool` 改用 entity relation reader；reader 缺失时返回明确错误。

### 3.2 选择理由

方案 B 通过两个 Adapter（Neo4j production 与 memstore fake）形成真实 seam。它让实体关系工具的 Interface 对齐实体间关系语义，而不是暴露存储 client 或 legacy 粗分析 Interface，提升 locality 与测试 leverage。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增实体关系 reader 与 production/fake Adapter | AFK | — | US-1, US-2 | query/readmodel 单测 |
| S-2 | 四个实体关系 Agent tools 改用 entity relation reader | AFK | S-1 | US-1, US-2 | tools 单测与静态搜索 |
| S-3 | 注册器 wiring 与整体验证 | AFK | S-2 | US-3 | agent/API 测试、server build |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `query.EntityRelationReader` | 实体关系读取 seam |
| 代码（模块/接口级） | `neo4jstore.EntityRelationAdapter` | 生产 Neo4j Adapter |
| 代码（模块/接口级） | `memstore.EntityRelationFake` | 测试 fake Adapter |
| 代码（模块/接口级） | `types.go` tools | 从 Neo4j client 迁移到 entity relation reader |
| 接口 | Agent tool schema | 保持不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | task 文档 | 按 AGENTS.md 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 新增 Go Interface `query.EntityRelationReader`，扩展内部 `GraphReadModel`。
- 请求: 无 HTTP/API 请求变更。
- 响应: Agent tool JSON 字段保持兼容。
- 兼容性: query DTO 使用和 Neo4j DTO 等价的 JSON tag。

### 6.2 数据结构变更

- 仅新增 Go DTO，不改数据库 schema。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 工具名称、参数和返回形状保持。
- 前端兼容: 无直接影响。
- 数据兼容: 不改 Neo4j 数据。
- 部署兼容: 不改环境变量和 compose。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| DTO 字段遗漏 | Agent 返回内容不兼容 | Adapter 显式映射并补测试 | tools 单测 |
| reader 未配置 | 工具执行失败不清楚 | nil check 返回明确错误 | tools 单测 |
| legacy `AnalysisReader` 与新 Interface 并存 | 短期重复 | 记录为后续清理方向 | 后续静态搜索 |

## 9. 回滚方案

### 9.1 回滚条件

- 相关测试或 server build 无法通过。
- 工具返回结构出现不兼容变化。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 恢复 `types.go` 直接使用 Neo4j client。
3. 如需继续，缩小到单个工具重新切片。

### 9.3 回滚影响

- 回滚只影响本次重构，不涉及数据迁移或部署配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/agent/... ./pkg/api/...`

### 10.3 冒烟验证

- 静态搜索 `pkg/agent/tools/types.go`，确认不再出现 Neo4j client import 或 `Client *neo4j`。
- `git diff --check`

### 10.4 监控观察点

- 本切片无运行时监控新增；观察点是测试与 build gate。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只迁移 `types.go` 四个实体关系 Agent graph tools。
- 需补充事项: 后续继续迁移 `quality.go`、`search.go`。

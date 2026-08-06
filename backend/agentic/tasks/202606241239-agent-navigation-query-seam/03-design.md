# 03 方案设计

## 文档信息

- Task ID: 202606241239-agent-navigation-query-seam
- 需求标题: 收口 Agent 导航类 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让四个导航类 Agent graph tools 只依赖 `query.NavigationReader`。
- 生产环境由 Neo4j Adapter 继续委托现有 client 方法，保持行为兼容。
- 测试环境通过 memstore fake 验证工具到 reader 的契约。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只在 tools 内定义小接口，仍由 Neo4j client 隐式满足 | 改动最小 | seam 分散在调用方，readmodel facade 仍不完整，fake 不能复用 | 否 |
| B | 在 `pkg/graph/query` 定义 `NavigationReader`，readmodel facade 统一暴露，tools 依赖该 Interface | 与现有 query/readmodel 模式一致，locality 更好，后续迁移可复用 | 需要新增 Adapter 与 fake | 是 |
| C | 直接把所有 `analysis.go` 的 graph tools 一次性迁移 | 一次性收口更多直连 | 切片过厚，风险和验证面扩大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `query.NavigationReader` 和 query-owned DTO：`PackageSummary`、`EntitySummary`、`EntityDetail`。
- 新增 `neo4jstore.NavigationAdapter`，把 Neo4j client DTO 映射到 query DTO。
- 新增 `memstore.NavigationFake`，用于工具测试和注册器测试。
- 扩展 `readmodel.Readers` 与 `Model.NavigationReader()`。
- 扩展 `tools.GraphReadModel`，注册器从 readmodel 取 navigation reader 并注入四个工具。
- 四个工具执行时只调用 `NavigationReader`，reader 缺失时返回明确错误。

### 3.2 选择理由

方案 B 让 seam 存在于 domain readmodel 层，而不是散在 tool 调用点。它通过两个 Adapter（Neo4j production 与 memstore fake）把 seam 变成真实 seam，提升测试 leverage 和维护 locality。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增导航 reader 与 production/fake Adapter | AFK | — | US-1, US-2 | query/readmodel 单测 |
| S-2 | 四个 Agent tools 改用导航 reader | AFK | S-1 | US-1, US-2, US-3 | tools 单测与静态搜索 |
| S-3 | 注册器 wiring 与整体构建验证 | AFK | S-2 | US-3 | agent/api 测试、server build |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `query.NavigationReader` | 导航读取 seam |
| 代码（模块/接口级） | `neo4jstore.NavigationAdapter` | 生产 Neo4j Adapter |
| 代码（模块/接口级） | `memstore.NavigationFake` | 测试 fake Adapter |
| 代码（模块/接口级） | Agent navigation tools | 从 Neo4j client 迁移到 navigation reader |
| 接口 | Agent tool schema | 保持不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | task 文档 | 按 AGENTS.md 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 新增 Go Interface `query.NavigationReader`，扩展内部 `GraphReadModel`。
- 请求: 无 HTTP/API 请求变更。
- 响应: Agent tool JSON 字段保持兼容。
- 兼容性: 生产 Adapter 从既有 Neo4j DTO 映射，字段名和 JSON tag 对齐。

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
| query DTO 与 Neo4j DTO 字段漂移 | 返回缺字段 | Adapter 显式映射，测试覆盖代表字段 | tools 单测失败 |
| reader 未配置 | tool 执行 panic | Execute 前 nil check，返回错误 | tools 单测失败 |
| build 发现接口实现遗漏 | 编译失败 | 扩展 readmodel 与注册测试 | Go test/build |

## 9. 回滚方案

### 9.1 回滚条件

- 相关 Go 测试或 server build 无法在合理范围内修复。
- 工具返回结构出现不兼容变化。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 保留既有 Neo4j client 直连工具。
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

- 静态搜索四个目标工具，确认不再出现 Neo4j client import 或 `Client *neo4j`。
- `git diff --check`

### 10.4 监控观察点

- 本切片无运行时监控新增；观察点是测试与 build gate。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只迁移四个导航类 Agent graph tools。
- 需补充事项: 后续可用同模式继续迁移依赖、调用关系、复杂度等 graph tools。

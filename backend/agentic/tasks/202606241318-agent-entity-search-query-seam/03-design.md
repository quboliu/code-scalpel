# 03 方案设计

## 文档信息

- Task ID: 202606241318-agent-entity-search-query-seam
- 需求标题: 收口 Agent 实体搜索 Graph tool 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让 `SearchEntitiesTool` 只依赖 `query.EntitySearchReader`。
- 让 Agent graph tools 注册器不再接收 Neo4j client。
- 生产 Adapter 继续委托既有 Neo4j client 方法，保持 Cypher 行为不变。
- QA panels 同时兼容 `[]neo4jclient.EntitySummary` 与 `[]query.EntitySummary`，避免 sources / graph panel 退化。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 扩展既有 RAG `SearchReader`，加入实体搜索方法 | 少一个 Interface | retrieval 与结构化实体搜索语义混杂，Interface 变浅 | 否 |
| B | 新增 `EntitySearchReader`，只暴露 `SearchEntities` | 语义集中，调用方学习成本低，可清理注册器 client | 需要新增 Adapter/fake 与 QA DTO 兼容 | 是 |
| C | 让 `SearchEntitiesTool` 复用 `NavigationReader` | 不新增 readmodel reader | NavigationReader 当前语义是包/声明导航，实体模糊搜索不是导航子能力 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `query.EntitySearchReader`，方法为 `SearchEntities(ctx, projectID, keyword, kind string, limit int) ([]EntitySummary, error)`。
- 新增 `neo4jstore.EntitySearchAdapter`，委托 Neo4j client 并映射到 `query.EntitySummary`。
- 新增 `memstore.EntitySearchFake`，记录调用参数并支持脚本化返回。
- 扩展 `readmodel.Readers` 与 `Model.EntitySearchReader()`。
- 扩展 `tools.GraphReadModel`，注册器注入 entity search reader。
- `SearchEntitiesTool` 改用 entity search reader；reader 缺失时返回明确错误。
- `RegisterGraphTools` / `RegisterAll` 移除 Neo4j client 参数，并更新 API runtime builder 与测试调用。
- QA panels 增加 `[]query.EntitySummary` 分支，与 legacy Neo4j DTO 走同一 source/node 回填逻辑。

### 3.2 选择理由

方案 B 通过两个 Adapter（Neo4j production 与 memstore fake）形成真实 seam。它把「按实体名找 ID」从存储 client 中抽到专用 Interface，同时不污染 RAG retrieval 的 `SearchReader`。清理注册器 client 参数后，Agent graph tools 的 storage knowledge 集中在 `pkg/graph/readmodel` production wiring，locality 更好。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增实体搜索 reader 与 production/fake Adapter | AFK | — | US-1, US-2 | query/readmodel 单测 |
| S-2 | `SearchEntitiesTool` 改用 entity search reader | AFK | S-1 | US-1, US-2 | tools 单测与静态搜索 |
| S-3 | 清理注册器 Neo4j client 参数 | AFK | S-2 | US-1 | agent/API 测试、server build |
| S-4 | QA panels query DTO 兼容 | AFK | S-2 | US-3 | `pkg/api/graph` 单测 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `query.EntitySearchReader` | 实体搜索读取 seam |
| 代码（模块/接口级） | `neo4jstore.EntitySearchAdapter` | 生产 Neo4j Adapter |
| 代码（模块/接口级） | `memstore.EntitySearchFake` | 测试 fake Adapter |
| 代码（模块/接口级） | `SearchEntitiesTool` | 从 Neo4j client 迁移到 entity search reader |
| 代码（模块/接口级） | `RegisterGraphTools` / `RegisterAll` | 移除 Neo4j client 参数 |
| 代码（模块/接口级） | QA panels | 兼容 `[]query.EntitySummary` |
| 接口 | Agent tool schema | 保持不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署 |
| 文档 | task 文档 | 按 AGENTS.md 记录闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 新增 Go Interface `query.EntitySearchReader`，扩展内部 `GraphReadModel`。
- 请求: 无 HTTP/API 请求变更。
- 响应: Agent tool JSON 字段保持兼容。
- 内部签名: `RegisterGraphTools` / `RegisterAll` 移除 `*neo4j.Client` 参数。

### 6.2 数据结构变更

- 复用 `query.EntitySummary`，不新增数据库 schema。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 工具名称、参数和返回 JSON 字段保持。
- 前端兼容: QA panels 继续回填 sources / graph。
- 数据兼容: 不改 Neo4j 数据。
- 部署兼容: 不改环境变量和 compose。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| QA panels 不识别 query DTO | QA sources/graph 退化 | 增加 type switch 分支与单测 | `pkg/api/graph` 测试 |
| 注册器签名漏改 | 编译失败 | Agent/API 回归与 server build | `go test` / `go build` |
| reader 未配置 | 工具执行失败不清楚 | nil check 返回明确错误 | tools 单测 |

## 9. 回滚方案

### 9.1 回滚条件

- 相关测试或 server build 无法通过。
- QA panels 对 `search_entities` 的 sources / graph 回填退化。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 恢复 `SearchEntitiesTool` 直接使用 Neo4j client 和注册器 client 参数。
3. 如需继续，缩小到只迁移工具、不清理注册器签名重新切片。

### 9.3 回滚影响

- 回滚只影响本次重构，不涉及数据迁移或部署配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph`
- `go test -count=1 ./pkg/agent/... ./pkg/api/...`

### 10.3 冒烟验证

- 静态搜索 `pkg/agent/tools`，确认不再出现 Neo4j client import 或 `Client *neo4j`。
- 静态搜索 `RegisterGraphTools` / `RegisterAll` 签名确认无 Neo4j client 参数。
- `git diff --check`

### 10.4 监控观察点

- 本切片无运行时监控新增；观察点是测试与 build gate。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 迁移 `SearchEntitiesTool`，清理 Agent graph tools 注册器 client 参数，并补 QA panels query DTO 兼容。
- 需补充事项: 后续再评估 legacy `AnalysisReader` 中已迁移方法的清理。

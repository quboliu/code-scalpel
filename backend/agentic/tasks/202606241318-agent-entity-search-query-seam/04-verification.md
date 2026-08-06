# 04 验证记录

## 文档信息

- Task ID: 202606241318-agent-entity-search-query-seam
- 需求标题: 收口 Agent 实体搜索 Graph tool 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 `search_entities` Agent tool、`pkg/graph/query` Adapter/fake、`pkg/graph/readmodel` production wiring、Agent graph tools 注册器签名、API runtime builder 调用点，以及 QA panels 对 `[]query.EntitySummary` 的兼容。未启动外部 Neo4j 或 Docker 栈，因为本切片不改 Cypher 语义、不改部署配置，production Adapter 只委托既有 Neo4j client 方法。

## 2. 静态验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Agent tools 不再直连 Neo4j | `rg -n "neo4jclient\|\*neo4jclient\\.Client\|Client \*neo4j\|Client: client" pkg/agent/tools --glob '*.go'` | 通过，退出码 1，无匹配 |
| 注册器签名无 Neo4j client 参数 | `rg -n "func RegisterGraphTools\\(|func RegisterAll\\(" pkg/agent/tools/register.go` | 通过，签名为 readmodel + fileProvider |
| 注册器调用点已更新 | `rg -n "RegisterGraphTools\\(|RegisterAll\\(" --glob '*.go'` | 通过 |
| 补丁空白检查 | `git diff --check` | 通过 |

## 3. 自动化测试

| 测试项 | 命令 | 结果 |
| --- | --- | --- |
| 工具、readmodel、QA panels 局部测试 | `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/api/graph` | 通过 |
| Agent/API 相关回归 | `go test -count=1 ./pkg/agent/... ./pkg/api/...` | 通过 |

## 4. 构建验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Server 编译 | `go build ./cmd/server` | 通过 |

## 5. 验收对照

| 验收项 | 结果 |
| --- | --- |
| AC-1 Agent tools 不再导入 Neo4j client | 通过 |
| AC-2 graph tools 注册器不再接收 Neo4j client | 通过 |
| AC-3 `search_entities` 可用 fake 验证 | 通过，`entity_search_tools_test.go` 覆盖工具和未配置错误 |
| AC-4 QA panels 兼容 query DTO | 通过，`unified_qa_panels_test.go` 与 `qa_subgraph_readmodel_test.go` 覆盖 `[]query.EntitySummary` |
| AC-5 兼容性验证通过 | 通过，相关测试、server build、`git diff --check` 均通过 |

## 6. 剩余风险

- legacy `query.AnalysisReader` 仍保留已迁移方法签名，这是后续清理范围，不属于本切片未完成项。
- 本切片没有启动真实 Neo4j 做症状级验证；原因是查询语义未改，Adapter 只做 DTO 显式映射和委托。若后续修改 Cypher 或图谱语义，需要补集成验证。

## 7. 验证结论

本任务达到验收标准，可以闭环交付。

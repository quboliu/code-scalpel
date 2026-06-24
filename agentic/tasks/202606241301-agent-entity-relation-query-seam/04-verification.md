# 04 验证记录

## 文档信息

- Task ID: 202606241301-agent-entity-relation-query-seam
- 需求标题: 收口 Agent 实体关系 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖实体关系 Agent tools、`pkg/graph/query` Adapter/fake、`pkg/graph/readmodel` production wiring，以及 Agent/API 相关回归。未启动外部 Neo4j 或 Docker 栈，因为本切片不改 Cypher 语义、不改部署配置，production Adapter 只委托既有 Neo4j client 方法。

## 2. 静态验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| `types.go` 不再直连 Neo4j | `rg -n "neo4j\|neo4jclient\|Client \*neo4j\|Client:" pkg/agent/tools/types.go` | 通过，退出码 1，无匹配 |
| 剩余直连范围盘点 | `rg -n "neo4jclient\|\*neo4jclient\\.Client\|Client \*neo4j\|Client: client" pkg/agent/tools --glob '*.go'` | 通过，剩余在 `quality.go`、`search.go` 与 `register.go` |
| 补丁空白检查 | `git diff --check` | 通过 |

## 3. 自动化测试

| 测试项 | 命令 | 结果 |
| --- | --- | --- |
| 工具与 readmodel 局部测试 | `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel` | 通过 |
| Agent/API 相关回归 | `go test -count=1 ./pkg/agent/... ./pkg/api/...` | 通过 |

## 4. 构建验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Server 编译 | `go build ./cmd/server` | 通过 |

## 5. 验收对照

| 验收项 | 结果 |
| --- | --- |
| AC-1 四个实体关系工具不再导入 Neo4j client | 通过 |
| AC-2 readmodel facade 暴露实体关系 reader | 通过，`model_test.go` 覆盖配置 reader 与 nil model |
| AC-3 工具可用 fake 验证 | 通过，`entity_relation_tools_test.go` 覆盖四个工具与未配置错误 |
| AC-4 兼容性验证通过 | 通过，相关测试、server build、`git diff --check` 均通过 |

## 6. 剩余风险

- `quality.go`、`search.go` 仍直连 Neo4j client，这是下一批重构范围，不属于本切片未完成项。
- 本切片没有启动真实 Neo4j 做症状级验证；原因是查询语义未改，Adapter 只做 DTO 显式映射和委托。若后续修改 Cypher 或图谱语义，需要补集成验证。

## 7. 验证结论

本任务达到验收标准，可以闭环交付。

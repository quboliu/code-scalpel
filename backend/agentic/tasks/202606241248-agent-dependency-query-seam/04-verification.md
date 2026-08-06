# 04 验证记录

## 文档信息

- Task ID: 202606241248-agent-dependency-query-seam
- 需求标题: 收口 Agent 包依赖 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖：

- 三个包依赖 Agent graph tools 的 reader 注入与执行路径。
- `query.DependencyReader` 的 memstore fake。
- `readmodel.Model` 对 dependency reader 的 production wiring 与测试 wiring。
- Agent/API 包级编译与测试兼容性。

## 2. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go build ./cmd/server` | 通过 | server 构建无编译错误 |

## 3. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel` | 通过 | 覆盖本切片 tools、query fake、readmodel facade |
| `go test -count=1 ./pkg/agent/... ./pkg/api/...` | 通过 | 覆盖 Agent 与 API 较宽依赖面 |

## 4. 静态检查

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `rg -n "neo4j|neo4jclient|Client \\*neo4j|Client:" pkg/agent/tools/deps.go` | 通过，退出码 1 | `deps.go` 未再出现 Neo4j client 依赖 |
| `git diff --check` | 通过 | 无尾随空白或补丁格式问题 |

## 5. 验证结论

本切片验证通过。三个包依赖工具已经可以通过 `query.DependencyReader` 与 memstore fake 测试；生产 readmodel 会注入 Neo4j DependencyAdapter。未处理范围包括调用关系、类型关系、质量分析、搜索等仍直连 Neo4j 的 Agent graph tools，以及 Dependabot 安全告警。
